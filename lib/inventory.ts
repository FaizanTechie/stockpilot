export type Product = { id: string; name: string; sku: string; category: string; cost: number; price: number; stock: number; minimum: number };
export type Supplier = { id: string; name: string; email: string; phone: string };
export type Line = { productId: string; name: string; quantity: number; unit: number };
export type Transaction = { id: string; date: string; kind: "sale" | "purchase"; supplier?: string; lines: Line[]; total: number };
export type Movement = { id: string; date: string; productId: string; name: string; change: number; reason: string };
export type Store = { business: string; products: Product[]; categories: string[]; suppliers: Supplier[]; transactions: Transaction[]; movements: Movement[] };
export const uid = () => crypto.randomUUID();
export const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);
export const dateLabel = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export function seed(): Store {
  const products: Product[] = [
    { id:"p1", name:"Wireless Headphones", sku:"AUD-001", category:"Audio", cost:42, price:79, stock:128, minimum:20 },
    { id:"p2", name:"Mechanical Keyboard", sku:"KEY-002", category:"Accessories", cost:54, price:99, stock:84, minimum:15 },
    { id:"p3", name:"USB-C Hub 7-in-1", sku:"HUB-003", category:"Accessories", cost:28, price:49, stock:12, minimum:20 },
    { id:"p4", name:"Portable Speaker", sku:"AUD-004", category:"Audio", cost:35, price:69, stock:7, minimum:10 },
    { id:"p5", name:"Wireless Mouse", sku:"MOU-005", category:"Accessories", cost:16, price:32, stock:96, minimum:15 },
    { id:"p6", name:"Laptop Stand", sku:"STD-006", category:"Desk", cost:22, price:45, stock:0, minimum:8 },
    { id:"p7", name:"Desk Mat", sku:"DSK-007", category:"Desk", cost:12, price:25, stock:54, minimum:10 },
    { id:"p8", name:"Charging Cable", sku:"CBL-008", category:"Accessories", cost:5, price:12, stock:210, minimum:25 }
  ];
  const transactions: Transaction[] = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date(); d.setDate(d.getDate() - i); d.setHours(10 + i % 7, 15, 0, 0);
    const p = products[i % products.length]; const quantity = 2 + (i * 7 % 12);
    transactions.push({ id:"S-" + (1048-i), date:d.toISOString(), kind:"sale", lines:[{ productId:p.id, name:p.name, quantity, unit:p.price }], total:round(quantity*p.price) });
    if (i % 6 === 0) transactions.push({ id:"P-" + (2048-i), date:d.toISOString(), kind:"purchase", supplier:"Tech Supply Co.", lines:[{productId:p.id,name:p.name,quantity:20,unit:p.cost}], total:20*p.cost });
  }
  const movements: Movement[] = transactions.flatMap(t => t.lines.map(l => ({
    id: "movement-" + t.id + "-" + l.productId, date: t.date, productId: l.productId,
    name: l.name, change: t.kind === "sale" ? -l.quantity : l.quantity, reason: t.id
  })));
  for (const p of products) {
    const net = movements.filter(m => m.productId === p.id).reduce((n,m) => n+m.change,0);
    movements.push({id:"opening-"+p.id,date:new Date(Date.now()-31*86400000).toISOString(),productId:p.id,name:p.name,change:p.stock-net,reason:"Opening stock"});
  }
  return { business:"Northstar Retail", products, categories:["Audio","Accessories","Desk"], suppliers:[{id:"s1",name:"Tech Supply Co.",email:"orders@example.com",phone:""}], transactions, movements };
}
export function adjust(store: Store, id: string, change: number, reason: string): Store {
  const p = store.products.find(x => x.id === id);
  if (!p || !Number.isInteger(change) || change === 0 || p.stock + change < 0) throw new Error("Enter a valid stock change that keeps stock at zero or above.");
  return { ...store, products:store.products.map(x => x.id === id ? {...x,stock:x.stock+change} : x), movements:[{id:uid(),date:new Date().toISOString(),productId:id,name:p.name,change,reason},...store.movements] };
}
export function transact(store: Store, kind: "sale" | "purchase", entries: {productId:string; quantity:number}[], supplier?:string): Store {
  if (!entries.length) throw new Error("Add at least one product.");
  const quantities = new Map<string,number>();
  for (const e of entries) {
    if (!Number.isInteger(e.quantity) || e.quantity < 1) throw new Error("Quantities must be positive whole numbers.");
    quantities.set(e.productId,(quantities.get(e.productId) || 0)+e.quantity);
  }
  const lines: Line[] = [];
  for (const [id,quantity] of quantities) {
    const p = store.products.find(x => x.id === id);
    if (!p || (kind === "sale" && p.stock < quantity)) throw new Error("A product is missing or has insufficient stock.");
    lines.push({productId:id,name:p.name,quantity,unit:kind === "sale" ? p.price : p.cost});
  }
  let next = store;
  const id = (kind === "sale" ? "S-" : "P-") + uid().slice(0,8).toUpperCase();
  for (const l of lines) next = adjust(next,l.productId,kind === "sale" ? -l.quantity : l.quantity,id);
  const tx: Transaction = {id,date:new Date().toISOString(),kind,supplier,lines,total:round(lines.reduce((n,l)=>n+l.quantity*l.unit,0))};
  return {...next,transactions:[tx,...next.transactions]};
}

