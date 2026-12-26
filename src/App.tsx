import { useEffect, useMemo, useState } from "react";
import { Activity, Archive, ArrowDownLeft, ArrowUpRight, BarChart3, Beer, Boxes, ChevronRight, CircleDollarSign, ClipboardList, CreditCard, LayoutDashboard, LogOut, Menu, Package, Plus, Search, Settings, ShieldCheck, ShoppingCart, Users, Wallet, X } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { getCurrentBusiness, isSupabaseConfigured, supabase, type Business } from "./lib/supabase";

type Product = { id:string; name:string; price:number; cost_price:number; stock_quantity:number; stock_controlled:boolean; active:boolean; category_id:string|null };
type Sale = { id:string; total:number; status:string; created_at:string };
type View = "dashboard"|"pdv"|"products"|"stock"|"sales"|"finance"|"team"|"settings";
const money = (n:number) => n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const nav: {id:View;label:string;icon:typeof LayoutDashboard}[] = [
  {id:"dashboard",label:"Visão geral",icon:LayoutDashboard},{id:"pdv",label:"Frente de caixa",icon:ShoppingCart},
  {id:"products",label:"Produtos",icon:Package},{id:"stock",label:"Estoque",icon:Boxes},
  {id:"sales",label:"Vendas",icon:ClipboardList},{id:"finance",label:"Financeiro",icon:Wallet},
  {id:"team",label:"Equipe",icon:Users},{id:"settings",label:"Configurações",icon:Settings}
];

