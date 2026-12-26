import { useEffect, useState, type FormEvent } from "react";
import { ClipboardList, Plus, Send, RefreshCw } from "lucide-react";
import { supabase } from "../lib/supabase";
type Product={id:string;name:string;price:number};
type Tab={id:string;label:string|null;customer_name:string|null;opened_at:string};
type Item={id:string;tab_id:string;product_name:string;quantity:number;unit_price:number;status:string};
export default function Orders({businessId,userId,role}:{businessId:string;userId:string;role:string}){
 const [products,setProducts]=useState<Product[]>([]);
 const [tabs,setTabs]=useState<Tab[]>([]);
 const [items,setItems]=useState<Item[]>([]);
 const [label,setLabel]=useState("");
 const [customer,setCustomer]=useState("");
 const [selected,setSelected]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 async function load(){
  if(!supabase)return;
  const [p,t,i]=await Promise.all([
   supabase.from("products").select("id,name,price").eq("business_id",businessId).eq("active",true).order("name"),
   supabase.from("tabs").select("id,label,customer_name,opened_at").eq("business_id",businessId).eq("status","open").order("opened_at",{ascending:false}),
   supabase.from("tab_items").select("id,tab_id,product_name,quantity,unit_price,status").eq("business_id",businessId).neq("status","cancelled").order("created_at",{ascending:false})
  ]);
  if(p.error||t.error||i.error){setError(p.error?.message||t.error?.message||i.error?.message||"Falha ao carregar pedidos.");return;}
  setProducts((p.data||[]) as Product[]);setTabs((t.data||[]) as Tab[]);setItems((i.data||[]) as Item[]);
  if(!selected&&t.data?.[0])setSelected(t.data[0].id);
 }
 useEffect(()=>{void load();},[businessId]);
 async function createOrder(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.from("tabs").insert({business_id:businessId,opened_by:userId,label:label.trim()||null,customer_name:customer.trim()||null,status:"open"}).select("id,label,customer_name,opened_at").single();
  if(error)setError(error.message);else if(data){setTabs(old=>[data as Tab,...old]);setSelected(data.id);setLabel("");setCustomer("");setNotice("Pedido aberto. Agora adicione os produtos.");}
  setBusy(false);
 }
 async function addProduct(p:Product){
  if(!supabase||!selected)return;setBusy(true);setError("");setNotice("");
  const {error}=await supabase.from("tab_items").insert({business_id:businessId,tab_id:selected,product_id:p.id,product_name:p.name,quantity:1,unit_price:p.price,added_by:userId,status:"pending"});
  if(error)setError(error.message);else{setNotice(p.name+" adicionado ao pedido.");await load();}
  setBusy(false);
 }
 const selectedItems=items.filter(i=>i.tab_id===selected);
 const total=selectedItems.reduce((sum,i)=>sum+Number(i.quantity)*Number(i.unit_price),0);
 return <section className="panel page-panel order-page">
  <div className="panel-head"><div><h3>Pedidos pelo celular</h3><p>Abra uma comanda, adicione produtos e envie para a equipe.</p></div><ClipboardList size={21}/></div>
  {role!=="kitchen"&&<form className="order-create" onSubmit={createOrder}><label>Mesa / identificação<input value={label} onChange={e=>setLabel(e.target.value)} placeholder="Ex.: Mesa 03 ou balcão"/></label><label>Nome do cliente (opcional)<input value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Nome do cliente"/></label><button className="primary" disabled={busy}><Plus size={16}/> Abrir pedido</button></form>}
  {error&&<p className="error">{error}</p>}{notice&&<p className="notice">{notice}</p>}
  <div className="order-workspace">
   <div><div className="team-list-head"><b>Comandas abertas</b><button className="text-btn" type="button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
    {tabs.length===0?<div className="empty"><ClipboardList size={22}/><p>Nenhum pedido aberto.</p></div>:<div className="order-tabs">{tabs.map(t=><button type="button" key={t.id} className={selected===t.id?"order-tab active":"order-tab"} onClick={()=>setSelected(t.id)}><b>{t.label||t.customer_name||"Pedido sem identificação"}</b><small>{new Date(t.opened_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</small></button>)}</div>}
   </div>
   {role!=="kitchen"&&<div><div className="team-list-head"><b>Adicionar produtos</b><span>{products.length} itens</span></div><div className="order-products">{products.map(p=><button type="button" key={p.id} disabled={!selected||busy} onClick={()=>void addProduct(p)}><span>{p.name}</span><strong>{Number(p.price).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></button>)}</div></div>}
  </div>
  {selected&&<div className="order-summary"><div className="team-list-head"><b>Itens do pedido</b><span>{selectedItems.length} lançamentos</span></div>{selectedItems.length===0?<p className="muted">Ainda não há produtos neste pedido.</p>:selectedItems.map(i=><div className="order-item" key={i.id}><span>{i.quantity}× {i.product_name}</span><b>{(Number(i.quantity)*Number(i.unit_price)).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</b><small>{i.status==="pending"?"Enviado / aguardando":i.status}</small></div>)}<div className="order-total"><span>Total parcial</span><strong>{total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</strong></div><p className="tiny">Os itens ficam registrados na comanda para acompanhamento do caixa.</p></div>}
 </section>;
}