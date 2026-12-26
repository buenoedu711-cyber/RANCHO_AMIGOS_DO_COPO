import { useEffect, useState, type FormEvent } from "react";
import { Users, ShieldCheck, UserPlus, RefreshCw, KeyRound, UserX, UserCheck } from "lucide-react";
import { supabase } from "../lib/supabase";

type Staff = { id:string; name:string; role:string; active:boolean; created_at:string };
const roles = [
 {value:"waiter",label:"Garçom"},
 {value:"cashier",label:"Caixa"},
 {value:"kitchen",label:"Cozinha"},
 {value:"manager",label:"Gerente"}
];
export default function Team({businessId}:{businessId:string;userId:string}){
 const [name,setName]=useState("");
 const [role,setRole]=useState("waiter");
 const [pin,setPin]=useState("");
 const [rows,setRows]=useState<Staff[]>([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [resetId,setResetId]=useState("");
 const [resetPin,setResetPin]=useState("");

 async function call(action:string,extra:Record<string,unknown>={}) {
  if(!supabase)throw new Error("Conexão indisponível.");
  const {data,error}=await supabase.functions.invoke("rancho-staff-auth",{body:{action,business_id:businessId,...extra}});
  if(error)throw new Error(data?.error||error.message);
  if(data?.error)throw new Error(data.error);
  return data;
 }
 async function load(){
  try{const data=await call("list");setRows((data.staff||[]) as Staff[]);}
  catch(e){setError(e instanceof Error?e.message:"Não foi possível carregar a equipe.");}
 }
 useEffect(()=>{void load();},[businessId]);
 async function add(e:FormEvent){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   const data=await call("create",{name:name.trim(),role,pin});
   setRows(old=>[data.staff,...old]);setName("");setPin("");
   setNotice("Colaborador cadastrado! Entregue o PIN diretamente ao funcionário.");
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível cadastrar.");}
  finally{setBusy(false);}
 }
 async function toggle(staff:Staff){
  setBusy(true);setError("");setNotice("");
  try{
   const data=await call("update",{staff_id:staff.id,active:!staff.active});
   setRows(old=>old.map(r=>r.id===staff.id?{...r,...data.staff}:r));
   setNotice(staff.active?"Acesso do colaborador bloqueado.":"Acesso do colaborador reativado.");
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível atualizar.");}
  finally{setBusy(false);}
 }
 async function reset(e:FormEvent){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  try{
   await call("reset_pin",{staff_id:resetId,pin:resetPin});
   setNotice("PIN redefinido com sucesso. Informe o novo número ao colaborador.");
   setResetId("");setResetPin("");
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível redefinir o PIN.");}
  finally{setBusy(false);}
 }
 return <section className="panel page-panel team-page">
  <div className="panel-head"><div><h3>Equipe do Rancho</h3><p>Cadastre cada funcionário com acesso individual, sem e-mail.</p></div><Users size={21}/></div>
  <form className="invite-form" onSubmit={add}>
   <label>Nome do colaborador<input value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: João Silva" required minLength={2} maxLength={60}/></label>
   <label>Função<select value={role} onChange={e=>setRole(e.target.value)}>{roles.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
   <label>PIN de acesso (6 números)<input type="password" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{6}" maxLength={6} minLength={6} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="••••••" required/></label>
   <button className="primary" disabled={busy||pin.length!==6}><UserPlus size={16}/>{busy?"Salvando...":"Adicionar colaborador"}</button>
  </form>
  {error&&<p className="error">{error}</p>}{notice&&<p className="notice"><ShieldCheck size={16}/>{notice}</p>}
  <div className="team-help"><b>Como o funcionário entra?</b><ol><li>Abra o link do Rancho no celular dele.</li><li>Escolha “Acesso de colaborador”.</li><li>Digite o nome cadastrado e o PIN de 6 números.</li></ol><p>Após 5 tentativas incorretas, o acesso fica temporariamente bloqueado por 15 minutos.</p></div>
  <div className="team-list-head"><b>Colaboradores cadastrados</b><span>{rows.length}</span><button className="text-btn" type="button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
  {rows.length===0?<div className="empty"><Users size={22}/><p>Nenhum colaborador cadastrado ainda.</p></div>:<div className="team-list">{rows.map(r=><div className="team-row" key={r.id}><div><b>{r.name}</b><small>{roles.find(x=>x.value===r.role)?.label||r.role} · {r.active?"Acesso ativo":"Acesso bloqueado"}</small></div><div className="stock-actions"><button className="small-action" type="button" disabled={busy} onClick={()=>{setResetId(r.id);setResetPin("");}}><KeyRound size={14}/> PIN</button><button className={r.active?"small-action danger":"small-action"} type="button" disabled={busy} onClick={()=>void toggle(r)}>{r.active?<><UserX size={14}/> Bloquear</>:<><UserCheck size={14}/> Ativar</>}</button></div></div>)}</div>}
  {resetId&&<form className="invite-form" onSubmit={reset}><div className="panel-head"><div><h3>Redefinir PIN</h3><p>{rows.find(r=>r.id===resetId)?.name}</p></div></div><label>Novo PIN (6 números)<input type="password" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} value={resetPin} onChange={e=>setResetPin(e.target.value.replace(/\D/g,"").slice(0,6))} required/></label><div className="stock-actions"><button className="primary" disabled={busy||resetPin.length!==6}>Salvar novo PIN</button><button className="secondary" type="button" onClick={()=>setResetId("")}>Cancelar</button></div></form>}
 </section>;
}
