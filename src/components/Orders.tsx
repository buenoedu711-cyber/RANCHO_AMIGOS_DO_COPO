import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, ChefHat, ClipboardList, Clock3, Plus, RefreshCw, ShoppingBag, Table2, Wallet, X } from "lucide-react";
import { supabase } from "../lib/supabase";

type Product={id:string;name:string;price:number};
type DiningTable={id:string;name:string;active:boolean};
type Tab={id:string;table_id:string|null;label:string|null;customer_name:string|null;opened_at:string;status:string};
type Item={id:string;tab_id:string;product_id:string|null;product_name:string;quantity:number;unit_price:number;notes:string|null;status:string};
type CashSession={id:string;status:string};
const money=(value:number)=>Number(value||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const statusText:Record<string,string>={pending:"Aguardando",preparing:"Preparando",ready:"Pronto",served:"Entregue",cancelled:"Cancelado"};

export default function Orders({businessId,userId,role,onSaleComplete}:{businessId:string;userId:string;role:string;onSaleComplete?:()=>void}){
 const [products,setProducts]=useState<Product[]>([]);
 const [tables,setTables]=useState<DiningTable[]>([]);
 const [tabs,setTabs]=useState<Tab[]>([]);
 const [items,setItems]=useState<Item[]>([]);
 const [cash,setCash]=useState<CashSession|null>(null);
 const [selected,setSelected]=useState("");
 const [draftTable,setDraftTable]=useState<string|null>(null);
 const [customer,setCustomer]=useState("");
 const [newTable,setNewTable]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [showCheckout,setShowCheckout]=useState(false);
 const [payment,setPayment]=useState("pix");
 const [discount,setDiscount]=useState("0");
 const [received,setReceived]=useState("");

 const kitchenOnly=role==="kitchen";
 const canManage=role==="owner"||role==="manager";
 const canClose=role==="owner"||role==="manager"||role==="cashier";
 const selectedTab=tabs.find(t=>t.id===selected)||null;
 const selectedItems=items.filter(i=>i.tab_id===selected&&i.status!=="cancelled");
 const total=selectedItems.reduce((sum,i)=>sum+Number(i.quantity)*Number(i.unit_price),0);
 const finalTotal=Math.max(0,total-Math.max(0,Number(discount)||0));
 const occupiedIds=new Set(tabs.map(t=>t.table_id).filter(Boolean));

 async function load(){
  if(!supabase)return;
  const [p,t,ts,c]=await Promise.all([
   supabase.from("products").select("id,name,price").eq("business_id",businessId).eq("active",true).order("name"),
   supabase.from("dining_tables").select("id,name,active").eq("business_id",businessId).eq("active",true).order("name"),
   supabase.from("tabs").select("id,table_id,label,customer_name,opened_at,status").eq("business_id",businessId).eq("status","open").order("opened_at",{ascending:false}),
   supabase.from("cash_sessions").select("id,status").eq("business_id",businessId).eq("status","open").order("opened_at",{ascending:false}).limit(1).maybeSingle()
  ]);
  if(p.error||t.error||ts.error||c.error){setError(p.error?.message||t.error?.message||ts.error?.message||c.error?.message||"Falha ao carregar comandas.");return;}
  const openTabs=(ts.data||[]) as Tab[];
  const ids=openTabs.map(tab=>tab.id);
  let itemRows:Item[]=[];
  if(ids.length){
   const result=await supabase.from("tab_items").select("id,tab_id,product_id,product_name,quantity,unit_price,notes,status").eq("business_id",businessId).in("tab_id",ids).order("created_at",{ascending:true});
   if(result.error){setError(result.error.message);return;}
   itemRows=(result.data||[]) as Item[];
  }
  setProducts((p.data||[]) as Product[]);
  setTables((t.data||[]) as DiningTable[]);
  setTabs(openTabs);
  setItems(itemRows);
  setCash(c.data as CashSession|null);
  if(!selected&&openTabs[0])setSelected(openTabs[0].id);
  if(selected&&!openTabs.some(tab=>tab.id===selected))setSelected(openTabs[0]?.id||"");
 }

 useEffect(()=>{
  void load();
  const timer=window.setInterval(()=>void load(),12000);
  return ()=>window.clearInterval(timer);
 },[businessId,selected]);

 async function createTab(e:FormEvent){
  e.preventDefault();if(!supabase)return;
  setBusy(true);setError("");setNotice("");
  const tableId=draftTable;
  const existing=tableId?tabs.find(t=>t.table_id===tableId):null;
  if(existing){setSelected(existing.id);setBusy(false);setNotice("Esta mesa já possui uma comanda aberta.");return;}
  const table=tables.find(t=>t.id===tableId);
  const {data,error}=await supabase.from("tabs").insert({
   business_id:businessId,table_id:tableId,opened_by:userId,
   label:table?.name||"Balcão",customer_name:customer.trim()||null,status:"open"
  }).select("id,table_id,label,customer_name,opened_at,status").single();
  if(error){setError(error.message);}else if(data){
   setTabs(old=>[data as Tab,...old]);setSelected(data.id);setCustomer("");setDraftTable(null);
   setNotice("Comanda aberta. Agora adicione os produtos.");
   await load();
  }
  setBusy(false);
 }

 async function addProduct(product:Product){
  if(!supabase||!selectedTab)return;
  setBusy(true);setError("");setNotice("");
  const {error}=await supabase.from("tab_items").insert({
   business_id:businessId,tab_id:selectedTab.id,product_id:product.id,
   product_name:product.name,quantity:1,unit_price:product.price,added_by:userId,status:"pending"
  });
  if(error)setError(error.message);else{setNotice(product.name+" enviado para a cozinha.");await load();}
  setBusy(false);
 }

 async function updateStatus(item:Item,next:string){
  if(!supabase)return;
  setBusy(true);setError("");setNotice("");
  const {error}=await supabase.rpc("update_tab_item_status",{p_business_id:businessId,p_item_id:item.id,p_status:next});
  if(error)setError(error.message);else{setNotice("Pedido atualizado: "+statusText[next]+".");await load();}
  setBusy(false);
 }

 async function checkout(e:FormEvent){
  e.preventDefault();if(!supabase||!selectedTab)return;
  if(!cash){setError("O caixa está fechado. Abra o caixa antes de receber a comanda.");return;}
  if(finalTotal<=0){setError("O total precisa ser maior que zero.");return;}
  if(payment==="cash"&&Number(received)<finalTotal){setError("O valor recebido precisa cobrir o total da comanda.");return;}
  setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.rpc("checkout_tab",{
   p_business_id:businessId,p_tab_id:selectedTab.id,p_cash_session_id:cash.id,
   p_payment_method:payment,p_discount:Math.max(0,Number(discount)||0)
  });
  if(error)setError(error.message);else{
   const change=payment==="cash"?Math.max(0,Number(received)-finalTotal):0;
   setNotice("Comanda fechada e venda registrada! Código: "+String(data).slice(0,8).toUpperCase()+(payment==="cash"?" · Troco: "+money(change):""));
   setShowCheckout(false);setDiscount("0");setReceived("");setSelected("");
   await load();onSaleComplete?.();
  }
  setBusy(false);
 }

 async function addTable(e:FormEvent){
  e.preventDefault();if(!supabase||!canManage)return;
  const name=newTable.trim();if(!name)return;
  setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.from("dining_tables").insert({business_id:businessId,name,active:true}).select("id,name,active").single();
  if(error)setError(error.message);else if(data){setTables(old=>[...old,data as DiningTable].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")));setNewTable("");setNotice("Mesa cadastrada.");}
  setBusy(false);
 }

 const kitchenItems=useMemo(()=>items.filter(i=>i.status!=="served"&&i.status!=="cancelled"),[items]);
 const startNew=(tableId:string|null,label:string)=>{
  setDraftTable(tableId);setCustomer("");setNotice("");
  if(tableId){const existing=tabs.find(t=>t.table_id===tableId);if(existing){setSelected(existing.id);setDraftTable(null);return;}}
  setSelected("");setNotice("Preencha o nome do cliente, se desejar, e abra a comanda.");
 };
 return <section className="panel page-panel order-page">
  <div className="panel-head order-main-heading"><div><h3>{kitchenOnly?"Painel da cozinha":"Mesas e comandas"}</h3><p>{kitchenOnly?"Acompanhe os pedidos e atualize o preparo em tempo real.":"Atendimento integrado: garçom, cozinha e caixa."}</p></div><button className="small-action" type="button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
  {error&&<p className="error">{error}</p>}{notice&&<p className="notice">{notice}</p>}
  {!kitchenOnly&&<div className="tables-section">
   <div className="team-list-head"><b><Table2 size={17}/> Salão</b><span>{occupiedIds.size} ocupadas · {tables.length-occupiedIds.size} livres</span></div>
   <div className="dining-table-grid">
    {tables.map(table=>{const tab=tabs.find(t=>t.table_id===table.id);return <button type="button" key={table.id} className={"dining-table-card "+(tab?"occupied":"available")+(selected===tab?.id?" selected":"")} onClick={()=>startNew(table.id,table.name)}><span className="dining-table-icon"><Table2 size={20}/></span><b>{table.name}</b><small>{tab?"Ocupada":"Livre"}</small>{tab&&<em>{money(items.filter(i=>i.tab_id===tab.id&&i.status!=="cancelled").reduce((s,i)=>s+Number(i.quantity)*Number(i.unit_price),0))}</em>}</button>;})}
    <button type="button" className={"dining-table-card takeaway "+(draftTable===null&&!selected?" selected":"")} onClick={()=>startNew(null,"Balcão")}><span className="dining-table-icon"><ShoppingBagIcon/></span><b>Balcão</b><small>Pedido rápido</small></button>
   </div>
   {canManage&&<form className="add-table-form" onSubmit={addTable}><input value={newTable} onChange={e=>setNewTable(e.target.value)} placeholder="Nome da nova mesa (ex.: Varanda 1)" maxLength={40}/><button className="secondary" disabled={busy||!newTable.trim()}><Plus size={15}/> Adicionar mesa</button></form>}
  </div>}
  {!kitchenOnly&&draftTable!==null||(!kitchenOnly&&draftTable===null&&!selected&&notice.startsWith("Preencha"))?<form className="order-create" onSubmit={createTab}><div><b>{draftTable?tables.find(t=>t.id===draftTable)?.name:"Pedido de balcão"}</b><small>Nova comanda</small></div><label>Cliente (opcional)<input value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Nome do cliente"/></label><button className="primary" disabled={busy}><Plus size={16}/> Abrir comanda</button><button type="button" className="icon-btn" onClick={()=>{setDraftTable(null);setNotice("");}}><X size={16}/></button></form>:null}
  <div className="order-workspace">
   {!kitchenOnly&&<div className="order-tabs-column"><div className="team-list-head"><b>Comandas abertas</b><span>{tabs.length}</span></div>
    {tabs.length===0?<div className="empty"><ClipboardList size={22}/><p>Nenhuma comanda aberta.</p></div>:<div className="order-tabs">{tabs.map(tab=><button type="button" key={tab.id} className={selected===tab.id?"order-tab active":"order-tab"} onClick={()=>{setSelected(tab.id);setDraftTable(null);}}><b>{tab.label||"Balcão"}</b><small>{tab.customer_name||"Sem nome"} · {new Date(tab.opened_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</small></button>)}</div>}
   </div>}
   <div className="order-detail-column">
    {selectedTab&&!kitchenOnly&&<><div className="team-list-head"><div><b>{selectedTab.label||"Comanda"}</b><small>{selectedTab.customer_name||"Cliente não identificado"}</small></div><span>{selectedItems.length} itens</span></div>
     {role!=="kitchen"&&<><div className="team-list-head order-products-heading"><b>Adicionar produtos</b><span>{products.length} disponíveis</span></div><div className="order-products">{products.map(product=><button type="button" key={product.id} disabled={busy} onClick={()=>void addProduct(product)}><span>{product.name}</span><strong>{money(Number(product.price))}</strong><Plus size={14}/></button>)}</div></>}
    </>}
    {kitchenOnly&&<div className="team-list-head"><b><ChefHat size={17}/> Fila de preparo</b><span>{kitchenItems.length} itens</span></div>}
    {kitchenOnly?(kitchenItems.length===0?<div className="empty"><ChefHat size={22}/><p>Nenhum pedido aguardando preparo.</p></div>:<div className="kitchen-ticket-list">{kitchenItems.map(item=>{const tab=tabs.find(t=>t.id===item.tab_id);return <article className="kitchen-ticket" key={item.id}><div className="kitchen-ticket-top"><b>{tab?.label||"Balcão"}</b><small><Clock3 size={13}/> {new Date(tab?.opened_at||Date.now()).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</small></div><h4>{item.quantity}× {item.product_name}</h4>{item.notes&&<p>{item.notes}</p>}<span className={"order-status "+item.status}>{statusText[item.status]||item.status}</span><div className="kitchen-actions">{item.status==="pending"&&<button type="button" className="primary" disabled={busy} onClick={()=>void updateStatus(item,"preparing")}>Iniciar preparo</button>}{item.status==="preparing"&&<button type="button" className="primary" disabled={busy} onClick={()=>void updateStatus(item,"ready")}><Check size={15}/> Marcar pronto</button>}{item.status==="ready"&&<button type="button" className="secondary" disabled={busy} onClick={()=>void updateStatus(item,"served")}>Entregue ao garçom</button>}</div></article>;})}</div>):selectedTab?<div className="order-summary"><div className="team-list-head"><b>Itens da comanda</b><span>{selectedItems.length} lançamentos</span></div>{selectedItems.length===0?<p className="muted">Ainda não há produtos nesta comanda.</p>:selectedItems.map(item=><div className="order-item" key={item.id}><span>{item.quantity}× {item.product_name}</span><b>{money(Number(item.quantity)*Number(item.unit_price))}</b><small className={"order-status "+item.status}>{statusText[item.status]||item.status}</small>{role==="waiter"&&item.status==="ready"&&<button className="small-action" type="button" onClick={()=>void updateStatus(item,"served")}>Confirmar entrega</button>}</div>)}<div className="order-total"><span>Total parcial</span><strong>{money(total)}</strong></div>{canClose&&<div className="order-checkout-row"><span>{cash?"Caixa aberto":"Caixa fechado"}</span><button className="primary" type="button" disabled={busy||!selectedItems.length||!cash} onClick={()=>setShowCheckout(true)}><Wallet size={16}/> Fechar conta</button></div>}</div>:<div className="empty"><ClipboardList size={22}/><p>Selecione uma mesa ou comanda para começar.</p></div>}
   </div>
  </div>
  {showCheckout&&selectedTab&&<div className="modal-backdrop" onClick={()=>setShowCheckout(false)}><form className="modal order-checkout-modal" onClick={e=>e.stopPropagation()} onSubmit={checkout}><div className="panel-head"><div><h3>Fechar comanda</h3><p>{selectedTab.label||"Balcão"} · {selectedItems.length} itens</p></div><button type="button" className="icon-btn" onClick={()=>setShowCheckout(false)}><X/></button></div><div className="order-checkout-total"><span>Subtotal</span><b>{money(total)}</b></div><label>Desconto (R$)<input type="number" min="0" max={total} step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>Forma de pagamento<select value={payment} onChange={e=>setPayment(e.target.value)}><option value="pix">Pix</option><option value="cash">Dinheiro</option><option value="credit">Crédito</option><option value="debit">Débito</option><option value="other">Outro</option></select></label>{payment==="cash"&&<><label>Valor recebido<input type="number" min={finalTotal} step="0.01" value={received} onChange={e=>setReceived(e.target.value)} required/></label><div className="order-change"><span>Troco</span><b>{money(Math.max(0,Number(received)-finalTotal))}</b></div></>}<div className="order-checkout-total final"><span>Total a pagar</span><b>{money(finalTotal)}</b></div><button className="primary full" disabled={busy||!cash}>{busy?"Fechando...":"Confirmar pagamento"}</button></form></div>}
 </section>;
}
function ShoppingBagIcon(){return <ShoppingBag size={20}/>;}
