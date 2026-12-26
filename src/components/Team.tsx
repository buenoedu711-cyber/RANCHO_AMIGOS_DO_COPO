import { useEffect, useState, type FormEvent } from "react";
import { MailPlus, Users, ShieldCheck, Trash2 } from "lucide-react";
import { supabase } from "../lib/supabase";

type Invitation = { id:string; email:string; role:string; created_at:string };
const roles = [
 {value:"waiter",label:"Garçom / atendimento"},
 {value:"cashier",label:"Caixa"},
 {value:"kitchen",label:"Cozinha"},
 {value:"manager",label:"Gerente"}
];
export default function Team({businessId,userId}:{businessId:string;userId:string}){
 const [email,setEmail]=useState("");
 const [role,setRole]=useState("waiter");
 const [rows,setRows]=useState<Invitation[]>([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 async function load(){
  if(!supabase)return;
  const {data,error}=await supabase.from("business_invitations").select("id,email,role,created_at").eq("business_id",businessId).order("created_at",{ascending:false});
  if(error)setError(error.message);else setRows((data||[]) as Invitation[]);
 }
 useEffect(()=>{void load();},[businessId]);
 async function invite(e:FormEvent){
  e.preventDefault();if(!supabase)return;
  setBusy(true);setError("");setNotice("");
  const normalized=email.trim().toLowerCase();
  if(!normalized.includes("@")){setError("Informe um e-mail válido.");setBusy(false);return;}
  const {error}=await supabase.from("business_invitations").upsert({business_id:businessId,email:normalized,role,invited_by:userId},{onConflict:"business_id,email"});
  if(error)setError(error.message);
  else{setEmail("");setNotice("Convite preparado. O colaborador deve criar a conta usando exatamente este e-mail; o acesso será vinculado automaticamente.");await load();}
  setBusy(false);
 }
 async function remove(id:string){
  if(!supabase)return;
  const {error}=await supabase.from("business_invitations").delete().eq("id",id);
  if(error)setError(error.message);else{setRows(old=>old.filter(r=>r.id!==id));setNotice("Convite removido.");}
 }
 return <section className="panel page-panel team-page">
  <div className="panel-head"><div><h3>Equipe do Rancho</h3><p>Convide funcionários com acesso individual e função definida.</p></div><Users size={21}/></div>
  <form className="invite-form" onSubmit={invite}>
   <label>E-mail do colaborador<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="funcionario@email.com" required/></label>
   <label>Função<select value={role} onChange={e=>setRole(e.target.value)}>{roles.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
   <button className="primary" disabled={busy}><MailPlus size={16}/>{busy?"Preparando...":"Adicionar colaborador"}</button>
  </form>
  {error&&<p className="error">{error}</p>}{notice&&<p className="notice"><ShieldCheck size={16}/>{notice}</p>}
  <div className="team-help"><b>Como o funcionário entra?</b><ol><li>Você cadastra o e-mail e escolhe a função.</li><li>O funcionário abre o link do Rancho e cria a própria conta com esse mesmo e-mail.</li><li>O sistema vincula a conta automaticamente ao estabelecimento.</li></ol></div>
  <div className="team-list-head"><b>Convites aguardando cadastro</b><span>{rows.length}</span></div>
  {rows.length===0?<div className="empty"><Users size={22}/><p>Nenhum convite pendente.</p></div>:<div className="team-list">{rows.map(r=><div className="team-row" key={r.id}><div><b>{r.email}</b><small>{roles.find(x=>x.value===r.role)?.label||r.role} · {new Date(r.created_at).toLocaleDateString("pt-BR")}</small></div><button className="small-action danger" type="button" onClick={()=>void remove(r.id)} aria-label="Remover convite"><Trash2 size={14}/></button></div>)}</div>}
 </section>;
}