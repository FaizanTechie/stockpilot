"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LayoutDashboard, Boxes, Warehouse, ShoppingCart, Truck, Users, ChartNoAxesCombined, Settings, Package, CircleDollarSign, Layers3, AlertTriangle, ArrowUpRight, ArrowDownLeft, ChevronDown, ChevronRight, Plus, Search, Menu, X, Pencil, Trash2, SlidersHorizontal, Download, Tags, Activity, CircleX, PanelLeftClose, FileText } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { type Store, type Product, type Supplier, seed, uid, money, dateLabel, adjust, transact } from "../lib/inventory";

type Page = "Dashboard" | "Products" | "Categories" | "Inventory" | "Sales" | "Purchases" | "Suppliers" | "Reports" | "Settings";
type Modal = { kind: "product"; item?: Product } | { kind: "category"; item?: string } | { kind: "supplier"; item?: Supplier } | { kind: "adjust" | "sale" | "purchase" } | { kind: "transaction"; item: Store["transactions"][number] };
const groups: {label:string; items:{name:Page; icon:typeof LayoutDashboard}[]}[] = [
  {label:"WORKSPACE",items:[{name:"Dashboard",icon:LayoutDashboard},{name:"Products",icon:Boxes},{name:"Inventory",icon:Warehouse},{name:"Sales",icon:ShoppingCart},{name:"Purchases",icon:Truck}]},
  {label:"MANAGE",items:[{name:"Categories",icon:Tags},{name:"Suppliers",icon:Users},{name:"Reports",icon:ChartNoAxesCombined},{name:"Settings",icon:Settings}]}
];
const descriptions: Record<Page,string> = {
  Dashboard:"Your inventory and business performance at a glance.",
  Products:"Manage your product catalog and pricing.",
  Categories:"Organize your products into categories.",
  Inventory:"Track stock levels, value and movement history.",
  Sales:"Record sales and review transaction history.",
  Purchases:"Record incoming stock and review purchases.",
  Suppliers:"Manage supplier contacts and purchase history.",
  Reports:"Review business summaries and export your data.",
  Settings:"Manage your workspace details."
};
function Status({stock,minimum}:{stock:number;minimum:number}) {
  const state = stock === 0 ? "out" : stock <= minimum ? "low" : "healthy";
  return <span className={"status "+state}><i/>{state === "out" ? "Out of stock" : state === "low" ? "Low stock" : "In stock"}</span>;
}
function Panel({title, subtitle, action, children}:{title:string;subtitle?:string;action?:ReactNode;children:ReactNode}) {
  return <section className="panel"><div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>;
}
function Field({label,children}:{label:string;children:ReactNode}) { return <label className="field"><span>{label}</span>{children}</label>; }
export default function StockPilot() {
  const [store,setStore] = useState<Store|null>(null);
  const [page,setPage] = useState<Page>("Dashboard");
  const [modal,setModal] = useState<Modal|null>(null);
  const [error,setError] = useState("");
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("All");
  const [menu,setMenu] = useState(false);
  const [period,setPeriod] = useState("30");
  const [purchaseSupplier,setPurchaseSupplier] = useState("");
  const [lines,setLines] = useState([{productId:"",quantity:1}]);
  const [notice,setNotice] = useState("");
  useEffect(() => {
    try { const saved = localStorage.getItem("stockpilot-v1"); setStore(saved ? JSON.parse(saved) as Store : seed()); }
    catch { setStore(seed()); }
  },[]);
  useEffect(() => { if (store) localStorage.setItem("stockpilot-v1",JSON.stringify(store)); },[store]);
  useEffect(() => { if (notice) { const timer = setTimeout(()=>setNotice(""),3000); return ()=>clearTimeout(timer); } },[notice]);
  function navigate(p:Page) { setPage(p); setQuery(""); setFilter("All"); setPurchaseSupplier(""); setMenu(false); }
  function open(m:Modal) { setError(""); setLines([{productId:"",quantity:1}]); setModal(m); }
  function save(s:Store, message="Changes saved") { setStore(s); setModal(null); setError(""); setNotice(message); }
  if (!store) return <div className="loading">Loading StockPilot…</div>;
  const s = store;
  const low = s.products.filter(p=>p.stock <= p.minimum);
  const out = s.products.filter(p=>p.stock === 0);
  const sales = s.transactions.filter(t=>t.kind === "sale");
  const purchases = s.transactions.filter(t=>t.kind === "purchase");
  const totalSales = sales.reduce((a,t)=>a+t.total,0);
  const value = s.products.reduce((a,p)=>a+p.cost*p.stock,0);
  const stock = s.products.reduce((a,p)=>a+p.stock,0);
  const filtered = s.products.filter(p=>(p.name+" "+p.sku).toLowerCase().includes(query.toLowerCase()) && (filter==="All" || p.category===filter));
  function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!modal) return;
    const f = new FormData(e.currentTarget);
    const str = (k:string) => String(f.get(k) ?? "").trim();
    const num = (k:string) => Number(f.get(k));
    try {
      if (modal.kind === "product") {
        const old = modal.item;
        const p:Product = {id:old?.id ?? uid(),name:str("name"),sku:str("sku"),category:str("category"),cost:num("cost"),price:num("price"),stock:old?.stock ?? 0,minimum:num("minimum")};
        if (!p.name || !p.sku || s.products.some(x=>x.sku.toLowerCase()===p.sku.toLowerCase() && x.id!==p.id)) throw new Error("Enter a unique SKU and product name.");
        let next = {...s,products:old ? s.products.map(x=>x.id===p.id?p:x) : [...s.products,p]};
        if (!old && num("stock") > 0) next = adjust(next,p.id,num("stock"),"Opening stock");
        save(next); return;
      }
      if (modal.kind === "category") {
        const name = str("name"); if (!name || s.categories.some(c=>c.toLowerCase()===name.toLowerCase() && c!==modal.item)) throw new Error("Enter a unique category name.");
        const old = modal.item;
        save({...s,categories:old ? s.categories.map(c=>c===old?name:c) : [...s.categories,name],products:s.products.map(p=>p.category===old?{...p,category:name}:p)}); return;
      }
      if (modal.kind === "supplier") {
        const item:Supplier = {id:modal.item?.id ?? uid(),name:str("name"),email:str("email"),phone:str("phone")};
        if (!item.name) throw new Error("Supplier name is required.");
        const old = modal.item?.name;
        save({...s,suppliers:modal.item ? s.suppliers.map(x=>x.id===item.id?item:x) : [...s.suppliers,item],transactions:s.transactions.map(t=>old && t.supplier===old?{...t,supplier:item.name}:t)}); return;
      }
      if (modal.kind === "adjust") { save(adjust(s,str("product"),num("change"),str("reason") || "Stock adjustment")); return; }
      if (modal.kind === "sale" || modal.kind === "purchase") { save(transact(s,modal.kind,lines,modal.kind==="purchase"?str("supplier"):undefined),"Transaction recorded"); return; }
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save changes."); }
  }
  function removeProduct(p:Product) {
    if (p.stock !== 0) { setNotice("Adjust stock to zero before deleting this product."); return; }
    if (confirm("Delete this product?")) save({...s,products:s.products.filter(x=>x.id!==p.id)},"Product deleted");
  }
  function removeCategory(c:string) {
    if (s.products.some(p=>p.category===c)) { setNotice("Reassign products before deleting this category."); return; }
    if (confirm("Delete this category?")) save({...s,categories:s.categories.filter(x=>x!==c)},"Category deleted");
  }
  function exportCsv(kind:"sales"|"purchases"|"inventory"|"low") {
    const rows: (string|number)[][] = kind==="sales" || kind==="purchases"
      ? [["Reference","Date","Total","Supplier"],...(kind==="sales"?sales:purchases).map(t=>[t.id,t.date,t.total,t.supplier??""])]
      : [["Product","SKU","Category","Stock","Cost","Value"],...(kind==="low"?low:s.products).map(p=>[p.name,p.sku,p.category,p.stock,p.cost,p.stock*p.cost])];
    const csv = rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"})); const a=document.createElement("a"); a.href=url; a.download="stockpilot-"+kind+".csv"; a.click(); URL.revokeObjectURL(url);
  }
  const chart = Array.from({length:Number(period)},(_,i)=>{
    const d = new Date(); d.setDate(d.getDate()-(Number(period)-1-i)); const day=d.toDateString();
    return {day:d.toLocaleDateString("en-US",{month:"short",day:"numeric"}),total:sales.filter(t=>new Date(t.date).toDateString()===day).reduce((a,t)=>a+t.total,0)};
  });
  const metrics = [
    {label:"Total products",value:s.products.length.toLocaleString(),icon:Boxes,tone:"blue",detail:"Across all categories"},
    {label:"Stock quantity",value:stock.toLocaleString(),icon:Layers3,tone:"purple",detail:"Units in inventory"},
    {label:"Inventory value",value:money(value),icon:CircleDollarSign,tone:"green",detail:"At purchase cost"},
    {label:"Total sales",value:money(totalSales),icon:ChartNoAxesCombined,tone:"amber",detail:"All-time revenue"}
  ];
  const primary: Partial<Record<Page,{label:string;modal:Modal}>> = {
    Products:{label:"Add product",modal:{kind:"product"}},Categories:{label:"Add category",modal:{kind:"category"}},
    Inventory:{label:"Adjust stock",modal:{kind:"adjust"}},Sales:{label:"Record sale",modal:{kind:"sale"}},
    Purchases:{label:"Record purchase",modal:{kind:"purchase"}},Suppliers:{label:"Add supplier",modal:{kind:"supplier"}}
  };
  function transactionTable(txs:Store["transactions"]) {
    return <div className="table-wrap"><table><thead><tr><th>Reference</th><th>Type</th><th>Date</th><th>Items</th><th className="right">Amount</th></tr></thead>
      <tbody>{txs.length ? txs.map(t=><tr key={t.id}><td className="strong"><button className="text-link" onClick={()=>open({kind:"transaction",item:t})}>{t.id}</button></td><td><span className={"type "+t.kind}>{t.kind==="sale"?<ArrowUpRight size={14}/>:<ArrowDownLeft size={14}/>} {t.kind==="sale"?"Sale":"Purchase"}</span></td><td>{dateLabel(t.date)}</td><td>{t.lines.reduce((a,l)=>a+l.quantity,0)} units</td><td className="right strong">{money(t.total)}</td></tr>) : <tr><td colSpan={5} className="empty">No transactions yet.</td></tr>}</tbody></table></div>;
  }
  return <div className="shell">
    {menu && <div className="scrim" onClick={()=>setMenu(false)}/>}
    <aside className={menu?"sidebar visible":"sidebar"}>
      <div className="brand"><div className="brand-mark"><Package size={24} strokeWidth={2.2}/></div><div><b>StockPilot</b><small>Inventory platform</small></div><button className="mobile-close" onClick={()=>setMenu(false)} aria-label="Close navigation"><X size={19}/></button></div>
      <button className="workspace" onClick={()=>navigate("Settings")}><div className="workspace-icon">{s.business.slice(0,1).toUpperCase()}</div><div className="workspace-text"><small>Workspace</small><b>{s.business}</b></div><ChevronDown size={15} className="muted"/></button>
      <nav>{groups.map(g=><div className="nav-group" key={g.label}><div className="nav-label">{g.label}</div>{g.items.map(({name,icon:Icon})=><button key={name} className={"nav-item "+(page===name?"active":"")} onClick={()=>navigate(name)}><Icon size={19} strokeWidth={1.8}/>{name}</button>)}</div>)}</nav>
      <div className="sidebar-bottom"><div className="avatar">NR</div><div><b>Local workspace</b><small>Demo data</small></div></div>
    </aside>
    <main>
      <div className="topbar"><button className="menu-button" onClick={()=>setMenu(true)} aria-label="Open navigation"><Menu size={21}/></button><span>Workspace</span><ChevronRight size={14}/><b>{page}</b><div className="top-right"><span className="demo-dot"/> Browser-local demo</div></div>
      <div className="content">
        <header className="page-head"><div><div className="eyebrow">{page==="Dashboard"?"WORKSPACE OVERVIEW":"WORKSPACE"}</div><h1>{page}</h1><p>{descriptions[page]}</p></div>
          {primary[page] && <button className="primary" onClick={()=>open(primary[page]!.modal)}><Plus size={17}/>{primary[page]!.label}</button>}
        </header>
        {page==="Dashboard" && <>
          <div className="metrics">{metrics.map(({label,value:v,icon:Icon,tone,detail})=><div className="metric" key={label}><div className={"metric-icon "+tone}><Icon size={21}/></div><div className="metric-label">{label}</div><div className="metric-value">{v}</div><div className="metric-detail">{detail}</div></div>)}</div>
          <div className="dashboard-grid">
            <Panel title="Sales overview" subtitle="Revenue over time" action={<select className="compact" value={period} onChange={e=>setPeriod(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select>}>
              <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{top:12,right:10,left:0,bottom:0}}>
                <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0071e3" stopOpacity={0.19}/><stop offset="100%" stopColor="#0071e3" stopOpacity={0.01}/></linearGradient></defs>
                <CartesianGrid stroke="#ececf0" strokeDasharray="3 4" vertical={false}/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fill:"#86868b",fontSize:11}} interval={Math.max(0,Math.floor(Number(period)/5)-1)}/>
                <YAxis axisLine={false} tickLine={false} tick={{fill:"#86868b",fontSize:11}} width={52} tickFormatter={v=>"$"+(v>=1000?(v/1000)+"k":v)}/>
                <Tooltip formatter={v=>money(Number(v))}/><Area type="monotone" dataKey="total" name="Revenue" stroke="#0071e3" strokeWidth={2.5} fill="url(#fill)"/>
              </AreaChart></ResponsiveContainer></div>
            </Panel>
            <Panel title="Stock health" subtitle="Current inventory status">
              <div className="health"><div className="health-bar"><span style={{flex:Math.max(0,s.products.length-low.length),background:"#248a3d"}}/><span style={{flex:Math.max(0,low.length-out.length),background:"#e8a23b"}}/><span style={{flex:out.length,background:"#d70015"}}/></div>
                {[["In stock",s.products.length-low.length,"#248a3d"],["Low stock",low.length-out.length,"#e8a23b"],["Out of stock",out.length,"#d70015"]].map(([label,n,color])=><div className="health-row" key={String(label)}><span><i style={{background:String(color)}}/>{label}</span><b>{n}</b></div>)}
                <button className="text-link" onClick={()=>navigate("Inventory")}>View inventory <ChevronRight size={15}/></button>
              </div>
            </Panel>
          </div>
          <Panel title="Recent transactions" subtitle="Latest sales and purchases" action={<button className="secondary" onClick={()=>navigate("Sales")}>View sales <ChevronRight size={15}/></button>}>{transactionTable(s.transactions.slice(0,5))}</Panel>
          <Panel title="Stock alerts" subtitle="Products at or below their minimum stock level" action={<button className="secondary" onClick={()=>navigate("Inventory")}>View inventory <ChevronRight size={15}/></button>}>
            <div className="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Available</th><th>Status</th></tr></thead><tbody>{low.length?low.map(p=><tr key={p.id}><td className="strong">{p.name}</td><td>{p.sku}</td><td>{p.stock}</td><td><Status {...p}/></td></tr>):<tr><td colSpan={4} className="empty">No stock alerts.</td></tr>}</tbody></table></div>
          </Panel>
        </>}
        {page==="Products" && <Panel title="Product catalog" subtitle={s.products.length+" products"}>
          <div className="toolbar"><div className="search"><Search size={17}/><input placeholder="Search products or SKU" value={query} onChange={e=>setQuery(e.target.value)}/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option>{s.categories.map(c=><option key={c}>{c}</option>)}</select></div>
          <div className="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>Cost</th><th>Price</th><th>Stock</th><th>Actions</th></tr></thead><tbody>{filtered.length?filtered.map(p=><tr key={p.id}><td><b>{p.name}</b><small className="sub">{p.sku}</small></td><td>{p.category || "Uncategorized"}</td><td>{money(p.cost)}</td><td>{money(p.price)}</td><td><Status {...p}/><small className="sub">{p.stock} units</small></td><td><div className="actions"><button aria-label="Edit product" onClick={()=>open({kind:"product",item:p})}><Pencil size={16}/></button><button aria-label="Delete product" onClick={()=>removeProduct(p)}><Trash2 size={16}/></button></div></td></tr>):<tr><td colSpan={6} className="empty">No matching products.</td></tr>}</tbody></table></div>
        </Panel>}
        {page==="Categories" && <Panel title="Categories" subtitle={s.categories.length+" categories"}><div className="table-wrap"><table><thead><tr><th>Category</th><th>Products</th><th>Actions</th></tr></thead><tbody>{s.categories.map(c=><tr key={c}><td className="strong">{c}</td><td>{s.products.filter(p=>p.category===c).length}</td><td><div className="actions"><button aria-label="Edit category" onClick={()=>open({kind:"category",item:c})}><Pencil size={16}/></button><button aria-label="Delete category" onClick={()=>removeCategory(c)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table></div></Panel>}
        {page==="Inventory" && <>
          <Panel title="Inventory overview" subtitle={"Inventory value · "+money(value)}><div className="table-wrap"><table><thead><tr><th>Product</th><th>Stock</th><th>Minimum</th><th>Status</th><th className="right">Value</th></tr></thead><tbody>{s.products.map(p=><tr key={p.id}><td className="strong">{p.name}</td><td>{p.stock}</td><td>{p.minimum}</td><td><Status {...p}/></td><td className="right">{money(p.stock*p.cost)}</td></tr>)}</tbody></table></div></Panel>
          <Panel title="Stock movements" subtitle="Recorded inventory changes"><div className="table-wrap"><table><thead><tr><th>Product</th><th>Date</th><th>Change</th><th>Reason</th></tr></thead><tbody>{s.movements.length?s.movements.map(m=><tr key={m.id}><td>{m.name}</td><td>{dateLabel(m.date)}</td><td className={m.change>0?"positive":"negative"}>{m.change>0?"+":""}{m.change}</td><td>{m.reason}</td></tr>):<tr><td colSpan={4} className="empty">No stock adjustments recorded yet.</td></tr>}</tbody></table></div></Panel>
        </>}
        {(page==="Sales" || page==="Purchases") && <Panel title={page==="Sales"?"Sales history":"Purchase history"} subtitle={money((page==="Sales"?sales:purchases.filter(t=>!purchaseSupplier || t.supplier===purchaseSupplier)).reduce((a,t)=>a+t.total,0))+" total"} action={page==="Purchases"?<select className="compact" value={purchaseSupplier} onChange={e=>setPurchaseSupplier(e.target.value)}><option value="">All suppliers</option>{s.suppliers.map(x=><option key={x.id}>{x.name}</option>)}</select>:undefined}>{transactionTable(page==="Sales"?sales:purchases.filter(t=>!purchaseSupplier || t.supplier===purchaseSupplier))}</Panel>}
        {page==="Suppliers" && <Panel title="Supplier directory" subtitle={s.suppliers.length+" suppliers"}><div className="table-wrap"><table><thead><tr><th>Supplier</th><th>Email</th><th>Phone</th><th>Purchases</th><th>Actions</th></tr></thead><tbody>{s.suppliers.map(x=><tr key={x.id}><td className="strong">{x.name}</td><td>{x.email||"—"}</td><td>{x.phone||"—"}</td><td><button className="text-link" onClick={()=>{navigate("Purchases");setPurchaseSupplier(x.name);}}>{purchases.filter(t=>t.supplier===x.name).length} purchases</button></td><td><button className="icon-button" aria-label="Edit supplier" onClick={()=>open({kind:"supplier",item:x})}><Pencil size={16}/></button></td></tr>)}</tbody></table></div></Panel>}
        {page==="Reports" && <div className="report-grid">{([["Sales summary","sales",money(totalSales)],["Purchase summary","purchases",money(purchases.reduce((a,t)=>a+t.total,0))],["Inventory valuation","inventory",money(value)],["Low-stock report","low",low.length+" products"]] as const).map(([title,k,v])=><Panel key={k} title={title} subtitle={v}><div className="report-body"><FileText size={22}/><button className="secondary" onClick={()=>exportCsv(k)}><Download size={16}/> Export CSV</button></div></Panel>)}</div>}
        {page==="Settings" && <Panel title="Business profile" subtitle="Workspace details"><form className="settings-form" onSubmit={e=>{e.preventDefault();const name=String(new FormData(e.currentTarget).get("business")).trim();if(name)save({...s,business:name});}}><Field label="Business name"><input name="business" defaultValue={s.business} required/></Field><button className="primary">Save profile</button></form></Panel>}
        <footer>StockPilot <span>Smart Inventory. Better Business.</span></footer>
      </div>
    </main>
    {modal && <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null);}}><div className="dialog" role="dialog" aria-modal="true">
      <div className="dialog-head"><h2>{modal.kind==="transaction"?modal.item.id:modal.kind==="product"?(modal.item?"Edit product":"Add product"):modal.kind==="category"?(modal.item?"Edit category":"Add category"):modal.kind==="supplier"?(modal.item?"Edit supplier":"Add supplier"):modal.kind==="adjust"?"Adjust stock":modal.kind==="sale"?"Record sale":"Record purchase"}</h2><button className="icon-button" onClick={()=>setModal(null)} aria-label="Close"><X size={19}/></button></div>
      {modal.kind==="transaction" ? <div>
        <p className="muted">{dateLabel(modal.item.date)} · {modal.item.kind==="sale"?"Sale":"Purchase"}{modal.item.supplier?" · "+modal.item.supplier:""}</p>
        {modal.item.lines.map((l,i)=><div className="health-row" key={i}><span>{l.name} × {l.quantity}</span><b>{money(l.quantity*l.unit)}</b></div>)}
        <div className="total-line">Total <b>{money(modal.item.total)}</b></div>
      </div> : <form onSubmit={submit}>
        {modal.kind==="product" && <>
          <Field label="Product name"><input name="name" required defaultValue={modal.item?.name}/></Field>
          <Field label="SKU"><input name="sku" required defaultValue={modal.item?.sku}/></Field>
          <Field label="Category"><select name="category" defaultValue={modal.item?.category ?? ""}><option value="">Uncategorized</option>{s.categories.map(c=><option key={c}>{c}</option>)}</select></Field>
          <div className="form-grid"><Field label="Purchase price"><input type="number" name="cost" min="0" step="0.01" required defaultValue={modal.item?.cost ?? 0}/></Field><Field label="Selling price"><input type="number" name="price" min="0" step="0.01" required defaultValue={modal.item?.price ?? 0}/></Field></div>
          <div className="form-grid">{!modal.item && <Field label="Opening stock"><input type="number" name="stock" min="0" step="1" required defaultValue="0"/></Field>}<Field label="Minimum stock"><input type="number" name="minimum" min="0" step="1" required defaultValue={modal.item?.minimum ?? 10}/></Field></div>
        </>}
        {modal.kind==="category" && <Field label="Category name"><input name="name" required defaultValue={modal.item}/></Field>}
        {modal.kind==="supplier" && <><Field label="Supplier name"><input name="name" required defaultValue={modal.item?.name}/></Field><Field label="Email"><input name="email" type="email" defaultValue={modal.item?.email}/></Field><Field label="Phone"><input name="phone" type="tel" defaultValue={modal.item?.phone}/></Field></>}
        {modal.kind==="adjust" && <><Field label="Product"><select name="product" required defaultValue=""><option value="" disabled>Select product</option>{s.products.map(p=><option key={p.id} value={p.id}>{p.name} ({p.stock})</option>)}</select></Field><Field label="Stock change (+ or −)"><input name="change" type="number" step="1" required/></Field><Field label="Reason"><input name="reason" required placeholder="e.g. Stock count"/></Field></>}
        {(modal.kind==="sale" || modal.kind==="purchase") && <>
          {modal.kind==="purchase" && <Field label="Supplier"><select name="supplier" required defaultValue=""><option value="" disabled>Select supplier</option>{s.suppliers.map(x=><option key={x.id}>{x.name}</option>)}</select></Field>}
          {lines.map((l,i)=><div className="line-form" key={i}><Field label="Product"><select required value={l.productId} onChange={e=>setLines(lines.map((x,j)=>j===i?{...x,productId:e.target.value}:x))}><option value="" disabled>Select product</option>{s.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Qty"><input type="number" min="1" step="1" required value={l.quantity} onChange={e=>setLines(lines.map((x,j)=>j===i?{...x,quantity:Number(e.target.value)}:x))}/></Field>{lines.length>1 && <button type="button" className="icon-button" aria-label="Remove line" onClick={()=>setLines(lines.filter((_,j)=>i!==j))}><X size={16}/></button>}</div>)}
          <button type="button" className="secondary" onClick={()=>setLines([...lines,{productId:"",quantity:1}])}><Plus size={15}/> Add line</button>
          <div className="total-line">Total <b>{money(lines.reduce((a,l)=>{const p=s.products.find(x=>x.id===l.productId);return a+(p?(modal.kind==="sale"?p.price:p.cost)*l.quantity:0);},0))}</b></div>
        </>}
        {error && <div className="error">{error}</div>}
        <div className="dialog-footer"><button type="button" className="secondary" onClick={()=>setModal(null)}>Cancel</button><button className="primary" type="submit">Save</button></div>
      </form>}
    </div></div>}
    {notice && <div className="toast" role="status">{notice}</div>}
  </div>;
}