export default function App(){
  const [session,setSession]=useState<Session|null>(null);
  const [business,setBusiness]=useState<Business|null>(null);
  const [view,setView]=useState<View>("dashboard");
  const [products,setProducts]=useState<Product[]>([]);
  const [sales,setSales]=useState<Sale[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [search,setSearch]=useState("");
  const [showProduct,setShowProduct]=useState(false);
  const [productName,setProductName]=useState("");
  const [productPrice,setProductPrice]=useState("");
  const [productCost,setProductCost]=useState("");
  const [productStock,setProductStock]=useState("0");
  const [mobileMenu,setMobileMenu]=useState(false);

  useEffect(()=>{
    if(!supabase){setLoading(false);return;}
    supabase.auth.getSession().then(({data})=>setSession(data.session));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>setSession(next));
    return ()=>subscription.unsubscribe();
  },[]);

  useEffect(()=>{
    let active=true;
    async function load(){
      if(!session?.user){setBusiness(null);setProducts([]);setSales([]);setLoading(false);return;}
      setLoading(true);setError("");
      try{
        const b=await getCurrentBusiness(session.user.id);
        if(!active)return;
        setBusiness(b);
        if(b){
          const [p,s]=await Promise.all([
            supabase!.from("products").select("id,name,price,cost_price,stock_quantity,stock_controlled,active,category_id").eq("business_id",b.id).eq("active",true).order("name"),
            supabase!.from("sales").select("id,total,status,created_at").eq("business_id",b.id).order("created_at",{ascending:false}).limit(50)
          ]);
          if(p.error)throw p.error;if(s.error)throw s.error;
          if(active){setProducts((p.data||[]) as Product[]);setSales((s.data||[]) as Sale[]);}
        }
      }catch(e){if(active)setError(e instanceof Error?e.message:"Não foi possível carregar os dados.");}
      finally{if(active)setLoading(false);}
    }
    load();return()=>{active=false;};
  },[session]);

  const todaySales=useMemo(()=>sales.filter(s=>new Date(s.created_at).toDateString()===new Date().toDateString()&&s.status==="paid"),[sales]);
  const totalToday=todaySales.reduce((a,s)=>a+Number(s.total),0);
  const lowStock=products.filter(p=>p.stock_controlled&&Number(p.stock_quantity)<=5);
  const filtered=products.filter(p=>p.name.toLowerCase().includes(search.toLowerCase()));
  async function login(e:React.FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);setError("");const {error}=await supabase.auth.signInWithPassword({email,password});if(error)setError(error.message);setBusy(false);}
  async function logout(){await supabase?.auth.signOut();}
  async function addProduct(e:React.FormEvent){
    e.preventDefault();if(!supabase||!business)return;setBusy(true);setError("");
    const {data,error}=await supabase.from("products").insert({business_id:business.id,name:productName.trim(),price:Number(productPrice),cost_price:Number(productCost||0),stock_quantity:Number(productStock||0),stock_controlled:true,active:true}).select("id,name,price,cost_price,stock_quantity,stock_controlled,active,category_id").single();
    if(error)setError(error.message);else if(data)setProducts(old=>[...old,data as Product].sort((a,b)=>a.name.localeCompare(b.name)));
    setBusy(false);if(!error){setShowProduct(false);setProductName("");setProductPrice("");setProductCost("");setProductStock("0");}
  }

  if(!isSupabaseConfigured)return <div className="setup"><div className="brand-mark"><Beer size={30}/></div><p className="eyebrow">SISTEMA DE GESTÃO</p><h1>Rancho Amigos do Copo</h1><p>O novo sistema está criado. Falta conectar as credenciais do Supabase pelo ambiente de publicação. Nenhuma chave secreta deve ser colocada no código.</p><div className="setup-note">Conexão segura pendente · Banco de dados preservado</div></div>;
  if(loading)return <div className="loading"><div className="spinner"/><span>Carregando o Rancho...</span></div>;
  if(!session)return <div className="login-wrap"><form className="login-card" onSubmit={login}><div className="brand-mark"><Beer size={32}/></div><p className="eyebrow">BEM-VINDO DE VOLTA</p><h1>Rancho Amigos<br/>do Copo</h1><p className="muted">Entre para acessar a gestão do estabelecimento.</p><label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label>Senha<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label>{error&&<p className="error">{error}</p>}<button className="primary full" disabled={busy}>{busy?"Entrando...":"Entrar no sistema"}</button><p className="tiny">Acesso protegido pela autenticação do Supabase.</p></form></div>;
  if(!business)return <div className="setup"><div className="brand-mark"><Beer size={30}/></div><p className="eyebrow">CONFIGURAÇÃO</p><h1>Vincular estabelecimento</h1><p>Sua conta entrou, mas ainda não encontramos um estabelecimento ativo vinculado a ela. O banco não será alterado automaticamente.</p>{error&&<p className="error">{error}</p>}<button className="secondary" onClick={logout}>Sair da conta</button></div>;

  return <div className="app-shell">
    <aside className={mobileMenu?"sidebar open":"sidebar"}><div className="brand"><div className="brand-mark small"><Beer size={22}/></div><div><strong>RANCHO</strong><span>AMIGOS DO COPO</span></div><button className="icon-btn mobile-close" onClick={()=>setMobileMenu(false)}><X/></button></div>
      <div className="business-chip"><span className="live-dot"/><div><b>{business.name}</b><small>Unidade principal</small></div></div>
      <p className="nav-caption">MENU PRINCIPAL</p><nav>{nav.map(item=><button key={item.id} className={view===item.id?"nav-item active":"nav-item"} onClick={()=>{setView(item.id);setMobileMenu(false);}}><item.icon size={18}/><span>{item.label}</span>{view===item.id&&<ChevronRight size={15}/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="secure"><ShieldCheck size={17}/><span>Conexão protegida</span></div><button className="nav-item" onClick={logout}><LogOut size={18}/><span>Sair da conta</span></button></div>
    </aside>
    {mobileMenu&&<button className="scrim" onClick={()=>setMobileMenu(false)} aria-label="Fechar menu"/>}
    <main className="main"><header className="topbar"><button className="icon-btn menu-toggle" onClick={()=>setMobileMenu(true)}><Menu/></button><div><p className="eyebrow">PAINEL DE CONTROLE</p><h2>{nav.find(n=>n.id===view)?.label}</h2></div><div className="top-actions"><span className="date-label">{new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"})}</span><div className="avatar">R</div></div></header>
      {error&&<div className="alert"><Activity size={17}/>{error}<button onClick={()=>setError("")}><X size={15}/></button></div>}
      {view==="dashboard"&&<><section className="welcome"><div><p className="eyebrow gold">GESTÃO INTELIGENTE</p><h1>Bom trabalho! <span>🥂</span></h1><p>Veja o movimento real do seu estabelecimento.</p></div><button className="primary" onClick={()=>setView("pdv")}><ShoppingCart size={17}/> Abrir frente de caixa</button></section>
        <section className="stats"><Stat icon={CircleDollarSign} label="Vendas de hoje" value={money(totalToday)} note={todaySales.length+" vendas registradas"}/><Stat icon={Package} label="Produtos ativos" value={String(products.length)} note="No catálogo atual"/><Stat icon={Boxes} label="Estoque baixo" value={String(lowStock.length)} note="Itens com 5 ou menos unidades"/><Stat icon={BarChart3} label="Vendas registradas" value={String(sales.length)} note="Últimos 50 registros"/></section>
        <section className="content-grid"><div className="panel"><div className="panel-head"><div><h3>Vendas recentes</h3><p>Movimentações registradas no sistema</p></div><button className="text-btn" onClick={()=>setView("sales")}>Ver todas <ChevronRight size={15}/></button></div>{sales.length===0?<Empty text="Nenhuma venda registrada ainda."/>:<div className="sale-list">{sales.slice(0,6).map(s=><div className="sale-row" key={s.id}><div className="sale-icon"><CreditCard size={17}/></div><div className="sale-info"><b>Venda #{s.id.slice(0,8).toUpperCase()}</b><small>{new Date(s.created_at).toLocaleString("pt-BR")}</small></div><strong>{money(Number(s.total))}</strong><span className={s.status==="paid"?"status paid":"status"}>{s.status==="paid"?"Pago":s.status}</span></div>)}</div>}</div>
          <div className="panel"><div className="panel-head"><div><h3>Atenção ao estoque</h3><p>Itens que precisam de reposição</p></div><Archive size={19}/></div>{lowStock.length===0?<Empty text="Nenhum alerta de estoque baixo."/>:lowStock.slice(0,5).map(p=><div className="stock-row" key={p.id}><div><b>{p.name}</b><small>Estoque atual</small></div><strong>{p.stock_quantity}</strong></div>)}</div></section></>}
      {view==="products"&&<section className="panel page-panel"><div className="panel-head"><div><h3>Produtos</h3><p>Catálogo conectado ao banco de dados</p></div><button className="primary" onClick={()=>setShowProduct(true)}><Plus size={17}/> Novo produto</button></div><div className="searchbox"><Search size={17}/><input placeholder="Buscar produto..." value={search} onChange={e=>setSearch(e.target.value)}/></div>{filtered.length===0?<Empty text="Nenhum produto encontrado."/>:<div className="table-wrap"><table><thead><tr><th>Produto</th><th>Preço</th><th>Custo</th><th>Estoque</th><th>Status</th></tr></thead><tbody>{filtered.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{money(Number(p.price))}</td><td>{money(Number(p.cost_price))}</td><td>{p.stock_controlled?p.stock_quantity:"Não controlado"}</td><td><span className="status paid">Ativo</span></td></tr>)}</tbody></table></div>}</section>}
      {view==="stock"&&<section className="panel page-panel"><div className="panel-head"><div><h3>Controle de estoque</h3><p>Posição atual baseada nos produtos cadastrados</p></div></div>{products.length===0?<Empty text="Cadastre produtos para acompanhar o estoque."/>:<div className="table-wrap"><table><thead><tr><th>Produto</th><th>Quantidade</th><th>Controle</th><th>Situação</th></tr></thead><tbody>{products.map(p=><tr key={p.id}><td>{p.name}</td><td>{p.stock_quantity}</td><td>{p.stock_controlled?"Ativo":"Desativado"}</td><td>{p.stock_controlled&&p.stock_quantity<=5?<span className="status warning">Estoque baixo</span>:<span className="status paid">Normal</span>}</td></tr>)}</tbody></table></div>}</section>}
      {view==="sales"&&<section className="panel page-panel"><div className="panel-head"><div><h3>Histórico de vendas</h3><p>Últimas 50 vendas reais</p></div></div>{sales.length===0?<Empty text="Ainda não existem vendas."/>:<div className="table-wrap"><table><thead><tr><th>Identificação</th><th>Data</th><th>Total</th><th>Status</th></tr></thead><tbody>{sales.map(s=><tr key={s.id}><td>#{s.id.slice(0,8).toUpperCase()}</td><td>{new Date(s.created_at).toLocaleString("pt-BR")}</td><td>{money(Number(s.total))}</td><td>{s.status}</td></tr>)}</tbody></table></div>}</section>}
      {view==="pdv"&&<section className="panel page-panel"><div className="panel-head"><div><h3>Frente de caixa</h3><p>Próxima etapa: carrinho, pagamentos e checkout transacional.</p></div><ShoppingCart/></div><Empty text="A tela de vendas está sendo conectada à rotina segura de checkout do banco. Nenhuma venda será simulada." /></section>}
      {view==="finance"&&<section className="panel page-panel"><div className="panel-head"><div><h3>Financeiro</h3><p>Resumo baseado em vendas e despesas reais.</p></div><Wallet/></div><div className="stats compact"><Stat icon={ArrowUpRight} label="Vendas pagas hoje" value={money(totalToday)} note="Dados do banco"/><Stat icon={ArrowDownLeft} label="Despesas" value="—" note="Aguardando consulta financeira"/></div><Empty text="O fechamento de caixa será habilitado após conectar e testar as movimentações financeiras." /></section>}
      {view==="team"&&<section className="panel page-panel"><h3>Equipe</h3><Empty text="Gerenciamento de permissões será adicionado sem alterar as regras de segurança do banco."/></section>}
      {view==="settings"&&<section className="panel page-panel"><h3>Configurações</h3><p className="muted">Estabelecimento: {business.name}</p><p className="muted">Projeto Supabase conectado ao cadastro autenticado.</p></section>}
    </main>
    {showProduct&&<div className="modal-backdrop" onClick={()=>setShowProduct(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={addProduct}><div className="panel-head"><div><h3>Novo produto</h3><p>Cadastro direto no estoque do Rancho</p></div><button type="button" className="icon-btn" onClick={()=>setShowProduct(false)}><X/></button></div><label>Nome do produto<input value={productName} onChange={e=>setProductName(e.target.value)} required maxLength={100}/></label><div className="form-row"><label>Preço de venda<input type="number" min="0.01" step="0.01" value={productPrice} onChange={e=>setProductPrice(e.target.value)} required/></label><label>Preço de custo<input type="number" min="0" step="0.01" value={productCost} onChange={e=>setProductCost(e.target.value)}/></label></div><label>Estoque inicial<input type="number" min="0" step="0.01" value={productStock} onChange={e=>setProductStock(e.target.value)}/></label><button className="primary full" disabled={busy}>{busy?"Salvando...":"Salvar produto"}</button></form></div>}
  </div>;
}
function Stat({icon:Icon,label,value,note}:{icon:typeof CircleDollarSign;label:string;value:string;note:string}){return <div className="stat-card"><div className="stat-icon"><Icon size={19}/></div><span>{label}</span><strong>{value}</strong><small>{note}</small></div>}
function Empty({text}:{text:string}){return <div className="empty"><div className="empty-icon"><Activity size={20}/></div><p>{text}</p></div>}