-- Inventory data model. This migration does not configure accounts or access controls.
-- Use only with a separately configured and verified access-control layer.
create schema if not exists stockpilot;

create table stockpilot.profiles (
  id uuid primary key,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table stockpilot.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references stockpilot.profiles(id),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table stockpilot.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  profile_id uuid not null references stockpilot.profiles(id),
  created_at timestamptz not null default now(),
  unique (business_id, profile_id)
);
create table stockpilot.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, name)
);
create table stockpilot.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  name text not null check (length(trim(name)) > 0),
  email text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id)
);
create table stockpilot.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  category_id uuid,
  name text not null check (length(trim(name)) > 0),
  sku text not null check (length(trim(sku)) > 0),
  purchase_price numeric(14,2) not null check (purchase_price >= 0),
  selling_price numeric(14,2) not null check (selling_price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  minimum_stock integer not null default 0 check (minimum_stock >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, sku),
  foreign key (business_id, category_id) references stockpilot.categories(business_id, id)
);
create table stockpilot.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  total numeric(16,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now(),
  unique (business_id, id)
);
create table stockpilot.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  sale_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now(),
  foreign key (business_id, sale_id) references stockpilot.sales(business_id, id),
  foreign key (business_id, product_id) references stockpilot.products(business_id, id)
);
create table stockpilot.purchases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  supplier_id uuid not null,
  total numeric(16,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, supplier_id) references stockpilot.suppliers(business_id, id)
);
create table stockpilot.purchase_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  purchase_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  created_at timestamptz not null default now(),
  foreign key (business_id, purchase_id) references stockpilot.purchases(business_id, id),
  foreign key (business_id, product_id) references stockpilot.products(business_id, id)
);
create table stockpilot.stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references stockpilot.businesses(id),
  product_id uuid not null,
  change integer not null check (change <> 0),
  reason text not null,
  created_at timestamptz not null default now(),
  foreign key (business_id, product_id) references stockpilot.products(business_id, id)
);
create index on stockpilot.business_members(profile_id);
create index on stockpilot.sales(business_id, created_at desc);
create index on stockpilot.purchases(business_id, created_at desc);
create index on stockpilot.stock_movements(business_id, created_at desc);
create index on stockpilot.sale_items(business_id, sale_id);
create index on stockpilot.purchase_items(business_id, purchase_id);
create index on stockpilot.products(business_id, category_id);

create function stockpilot.track_stock() returns trigger language plpgsql as $$
declare delta integer;
begin
  if tg_op = 'INSERT' then
    delta := new.stock_quantity;
  else
    delta := new.stock_quantity - old.stock_quantity;
  end if;
  if delta <> 0 then
    insert into stockpilot.stock_movements(business_id, product_id, change, reason)
    values (new.business_id, new.id, delta, case when tg_op = 'INSERT' then 'Opening stock' else 'Stock change' end);
  end if;
  return new;
end;
$$;
-- The insert trigger runs after the product exists for the movement foreign key.
create trigger opening_stock after insert on stockpilot.products
for each row execute function stockpilot.track_stock();
create trigger stock_change after update of stock_quantity on stockpilot.products
for each row execute function stockpilot.track_stock();

-- A single call runs in one PostgreSQL transaction. Input lines contain
-- product_id and quantity. Prices are read from the catalog.
create function stockpilot.record_transaction(
  p_business uuid, p_kind text, p_lines jsonb, p_supplier uuid default null
) returns uuid language plpgsql as $$
declare
  transaction_id uuid;
  line record;
  product stockpilot.products%rowtype;
  unit_price numeric(14,2);
  amount numeric(16,2) := 0;
begin
  if p_kind not in ('sale','purchase') or p_kind is null then
    raise exception 'Invalid transaction kind';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'Lines must be an array';
  end if;
  if jsonb_array_length(p_lines) = 0 then raise exception 'At least one line is required'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer)
    where product_id is null or quantity is null or quantity <= 0
  ) then raise exception 'Invalid line'; end if;
  if p_kind = 'sale' then
    insert into stockpilot.sales(business_id) values (p_business) returning id into transaction_id;
  else
    if p_supplier is null then raise exception 'Supplier is required'; end if;
    insert into stockpilot.purchases(business_id, supplier_id)
      values (p_business, p_supplier) returning id into transaction_id;
  end if;
  -- Lock in a consistent order, including when a product appears twice.
  for line in
    select product_id, sum(quantity)::integer as quantity
    from jsonb_to_recordset(p_lines) as x(product_id uuid, quantity integer)
    group by product_id order by product_id
  loop
    select * into product from stockpilot.products
      where business_id = p_business and id = line.product_id for update;
    if not found then raise exception 'Product not found'; end if;
    if p_kind = 'sale' and product.stock_quantity < line.quantity then
      raise exception 'Insufficient stock';
    end if;
    if p_kind = 'sale' then
      unit_price := product.selling_price;
      insert into stockpilot.sale_items(business_id, sale_id, product_id, product_name, quantity, unit_price)
      values (p_business, transaction_id, product.id, product.name, line.quantity, unit_price);
    else
      unit_price := product.purchase_price;
      insert into stockpilot.purchase_items(business_id, purchase_id, product_id, product_name, quantity, unit_price)
      values (p_business, transaction_id, product.id, product.name, line.quantity, unit_price);
    end if;
    update stockpilot.products
      set stock_quantity = stock_quantity + case when p_kind = 'sale' then -line.quantity else line.quantity end,
          updated_at = now()
      where business_id = p_business and id = product.id;
    amount := amount + line.quantity * unit_price;
  end loop;
  if p_kind = 'sale' then
    update stockpilot.sales set total = amount where id = transaction_id;
  else
    update stockpilot.purchases set total = amount where id = transaction_id;
  end if;
  return transaction_id;
end;
$$;

