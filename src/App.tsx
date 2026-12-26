import { useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Activity, Archive, ArrowDownLeft, ArrowUpRight, BarChart3, Beer, Boxes, ChevronRight, CircleDollarSign, ClipboardList, CreditCard, LayoutDashboard, Package, Plus, Search, Settings, ShieldCheck, ShoppingCart, Users, Wallet, X, Minus, Trash2, LockKeyhole, LogOut, Truck, Store, CheckCircle2 } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { getCurrentBusiness, isSupabaseConfigured, supabase, type Business } from "./lib/supabase";
import Team from "./components/Team";
import Orders from "./components/Orders";

type Product = { id:string; name:string; sku:string|null; price:number; cost_price:number; stock_quantity:number; min_stock:number; stock_controlled:boolean; active:boolean; category_id:string|null };
type Sale = { id:string; total:number; status:string; created_at:string };
type CashSession = { id:string; opening_amount:number; status:string; opened_at:string; expected_cash?:number|null; cash_difference?:number|null };
type Expense = { id:string; description:string; category:string|null; amount:number; paid_at:string; purchase_id?:string|null; payment_method?:string };
type StockMovement = { id:string; product_id:string; movement_type:string; quantity:number; note:string|null; created_at:string; created_by:string|null };
type Supplier = { id:string; name:string; contact_name:string|null; phone:string|null; notes:string|null; active:boolean };
type Purchase = { id:string; supplier_name:string|null; total:number; payment_method:string; payment_status:string; note:string|null; created_at:string; paid_at?:string|null };
type PurchaseLineDraft = { product_id:string; quantity:string; unit_cost:string };
type CartItem = { product:Product; quantity:number };
type View = "dashboard"|"pdv"|"orders"|"products"|"stock"|"purchases"|"sales"|"finance"|"team"|"settings";
const money=(n:number)=>Number(n||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const nav:{id:View;label:string;icon:typeof LayoutDashboard}[]=[
 {id:"dashboard",label:"Visão geral",icon:LayoutDashboard},{id:"pdv",label:"Frente de caixa",icon:ShoppingCart},{id:"orders",label:"Pedidos",icon:ClipboardList},
 {id:"products",label:"Produtos",icon:Package},{id:"stock",label:"Estoque",icon:Boxes},{id:"purchases",label:"Compras e fornecedores",icon:Truck},
 {id:"sales",label:"Vendas",icon:ClipboardList},{id:"finance",label:"Financeiro",icon:Wallet},
 {id:"team",label:"Equipe",icon:Users},{id:"settings",label:"Configurações",icon:Settings}
];

export default function App(){
 const [session,setSession]=useState<Session|null>(null),[business,setBusiness]=useState<Business|null>(null);
 const [view,setView]=useState<View>("dashboard"),[products,setProducts]=useState<Product[]>([]),[sales,setSales]=useState<Sale[]>([]);
 const [cash,setCash]=useState<CashSession|null>(null),[cart,setCart]=useState<CartItem[]>([]),[expenses,setExpenses]=useState<Expense[]>([]),[stockMovements,setStockMovements]=useState<StockMovement[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[search,setSearch]=useState("");
 const [loginMode,setLoginMode]=useState<"owner"|"staff">("owner"),[staffName,setStaffName]=useState(""),[staffPin,setStaffPin]=useState("");
 const [authMode,setAuthMode]=useState<"login"|"signup">("login"),[businessName,setBusinessName]=useState("Rancho Amigos do Copo");
 const [showProduct,setShowProduct]=useState(false),[showOpenCash,setShowOpenCash]=useState(false),[showExpense,setShowExpense]=useState(false),[showCloseCash,setShowCloseCash]=useState(false),[showStockModal,setShowStockModal]=useState(false);
 const [productName,setProductName]=useState(""),[productSku,setProductSku]=useState(""),[productPrice,setProductPrice]=useState(""),[productCost,setProductCost]=useState(""),[productStock,setProductStock]=useState("0");
 const [openingAmount,setOpeningAmount]=useState("0"),[discount,setDiscount]=useState("0"),[paymentMethod,setPaymentMethod]=useState("pix"),[scanCode,setScanCode]=useState(""),[cashReceived,setCashReceived]=useState("");
 const [expenseDescription,setExpenseDescription]=useState(""),[expenseCategory,setExpenseCategory]=useState("Operacional"),[expenseAmount,setExpenseAmount]=useState(""),[expensePayment,setExpensePayment]=useState("pix"),[countedCash,setCountedCash]=useState(""),[expectedCash,setExpectedCash]=useState<number|null>(null);
 const [stockProduct,setStockProduct]=useState<Product|null>(null),[stockQuantity,setStockQuantity]=useState(""),[stockType,setStockType]=useState("entry"),[stockNote,setStockNote]=useState("");
 const [showMinStockModal,setShowMinStockModal]=useState(false),[minStockValue,setMinStockValue]=useState("5");
 const [suppliers,setSuppliers]=useState<Supplier[]>([]),[purchases,setPurchases]=useState<Purchase[]>([]);
 const [showSupplierModal,setShowSupplierModal]=useState(false),[showPurchaseModal,setShowPurchaseModal]=useState(false),[showSettlePurchase,setShowSettlePurchase]=useState(false);
 const [supplierName,setSupplierName]=useState(""),[supplierContact,setSupplierContact]=useState(""),[supplierPhone,setSupplierPhone]=useState(""),[supplierNotes,setSupplierNotes]=useState("");
 const [purchaseSupplier,setPurchaseSupplier]=useState(""),[purchasePayment,setPurchasePayment]=useState("pix"),[purchasePaymentStatus,setPurchasePaymentStatus]=useState("pending"),[purchaseNote,setPurchaseNote]=useState("");
 const [settlementPurchase,setSettlementPurchase]=useState<Purchase|null>(null),[settlementPayment,setSettlementPayment]=useState("pix");
 const [purchaseLines,setPurchaseLines]=useState<PurchaseLineDraft[]>([{product_id:"",quantity:"1",unit_cost:""}]);
 const [theme,setTheme]=useState<"light"|"dark"|"system">(()=>{const saved=localStorage.getItem("rancho-theme");return saved==="dark"||saved==="system"?"dark": "light";});

 useEffect(()=>{
  const saved=localStorage.getItem("rancho-theme");
  const initial=saved==="dark"||saved==="system"?saved:"light";
  setTheme(initial);
  const apply=()=>{const dark=initial==="dark"||(initial==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=dark?"dark":"light";};
  apply();
  const media=window.matchMedia("(prefers-color-scheme: dark)");
  const listener=()=>{if((localStorage.getItem("rancho-theme")||"light")==="system")document.documentElement.dataset.theme=media.matches?"dark":"light";};
  media.addEventListener("change",listener);
  return()=>media.removeEventListener("change",listener);
 },[]);
 function changeTheme(next:"light"|"dark"|"system"){setTheme(next);localStorage.setItem("rancho-theme",next);const dark=next==="dark"||(next==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=dark?"dark":"light";}
 useEffect(()=>{
  if(!supabase){setLoading(false);return;}
  supabase.auth.getSession().then(({data})=>setSession(data.session));
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>setSession(next));
  return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{
  let active=true;
  async function load(){
   if(!session?.user){setBusiness(null);setProducts([]);setSales([]);setCash(null);setLoading(false);return;}
   setLoading(true);setError("");
   try{
    const b=await getCurrentBusiness(session.user.id);if(!active)return;setBusiness(b);
    if(b){
     const [p,s,c]=await Promise.all([
      supabase!.from("products").select("id,name,sku,price,cost_price,stock_quantity,min_stock,stock_controlled,active,category_id").eq("business_id",b.id).eq("active",true).order("name"),
      supabase!.from("sales").select("id,total,status,created_at").eq("business_id",b.id).order("created_at",{ascending:false}).limit(100),
      supabase!.from("cash_sessions").select("id,opening_amount,status,opened_at").eq("business_id",b.id).eq("status","open").order("opened_at",{ascending:false}).limit(1).maybeSingle()
     ]);
     if(p.error)throw p.error;if(s.error)throw s.error;if(c.error)throw c.error;
     if(active){setProducts((p.data||[]) as Product[]);setSales((s.data||[]) as Sale[]);setCash(c.data as CashSession|null);setView(b.role==="waiter"||b.role==="kitchen"?"orders":"dashboard");}
    }
   }catch(e){if(active)setError(e instanceof Error?e.message:"Não foi possível carregar os dados.");}
   finally{if(active)setLoading(false);}
  }
  load();return()=>{active=false;};
 },[session]);
 useEffect(()=>{
  let active=true;
  async function loadExpenses(){
   if(!supabase||!business){setExpenses([]);return;}
   const {data,error}=await supabase.from("expenses").select("id,description,category,amount,paid_at,purchase_id,payment_method").eq("business_id",business.id).order("paid_at",{ascending:false}).limit(100);
   if(!active)return;
   if(error)setError(error.message);else setExpenses((data||[]) as Expense[]);
  }
  loadExpenses();return()=>{active=false;};
 },[business]);
 useEffect(()=>{
  let active=true;
  async function loadStockMovements(){
   if(!supabase||!business){setStockMovements([]);return;}
   const {data,error}=await supabase.from("stock_movements").select("id,product_id,movement_type,quantity,note,created_at,created_by").eq("business_id",business.id).order("created_at",{ascending:false}).limit(100);
   if(!active)return;
   if(error)setError(error.message);else setStockMovements((data||[]) as StockMovement[]);
  }
  loadStockMovements();return()=>{active=false;};
 },[business]);
 useEffect(()=>{
  let active=true;
  async function loadPurchasesAndSuppliers(){
   if(!supabase||!business){setSuppliers([]);setPurchases([]);return;}
   const [supplierResult,purchaseResult]=await Promise.all([
    supabase.from("suppliers").select("id,name,contact_name,phone,notes,active").eq("business_id",business.id).eq("active",true).order("name"),
    supabase.from("purchases").select("id,supplier_name,total,payment_method,payment_status,note,created_at,paid_at").eq("business_id",business.id).order("created_at",{ascending:false}).limit(100)
   ]);
   if(!active)return;
   if(supplierResult.error)setError(supplierResult.error.message);else setSuppliers((supplierResult.data||[]) as Supplier[]);
   if(purchaseResult.error)setError(purchaseResult.error.message);else setPurchases((purchaseResult.data||[]) as Purchase[]);
  }
  loadPurchasesAndSuppliers();return()=>{active=false;};
 },[business]);

 const todaySales=useMemo(()=>sales.filter(s=>new Date(s.created_at).toDateString()===new Date().toDateString()&&s.status==="paid"),[sales]);
 const totalToday=todaySales.reduce((a,s)=>a+Number(s.total),0);
 const todayExpenses=expenses.filter(e=>new Date(e.paid_at).toDateString()===new Date().toDateString());
 const totalExpensesToday=todayExpenses.reduce((a,e)=>a+Number(e.amount),0);
 const pendingPurchases=purchases.filter(p=>p.payment_status==="pending");
 const totalPendingPurchases=pendingPurchases.reduce((sum,p)=>sum+Number(p.total),0);
 const lowStock=products.filter(p=>p.stock_controlled&&Number(p.stock_quantity)<=Number(p.min_stock??5));
 const outOfStock=products.filter(p=>p.stock_controlled&&Number(p.stock_quantity)<=0);
 const inventoryCost=products.filter(p=>p.stock_controlled).reduce((sum,p)=>sum+Number(p.stock_quantity)*Number(p.cost_price),0);
 const stockFiltered=products.filter(p=>p.name.toLowerCase().includes(search.toLowerCase()));
 const filtered=products.filter(p=>p.name.toLowerCase().includes(search.toLowerCase()));
 const cartTotal=cart.reduce((sum,item)=>sum+Number(item.product.price)*item.quantity,0);
 const finalTotal=Math.max(0,cartTotal-Math.max(0,Number(discount)||0));
 function addToCart(product:Product){setCart(old=>{const found=old.find(i=>i.product.id===product.id);return found?old.map(i=>i.product.id===product.id?{...i,quantity:i.quantity+1}:i):[...old,{product,quantity:1}];});}
 function scanProduct(){const code=scanCode.trim();if(!code)return;const product=products.find(p=>(p.sku||"").trim().toLowerCase()===code.toLowerCase());if(product){addToCart(product);setScanCode("");setError("");}else{setError("Código não encontrado. Cadastre o código no produto ou procure pelo nome.");}}
 function changeQty(id:string,delta:number){setCart(old=>old.map(i=>i.product.id===id?{...i,quantity:i.quantity+delta}:i).filter(i=>i.quantity>0));}
 async function login(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setError("");setNotice("");
  if(authMode==="signup"){
   const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin}});
   if(error)setError(error.message);
   else if(data.session)setNotice("Conta criada com sucesso. Vamos configurar o estabelecimento.");
   else setNotice("Cadastro iniciado. Confira seu e-mail para confirmar a conta e depois entre no sistema.");
  }else{
   const {error}=await supabase.auth.signInWithPassword({email,password});
   if(error)setError(error.message);
   else { const {error:inviteError}=await supabase.rpc("accept_business_invitations"); if(inviteError)setError(inviteError.message); }
  }
  setBusy(false);
 }
 async function loginStaff(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.functions.invoke("rancho-staff-auth",{body:{action:"login",business_id:"3ac2d142-67cc-4eb6-99a6-119a15b28579",name:staffName.trim(),pin:staffPin}});
  if(error||data?.error)setError(data?.error||error?.message||"Não foi possível entrar.");
  else if(data?.access_token&&data?.refresh_token){
   const {error:sessionError}=await supabase.auth.setSession({access_token:data.access_token,refresh_token:data.refresh_token});
   if(sessionError)setError(sessionError.message);else{setStaffPin("");setNotice("Acesso liberado. Bem-vindo ao Rancho!");}
  }else setError("Resposta de autenticação inválida.");
  setBusy(false);
 }
 async function createBusiness(e:FormEvent){
  e.preventDefault();if(!supabase||!session?.user)return;setBusy(true);setError("");setNotice("");
  const {error}=await supabase.rpc("create_business_for_current_user",{business_name:businessName.trim()});
  if(error)setError(error.message);
  else{
   const b=await getCurrentBusiness(session.user.id);
   setBusiness(b);
   setNotice("Estabelecimento vinculado com sucesso.");
  }
  setBusy(false);
 }
 async function logout(){await supabase?.auth.signOut();}
 async function addProduct(e:FormEvent){
  e.preventDefault();if(!supabase||!business)return;setBusy(true);setError("");
  const {data,error}=await supabase.from("products").insert({business_id:business.id,name:productName.trim(),sku:productSku.trim()||null,price:Number(productPrice),cost_price:Number(productCost||0),stock_quantity:Number(productStock||0),min_stock:5,stock_controlled:true,active:true}).select("id,name,sku,price,cost_price,stock_quantity,min_stock,stock_controlled,active,category_id").single();
  if(error)setError(error.message);else if(data)setProducts(old=>[...old,data as Product].sort((a,b)=>a.name.localeCompare(b.name)));
  setBusy(false);if(!error){setShowProduct(false);setProductName("");setProductSku("");setProductPrice("");setProductCost("");setProductStock("0");setNotice("Produto cadastrado.");}
 }
 async function openCash(e:FormEvent){
  e.preventDefault();if(!supabase||!business||!session?.user)return;setBusy(true);setError("");
  const {data,error}=await supabase.from("cash_sessions").insert({business_id:business.id,opening_amount:Number(openingAmount),opened_by:session.user.id,status:"open"}).select("id,opening_amount,status,opened_at").single();
  if(error)setError(error.message);else{setCash(data as CashSession);setShowOpenCash(false);setNotice("Caixa aberto com sucesso.");}
  setBusy(false);
 }
 async function finishSale(){
  if(!supabase||!business||!cash||cart.length===0)return;
  if(finalTotal<=0){setError("O total da venda precisa ser maior que zero.");return;}
  if(paymentMethod==="cash"&&Number(cashReceived)<finalTotal){setError("O valor recebido precisa ser igual ou maior que o total.");return;}
  setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.rpc("checkout_sale",{p_business_id:business.id,p_cash_session_id:cash.id,p_items:cart.map(i=>({product_id:i.product.id,quantity:i.quantity})),p_payment_method:paymentMethod,p_discount:Math.max(0,Number(discount)||0)});
  if(error)setError(error.message);else{
   setCart([]);setDiscount("0");setCashReceived("");setScanCode("");setNotice("Venda registrada com sucesso. Código: "+String(data).slice(0,8).toUpperCase()+(paymentMethod==="cash"?" · Troco: "+money(Math.max(0,Number(cashReceived)-finalTotal)):""));
   const [p,s]=await Promise.all([
    supabase.from("products").select("id,name,sku,price,cost_price,stock_quantity,min_stock,stock_controlled,active,category_id").eq("business_id",business.id).eq("active",true).order("name"),
    supabase.from("sales").select("id,total,status,created_at").eq("business_id",business.id).order("created_at",{ascending:false}).limit(100)
   ]);
   if(!p.error&&p.data)setProducts(p.data as Product[]);if(!s.error&&s.data)setSales(s.data as Sale[]);
  }
  setBusy(false);
 }

 async function adjustStock(e:FormEvent){
  e.preventDefault();if(!supabase||!business||!stockProduct)return;
  setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.rpc("adjust_product_stock",{
   p_business_id:business.id,p_product_id:stockProduct.id,p_quantity:Number(stockQuantity),
   p_movement_type:stockType,p_note:stockNote.trim()||null
  });
  if(error)setError(error.message);else{
   setProducts(old=>old.map(p=>p.id===stockProduct.id?{...p,stock_quantity:Number(data)}:p));
   const {data:movementRows,error:movementError}=await supabase.from("stock_movements").select("id,product_id,movement_type,quantity,note,created_at,created_by").eq("business_id",business.id).order("created_at",{ascending:false}).limit(100);
   if(movementError)setError(movementError.message);else setStockMovements((movementRows||[]) as StockMovement[]);
   setNotice(stockType==="entry"?"Entrada de estoque registrada.":"Saída de estoque registrada.");
   setShowStockModal(false);setStockQuantity("");setStockNote("");setStockProduct(null);
  }
  setBusy(false);
 }
 async function saveMinStock(e:FormEvent){
  e.preventDefault();if(!supabase||!business||!stockProduct)return;
  const value=Number(minStockValue);
  if(!Number.isFinite(value)||value<0){setError("Informe um limite igual ou maior que zero.");return;}
  setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.rpc("set_product_min_stock",{p_business_id:business.id,p_product_id:stockProduct.id,p_min_stock:value});
  if(error)setError(error.message);else{
   setProducts(old=>old.map(p=>p.id===stockProduct.id?{...p,min_stock:Number(data)}:p));
   setShowMinStockModal(false);setStockProduct(null);setNotice("Limite mínimo atualizado.");
  }
  setBusy(false);
 }
 async function addSupplier(e:FormEvent){
  e.preventDefault();if(!supabase||!business)return;
  setBusy(true);setError("");setNotice("");
  const {data,error}=await supabase.from("suppliers").insert({business_id:business.id,name:supplierName.trim(),contact_name:supplierContact.trim()||null,phone:supplierPhone.trim()||null,notes:supplierNotes.trim()||null}).select("id,name,contact_name,phone,notes,active").single();
  if(error)setError(error.message);else if(data){setSuppliers(old=>[...old,data as Supplier].sort((a,b)=>a.name.localeCompare(b.name)));setShowSupplierModal(false);setSupplierName("");setSupplierContact("");setSupplierPhone("");setSupplierNotes("");setNotice("Fornecedor cadastrado.");}
  setBusy(false);
 }
 async function registerPurchase(e:FormEvent){
  e.preventDefault();if(!supabase||!business)return;
  const items=purchaseLines.filter(line=>line.product_id).map(line=>({product_id:line.product_id,quantity:Number(line.quantity),unit_cost:Number(line.unit_cost)}));
  if(!items.length||items.some(item=>!Number.isFinite(item.quantity)||item.quantity<=0||!Number.isFinite(item.unit_cost)||item.unit_cost<0)){setError("Confira os produtos, quantidades e custos da compra.");return;}
  if(purchasePaymentStatus==="paid"&&purchasePayment==="cash"&&!cash){setError("Abra o caixa antes de registrar uma compra paga em dinheiro.");return;}
  setBusy(true);setError("");setNotice("");
  const {error}=await supabase.rpc("register_purchase",{p_business_id:business.id,p_supplier_id:purchaseSupplier||null,p_payment_method:purchasePayment,p_payment_status:purchasePaymentStatus,p_note:purchaseNote.trim()||null,p_items:items,p_cash_session_id:purchasePaymentStatus==="paid"&&purchasePayment==="cash"?cash?.id:null});
  if(error)setError(error.message);else{
   const [p,m,h,x]=await Promise.all([
    supabase.from("products").select("id,name,sku,price,cost_price,stock_quantity,min_stock,stock_controlled,active,category_id").eq("business_id",business.id).eq("active",true).order("name"),
    supabase.from("stock_movements").select("id,product_id,movement_type,quantity,note,created_at,created_by").eq("business_id",business.id).order("created_at",{ascending:false}).limit(100),
    supabase.from("purchases").select("id,supplier_name,total,payment_method,payment_status,note,created_at,paid_at").eq("business_id",business.id).order("created_at",{ascending:false}).limit(100),
    supabase.from("expenses").select("id,description,category,amount,paid_at,purchase_id,payment_method").eq("business_id",business.id).order("paid_at",{ascending:false}).limit(100)
   ]);
   if(!p.error&&p.data)setProducts(p.data as Product[]);if(!m.error&&m.data)setStockMovements(m.data as StockMovement[]);if(!h.error&&h.data)setPurchases(h.data as Purchase[]);if(!x.error&&x.data)setExpenses(x.data as Expense[]);
   setShowPurchaseModal(false);setPurchaseSupplier("");setPurchaseNote("");setPurchaseLines([{product_id:"",quantity:"1",unit_cost:""}]);setNotice("Compra registrada. Estoque e custo dos produtos atualizados.");
  }
  setBusy(false);
 }
 async function settlePurchase(e:FormEvent){
  e.preventDefault();if(!supabase||!business||!settlementPurchase)return;
  if(settlementPayment==="cash"&&!cash){setError("Abra o caixa antes de pagar uma compra em dinheiro.");return;}
  setBusy(true);setError("");setNotice("");
  const {error}=await supabase.rpc("settle_purchase",{p_business_id:business.id,p_purchase_id:settlementPurchase.id,p_payment_method:settlementPayment,p_cash_session_id:settlementPayment==="cash"?cash?.id:null});
  if(error)setError(error.message);else{
   const [purchaseResult,expenseResult]=await Promise.all([
    supabase.from("purchases").select("id,supplier_name,total,payment_method,payment_status,note,created_at,paid_at").eq("business_id",business.id).order("created_at",{ascending:false}).limit(100),
    supabase.from("expenses").select("id,description,category,amount,paid_at,purchase_id,payment_method").eq("business_id",business.id).order("paid_at",{ascending:false}).limit(100)
   ]);
   if(purchaseResult.error)setError(purchaseResult.error.message);else setPurchases((purchaseResult.data||[]) as Purchase[]);
   if(expenseResult.error)setError(expenseResult.error.message);else setExpenses((expenseResult.data||[]) as Expense[]);
   setShowSettlePurchase(false);setSettlementPurchase(null);setNotice("Compra marcada como paga e lançada automaticamente no Financeiro.");
  }
  setBusy(false);
 }
 async function registerExpense(e:FormEvent){
  e.preventDefault();if(!supabase||!business)return;setBusy(true);setError("");setNotice("");
  const {error}=await supabase.rpc("register_expense",{p_business_id:business.id,p_description:expenseDescription.trim(),p_category:expenseCategory,p_amount:Number(expenseAmount),p_payment_method:expensePayment,p_cash_session_id:expensePayment==="cash"?cash?.id:null});
  if(error)setError(error.message);else{
   const {data, error:loadError}=await supabase.from("expenses").select("id,description,category,amount,paid_at").eq("business_id",business.id).order("paid_at",{ascending:false}).limit(100);
   if(loadError)setError(loadError.message);else setExpenses((data||[]) as Expense[]);
   setShowExpense(false);setExpenseDescription("");setExpenseAmount("");setNotice("Despesa registrada com sucesso.");
  }
  setBusy(false);
 }
 async function calculateExpectedCash(){
  if(!supabase||!business||!cash)return null;
  const {data:saleRows,error:saleError}=await supabase.from("sales").select("id").eq("business_id",business.id).eq("status","paid").gte("created_at",cash.opened_at);
  if(saleError){setError(saleError.message);return null;}
  const ids=(saleRows||[]).map(row=>row.id);
  let cashPayments=0;
  if(ids.length){
   const {data:paymentRows,error:paymentError}=await supabase.from("payments").select("amount,method").in("sale_id",ids);
   if(paymentError){setError(paymentError.message);return null;}
   cashPayments=(paymentRows||[]).filter(p=>p.method==="cash").reduce((sum,p)=>sum+Number(p.amount),0);
  }
  const {data:movements,error:movementError}=await supabase.from("cash_movements").select("type,amount").eq("business_id",business.id).eq("cash_session_id",cash.id);
  if(movementError){setError(movementError.message);return null;}
  const otherMovements=(movements||[]).reduce((sum,m)=>{
   if(m.type==="supply")return sum+Number(m.amount);
   if(m.type==="withdrawal"||m.type==="expense")return sum-Number(m.amount);
   return sum;
  },0);
  const expected=Number(cash.opening_amount)+cashPayments+otherMovements;
  setExpectedCash(expected);return expected;
 }
 async function closeCash(e:FormEvent){
  e.preventDefault();if(!supabase||!business||!cash||!session?.user||expectedCash===null)return;
  if(countedCash.trim()===""||!Number.isFinite(Number(countedCash))||Number(countedCash)<0){setError("Informe o dinheiro contado para fechar o caixa.");return;}
  const difference=Number((Number(countedCash)-expectedCash).toFixed(2));
  setBusy(true);setError("");
  const {error}=await supabase.from("cash_sessions").update({closing_amount:Number(countedCash),expected_cash:expectedCash,cash_difference:difference,status:"closed",closed_by:session.user.id,closed_at:new Date().toISOString()}).eq("id",cash.id).eq("business_id",business.id).eq("status","open");
  if(error)setError(error.message);else{setCash(null);setShowCloseCash(false);setCountedCash("");setExpectedCash(null);setNotice("Caixa fechado. "+(difference===0?"Valores conferem.":difference>0?"Sobra de "+money(difference)+" registrada.":"Falta de "+money(Math.abs(difference))+" registrada."));}
  setBusy(false);
 }
 if(!isSupabaseConfigured)return <div className="setup"><img className="brand-logo" src="/rancho-logo.svg" alt="Rancho Amigos do Copo" /><p className="eyebrow">SISTEMA DE GESTÃO</p><h1>Rancho Amigos do Copo</h1><p>O sistema está criado. A conexão com o Supabase precisa ser configurada no ambiente de publicação, sem expor chaves secretas no código.</p><div className="setup-note">Conexão segura pendente · Banco preservado</div></div>;
 if(loading)return <div className="loading"><div className="spinner"/><span>Carregando o Rancho...</span></div>;
 if(!session)return <div className="login-wrap"><div className="login-card"><img className="brand-logo" src="/rancho-logo.svg" alt="Rancho Amigos do Copo" /><p className="eyebrow">ACESSO AO RANCHO</p><h1>Rancho Amigos<br/>do Copo</h1>
  {authMode==="login"&&<div className="stock-actions"><button type="button" className={loginMode==="owner"?"primary":"secondary"} onClick={()=>{setLoginMode("owner");setError("");setNotice("");}}>Proprietário</button><button type="button" className={loginMode==="staff"?"primary":"secondary"} onClick={()=>{setLoginMode("staff");setError("");setNotice("");}}>Acesso de colaborador</button></div>}
  {loginMode==="staff"&&authMode==="login"?<form onSubmit={loginStaff}><p className="muted">Entre com seu nome e PIN de 6 números. Não precisa de e-mail.</p><label>Nome do colaborador<input value={staffName} onChange={e=>setStaffName(e.target.value)} required autoComplete="username"/></label><label>PIN de acesso<input type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} minLength={6} value={staffPin} onChange={e=>setStaffPin(e.target.value.replace(/\D/g,"").slice(0,6))} required autoComplete="current-password"/></label>{error&&<p className="error">{error}</p>}{notice&&<p className="notice">{notice}</p>}<button className="primary full" disabled={busy||staffPin.length!==6}>{busy?"Verificando...":"Entrar com PIN"}</button></form>:<form onSubmit={login}><p className="muted">{authMode==="signup"?"Crie sua conta para acessar a gestão do estabelecimento.":"Entre para acessar a gestão do estabelecimento."}</p><label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label>Senha<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={6} autoComplete={authMode==="signup"?"new-password":"current-password"}/></label>{error&&<p className="error">{error}</p>}{notice&&<p className="notice">{notice}</p>}<button className="primary full" disabled={busy}>{busy?(authMode==="signup"?"Criando conta...":"Entrando..."):(authMode==="signup"?"Criar minha conta":"Entrar no sistema")}</button><button type="button" className="secondary full" onClick={()=>{setAuthMode(authMode==="signup"?"login":"signup");setLoginMode("owner");setError("");setNotice("");}}>{authMode==="signup"?"Já tenho uma conta · Entrar":"Não tem conta? Criar conta"}</button></form>}
  <p className="tiny">Acesso protegido pelo Supabase.</p></div></div>;
 if(!business)return <div className="setup"><img className="brand-logo" src="/rancho-logo.svg" alt="Rancho Amigos do Copo" /><p className="eyebrow">CONFIGURAÇÃO INICIAL</p><h1>Cadastre o estabelecimento</h1><p>Sua conta está autenticada. Informe o nome do estabelecimento para vinculá-lo ao seu usuário como proprietário.</p><form className="login-card" onSubmit={createBusiness}><label>Nome do estabelecimento<input value={businessName} onChange={e=>setBusinessName(e.target.value)} required maxLength={100}/></label>{error&&<p className="error">{error}</p>}<button className="primary full" disabled={busy}>{busy?"Vinculando...":"Cadastrar estabelecimento"}</button></form><button className="secondary" onClick={logout}>Sair desta conta</button></div>;

 return <div className="app-shell">
  <main className="main"><header className="topbar"><div className="topbar-heading">{view!=="dashboard"&&<button className="back-dashboard" onClick={()=>setView("dashboard")}><LayoutDashboard size={16}/> Painel principal</button>}<p className="eyebrow">RANCHO AMIGOS DO COPO</p><h2>{view==="dashboard"?"Central de operações":nav.find(n=>n.id===view)?.label}</h2></div><div className="top-actions"><span className="date-label">{new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"})}</span><div className="avatar">R</div><button type="button" className="signout-btn" onClick={logout} title="Encerrar sessão"><LogOut size={16}/><span>Sair</span></button></div></header>
   {error&&<div className="alert"><Activity size={17}/>{error}<button onClick={()=>setError("")}><X size={15}/></button></div>}{notice&&<div className="notice"><ShieldCheck size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
   {view==="dashboard"&&<><section className="welcome overview-welcome"><div className="overview-brand"><img className="overview-logo" src="/rancho-logo.svg" alt="Logotipo oficial Rancho Amigos do Copo"/><div><span className="overview-kicker">RANCHO AMIGOS DO COPO</span><p>Resumo da operação</p></div></div><button className="primary overview-pdv" onClick={()=>setView("pdv")}><ShoppingCart size={17}/> Frente de caixa</button></section>
    <section className="quick-actions"><div className="quick-actions-heading"><div><h3>O que você deseja fazer?</h3><p>Acesse qualquer área diretamente, sem procurar abas.</p></div></div><div className="quick-actions-grid">{nav.filter(item=>item.id!=="dashboard"&&(business.role==="owner"||business.role==="manager"||(business.role==="waiter"&&item.id==="orders")||(business.role==="kitchen"&&item.id==="orders")||(business.role==="cashier"&&["pdv","orders","sales"].includes(item.id)))).map(item=><button key={item.id} className="quick-action-card" onClick={()=>setView(item.id)}><span className="quick-action-icon"><item.icon size={21}/></span><span className="quick-action-copy"><b>{item.label}</b><small>{({pdv:"Registrar uma venda",orders:"Lançar e acompanhar comandas",products:"Adicionar e consultar itens",stock:"Entradas, saídas e reposição",purchases:"Registrar compras e gerenciar fornecedores",sales:"Consultar vendas realizadas",finance:"Despesas e fechamento do caixa",team:"Acessos e funções da equipe",settings:"Preferências do estabelecimento"} as Record<string,string>)[item.id]}</small></span><ChevronRight size={17} className="quick-action-arrow"/></button>)}</div></section>
    <section className="stats"><Stat icon={CircleDollarSign} label="Vendas de hoje" value={money(totalToday)} note={todaySales.length+" vendas registradas"}/><Stat icon={Package} label="Produtos ativos" value={String(products.length)} note="Catálogo atual"/><Stat icon={Boxes} label="Estoque baixo" value={String(lowStock.length)} note="Até 5 unidades"/><Stat icon={BarChart3} label="Vendas carregadas" value={String(sales.length)} note="Últimos 100 registros"/></section>
    <section className="content-grid"><div className="panel"><div className="panel-head"><div><h3>Vendas recentes</h3><p>Movimentações registradas no sistema</p></div><button className="text-btn" onClick={()=>setView("sales")}>Ver todas <ChevronRight size={15}/></button></div>{sales.length===0?<Empty text="Nenhuma venda registrada ainda."/>:<div className="sale-list">{sales.slice(0,6).map(s=><div className="sale-row" key={s.id}><div className="sale-icon"><CreditCard size={17}/></div><div className="sale-info"><b>Venda #{s.id.slice(0,8).toUpperCase()}</b><small>{new Date(s.created_at).toLocaleString("pt-BR")}</small></div><strong>{money(Number(s.total))}</strong><span className={s.status==="paid"?"status paid":"status"}>{s.status==="paid"?"Pago":s.status}</span></div>)}</div>}</div>
     <div className="panel"><div className="panel-head"><div><h3>Atenção ao estoque</h3><p>Itens que precisam de reposição</p></div><Archive size={19}/></div>{lowStock.length===0?<Empty text="Nenhum alerta de estoque baixo."/>:lowStock.slice(0,5).map(p=><div className="stock-row" key={p.id}><div><b>{p.name}</b><small>Estoque atual</small></div><strong>{p.stock_quantity}</strong></div>)}</div></section></>}
   {view==="pdv"&&<section className="pdv-layout"><div className="panel catalog"><div className="panel-head"><div><h3>Produtos para venda</h3><p>Selecione para adicionar ao carrinho</p></div><span className={cash?"status paid":"status warning"}>{cash?"Caixa aberto":"Caixa fechado"}</span></div><div className="scanner-entry"><label><span><ShoppingCart size={15}/> Bipar código de barras ou digitar SKU</span><input value={scanCode} onChange={e=>setScanCode(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();scanProduct();}}} placeholder="Passe o leitor ou digite o código..." autoComplete="off"/></label><button className="primary" type="button" onClick={scanProduct}>Adicionar item</button></div><div className="searchbox"><Search size={17}/><input placeholder="Ou buscar produto pelo nome..." value={search} onChange={e=>setSearch(e.target.value)}/></div>{filtered.length===0?<Empty text="Cadastre produtos para começar a vender."/>:<div className="product-grid">{filtered.map(p=><button className="product-tile" key={p.id} onClick={()=>addToCart(p)} disabled={p.stock_controlled&&Number(p.stock_quantity)<=0}><span className="product-tile-icon"><Beer size={19}/></span><b>{p.name}</b><strong>{money(Number(p.price))}</strong>{p.stock_controlled&&<small>Estoque: {p.stock_quantity}</small>}</button>)}</div>}</div>
    <div className="panel cart-panel"><div className="panel-head"><div><h3>Comanda de venda</h3><p>{cart.length} tipos de produto</p></div><ShoppingCart size={19}/></div>{!cash?<div className="cash-closed"><LockKeyhole size={25}/><b>Abra o caixa para vender</b><p>Informe o valor inicial do caixa.</p><button className="primary" onClick={()=>setShowOpenCash(true)}>Abrir caixa</button></div>:<><div className="cash-open-info"><span className="live-dot"/> Caixa aberto desde {new Date(cash.opened_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})} · Inicial {money(Number(cash.opening_amount))}</div><div className="cart-items">{cart.length===0?<Empty text="Seu carrinho está vazio."/>:cart.map(i=><div className="cart-item" key={i.product.id}><div className="cart-item-info"><b>{i.product.name}</b><small>{money(Number(i.product.price))} cada</small></div><div className="qty-control"><button onClick={()=>changeQty(i.product.id,-1)}><Minus size={13}/></button><b>{i.quantity}</b><button onClick={()=>changeQty(i.product.id,1)}><Plus size={13}/></button><button className="remove" onClick={()=>setCart(old=>old.filter(x=>x.product.id!==i.product.id))}><Trash2 size={14}/></button></div><strong>{money(Number(i.product.price)*i.quantity)}</strong></div>)}</div><div className="checkout"><label>Desconto (R$)<input type="number" min="0" max={cartTotal} step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>Forma de pagamento<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}><option value="pix">Pix</option><option value="cash">Dinheiro</option><option value="credit">Crédito</option><option value="debit">Débito</option><option value="other">Outro</option></select></label>{paymentMethod==="cash"&&<><label>Valor recebido (R$)<input type="number" min={finalTotal} step="0.01" value={cashReceived} onChange={e=>setCashReceived(e.target.value)} placeholder={finalTotal.toFixed(2)}/></label><div className="change-line"><span>Troco</span><strong>{money(Math.max(0,Number(cashReceived||0)-finalTotal))}</strong></div></>}<div className="total-line"><span>Subtotal</span><b>{money(cartTotal)}</b></div><div className="total-line"><span>Desconto</span><b>- {money(Math.max(0,Number(discount)||0))}</b></div><div className="total-line grand"><span>Total</span><strong>{money(finalTotal)}</strong></div><button className="primary full" onClick={finishSale} disabled={busy||cart.length===0}>{busy?"Registrando...":"Finalizar venda"}</button></div></>}</div></section>}
   {view==="products"&&<section className="panel page-panel"><div className="panel-head"><div><h3>Produtos</h3><p>Catálogo conectado ao banco de dados</p></div><button className="primary" onClick={()=>setShowProduct(true)}><Plus size={17}/> Novo produto</button></div><div className="searchbox"><Search size={17}/><input placeholder="Buscar produto..." value={search} onChange={e=>setSearch(e.target.value)}/></div>{filtered.length===0?<Empty text="Nenhum produto encontrado."/>:<DataTable headers={["Produto","Preço","Custo","Estoque","Status"]}>{filtered.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{money(Number(p.price))}</td><td>{money(Number(p.cost_price))}</td><td>{p.stock_controlled?p.stock_quantity:"Não controlado"}</td><td><span className="status paid">Ativo</span></td></tr>)}</DataTable>}</section>}
   {view==="stock"&&<section className="stock-page">
    <div className="stock-page-heading"><div><h3>Estoque inteligente</h3><p>Reposição, entradas, saídas e histórico automático das vendas.</p></div><button className="primary" onClick={()=>setShowProduct(true)}><Plus size={16}/> Novo produto</button></div>
    <div className="stats compact stock-summary"><Stat icon={Boxes} label="Itens cadastrados" value={String(products.filter(p=>p.stock_controlled).length)} note="Com controle de estoque"/><Stat icon={Archive} label="Precisam de reposição" value={String(lowStock.length)} note="Abaixo do mínimo definido"/><Stat icon={X} label="Sem estoque" value={String(outOfStock.length)} note="Quantidade zerada"/><Stat icon={CircleDollarSign} label="Valor em estoque" value={money(inventoryCost)} note="Pelo preço de custo"/></div>
    <section className="panel page-panel"><div className="panel-head"><div><h3>Posição dos produtos</h3><p>O limite mínimo pode ser configurado individualmente.</p></div></div>
     <div className="searchbox"><Search size={17}/><input placeholder="Buscar produto no estoque..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
     {stockFiltered.length===0?<Empty text="Nenhum produto encontrado."/>:<DataTable headers={["Produto","Disponível","Mínimo","Situação","Ações"]}>{stockFiltered.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{p.stock_controlled?p.stock_quantity:"Sem controle"}</td><td>{p.stock_controlled?p.min_stock:"—"}</td><td>{!p.stock_controlled?<span className="status">Desativado</span>:Number(p.stock_quantity)<=0?<span className="status warning">Sem estoque</span>:Number(p.stock_quantity)<=Number(p.min_stock??5)?<span className="status warning">Repor</span>:<span className="status paid">Normal</span>}</td><td>{p.stock_controlled?<div className="stock-actions"><button className="small-action" onClick={()=>{setStockProduct(p);setStockType("entry");setShowStockModal(true);}}>+ Entrada</button><button className="small-action danger" onClick={()=>{setStockProduct(p);setStockType("exit");setShowStockModal(true);}}>− Saída</button><button className="small-action" onClick={()=>{setStockProduct(p);setMinStockValue(String(p.min_stock??5));setShowMinStockModal(true);}}>Definir mínimo</button></div>:<span className="muted">—</span>}</td></tr>)}</DataTable>}
    </section>
    <section className="panel page-panel stock-history"><div className="panel-head"><div><h3>Histórico de movimentações</h3><p>Baixas automáticas por venda e ajustes manuais.</p></div></div>{stockMovements.length===0?<Empty text="Nenhuma movimentação de estoque registrada."/>:<DataTable headers={["Produto","Movimento","Quantidade","Data","Observação"]}>{stockMovements.slice(0,30).map(m=><tr key={m.id}><td>{products.find(p=>p.id===m.product_id)?.name||"Produto"}</td><td><span className={m.quantity>=0?"status paid":"status warning"}>{m.movement_type==="sale"?"Venda":m.movement_type==="purchase"?"Entrada":m.movement_type==="loss"?"Saída":m.movement_type==="return"?"Devolução":m.movement_type==="adjustment"?"Ajuste":m.movement_type}</span></td><td>{m.quantity>0?"+":""}{m.quantity}</td><td>{new Date(m.created_at).toLocaleString("pt-BR")}</td><td>{m.note||"—"}</td></tr>)}</DataTable>}</section>
   </section>}
   {view==="purchases"&&<section className="purchases-page">
    <div className="stock-page-heading"><div><h3>Compras e fornecedores</h3><p>Registre as reposições e atualize o estoque em uma única operação.</p></div><div className="purchase-top-actions"><button className="secondary" onClick={()=>setShowSupplierModal(true)}><Store size={16}/> Novo fornecedor</button><button className="primary" onClick={()=>setShowPurchaseModal(true)}><Plus size={16}/> Registrar compra</button></div></div>
    <div className="stats compact stock-summary"><Stat icon={Truck} label="Fornecedores ativos" value={String(suppliers.length)} note="Cadastrados no Rancho"/><Stat icon={ClipboardList} label="Compras registradas" value={String(purchases.length)} note="Últimos 100 lançamentos"/><Stat icon={CircleDollarSign} label="Total comprado" value={money(purchases.reduce((sum,p)=>sum+Number(p.total),0))} note="Histórico carregado"/><Stat icon={Wallet} label="Contas a pagar" value={money(totalPendingPurchases)} note={pendingPurchases.length+" compras pendentes"}/></div>
    <section className="panel page-panel"><div className="panel-head"><div><h3>Histórico de compras</h3><p>As compras recebidas entram no estoque automaticamente.</p></div></div>
     {purchases.length===0?<Empty text="Nenhuma compra registrada ainda."/>:<DataTable headers={["Fornecedor","Data","Total","Pagamento","Situação","Ação"]}>{purchases.map(p=><tr key={p.id}><td><b>{p.supplier_name||"Compra avulsa"}</b><small className="purchase-ref">#{p.id.slice(0,8).toUpperCase()}</small></td><td>{new Date(p.created_at).toLocaleString("pt-BR")}</td><td><b>{money(Number(p.total))}</b></td><td>{({cash:"Dinheiro",pix:"Pix",credit:"Crédito",debit:"Débito",other:"Outro"} as Record<string,string>)[p.payment_method]||p.payment_method}</td><td><span className={p.payment_status==="paid"?"status paid":"status warning"}>{p.payment_status==="paid"?"Pago":"Pendente"}</span></td><td>{p.payment_status==="pending"?<button className="small-action" onClick={()=>{setSettlementPurchase(p);setSettlementPayment(p.payment_method||"pix");setShowSettlePurchase(true);}}><CheckCircle2 size={14}/> Pagar</button>:<span className="muted">—</span>}</td></tr>)}</DataTable>}
    </section>
    <section className="panel page-panel"><div className="panel-head"><div><h3>Fornecedores</h3><p>Contatos para facilitar as próximas reposições.</p></div><button className="secondary" onClick={()=>setShowSupplierModal(true)}><Plus size={15}/> Adicionar</button></div>
     {suppliers.length===0?<Empty text="Cadastre seu primeiro fornecedor."/>:<div className="supplier-grid">{suppliers.map(s=><div className="supplier-card" key={s.id}><span className="supplier-icon"><Store size={18}/></span><div><b>{s.name}</b><small>{s.contact_name||"Contato não informado"}</small>{s.phone&&<small>{s.phone}</small>}</div></div>)}</div>}
    </section>
   </section>}
   {view==="sales"&&<section className="panel page-panel"><div className="panel-head"><div><h3>Histórico de vendas</h3><p>Últimas 100 vendas reais</p></div></div>{sales.length===0?<Empty text="Ainda não existem vendas."/>:<DataTable headers={["Identificação","Data","Total","Status"]}>{sales.map(s=><tr key={s.id}><td>#{s.id.slice(0,8).toUpperCase()}</td><td>{new Date(s.created_at).toLocaleString("pt-BR")}</td><td>{money(Number(s.total))}</td><td>{s.status}</td></tr>)}</DataTable>}</section>}
   {view==="finance"&&<section className="panel page-panel"><div className="panel-head"><div><h3>Financeiro</h3><p>Resumo baseado nas vendas pagas reais.</p></div><Wallet/></div><div className="stats compact"><Stat icon={ArrowUpRight} label="Vendas pagas hoje" value={money(totalToday)} note={todaySales.length+" vendas reais"}/><Stat icon={ArrowDownLeft} label="Despesas pagas hoje" value={money(totalExpensesToday)} note={todayExpenses.length+" lançamentos reais"}/><Stat icon={Wallet} label="Contas a pagar" value={money(totalPendingPurchases)} note={pendingPurchases.length+" compras pendentes"}/></div><div className="finance-actions"><button className="primary" onClick={()=>setShowExpense(true)}><Plus size={16}/> Registrar despesa</button>{cash?<button className="secondary" onClick={async()=>{const amount=await calculateExpectedCash();if(amount!==null){setCountedCash("");setShowCloseCash(true);}}}>Fechar caixa</button>:<button className="secondary" onClick={()=>setShowOpenCash(true)}>Abrir caixa</button>}</div>{cash&&<div className="cash-summary"><b>Caixa em andamento</b><span>Aberto desde {new Date(cash.opened_at).toLocaleString("pt-BR")}</span>{expectedCash!==null&&<strong>Valor esperado: {money(expectedCash)}</strong>}</div>}{pendingPurchases.length>0&&<section className="finance-pending"><div className="panel-head"><div><h3>Contas a pagar</h3><p>Compras recebidas que ainda aguardam pagamento.</p></div></div><DataTable headers={["Fornecedor","Data da compra","Valor","Ação"]}>{pendingPurchases.map(p=><tr key={p.id}><td>{p.supplier_name||"Compra avulsa"}</td><td>{new Date(p.created_at).toLocaleDateString("pt-BR")}</td><td><b>{money(Number(p.total))}</b></td><td><button className="small-action" onClick={()=>{setSettlementPurchase(p);setSettlementPayment(p.payment_method||"pix");setShowSettlePurchase(true);}}>Dar baixa</button></td></tr>)}</DataTable></section>}{expenses.length===0?<Empty text="Nenhuma despesa registrada."/>:<DataTable headers={["Descrição","Categoria","Data","Valor"]}>{expenses.slice(0,30).map(e=><tr key={e.id}><td>{e.description}</td><td>{e.category||"—"}</td><td>{new Date(e.paid_at).toLocaleDateString("pt-BR")}</td><td>{money(Number(e.amount))}</td></tr>)}</DataTable>}</section>}
   {view==="orders"&&<Orders businessId={business.id} userId={session.user.id} role={business.role} onSaleComplete={async()=>{const [p,s]=await Promise.all([supabase!.from("products").select("id,name,sku,price,cost_price,stock_quantity,min_stock,stock_controlled,active,category_id").eq("business_id",business.id).eq("active",true).order("name"),supabase!.from("sales").select("id,total,status,created_at").eq("business_id",business.id).order("created_at",{ascending:false}).limit(100)]);if(!p.error&&p.data)setProducts(p.data as Product[]);if(!s.error&&s.data)setSales(s.data as Sale[]);}}/>}
   {view==="team"&&<Team businessId={business.id} userId={session.user.id}/>}
   {view==="settings"&&<section className="settings-page"><section className="panel page-panel"><div className="panel-head"><div><h3>Aparência do aplicativo</h3><p>Escolha como o Rancho aparece neste dispositivo.</p></div><Settings size={20}/></div><div className="theme-options"><button type="button" className={`theme-option ${theme==="light"?"selected":""}`} onClick={()=>changeTheme("light")}><span className="theme-preview theme-preview-light"><i/><i/><i/></span><b>Claro</b><small>Visual branco e leve</small></button><button type="button" className={`theme-option ${theme==="dark"?"selected":""}`} onClick={()=>changeTheme("dark")}><span className="theme-preview theme-preview-dark"><i/><i/><i/></span><b>Escuro</b><small>Confortável em ambientes escuros</small></button><button type="button" className={`theme-option ${theme==="system"?"selected":""}`} onClick={()=>changeTheme("system")}><span className="theme-preview theme-preview-system"><i/><i/><i/></span><b>Automático</b><small>Acompanha o tema do celular</small></button></div><p className="settings-hint">A preferência fica salva neste dispositivo e será aplicada nas próximas visitas.</p></section><section className="panel page-panel"><h3>Estabelecimento</h3><p className="muted">{business.name}</p><p className="muted">Autenticação e dados conectados ao Supabase.</p></section></section>}
  </main>
  {showSupplierModal&&<div className="modal-backdrop" onClick={()=>setShowSupplierModal(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={addSupplier}><div className="panel-head"><div><h3>Novo fornecedor</h3><p>Cadastre os contatos de quem abastece o Rancho.</p></div><button type="button" className="icon-btn" onClick={()=>setShowSupplierModal(false)}><X/></button></div><label>Nome do fornecedor<input value={supplierName} onChange={e=>setSupplierName(e.target.value)} required maxLength={120}/></label><label>Nome do contato (opcional)<input value={supplierContact} onChange={e=>setSupplierContact(e.target.value)} maxLength={100}/></label><label>Telefone / WhatsApp<input value={supplierPhone} onChange={e=>setSupplierPhone(e.target.value)} maxLength={40}/></label><label>Observações<input value={supplierNotes} onChange={e=>setSupplierNotes(e.target.value)} maxLength={240}/></label><button className="primary full" disabled={busy}>{busy?"Salvando...":"Salvar fornecedor"}</button></form></div>}
  {showPurchaseModal&&<div className="modal-backdrop" onClick={()=>setShowPurchaseModal(false)}><form className="modal purchase-modal" onClick={e=>e.stopPropagation()} onSubmit={registerPurchase}><div className="panel-head"><div><h3>Registrar compra</h3><p>Informe os itens recebidos para atualizar o estoque.</p></div><button type="button" className="icon-btn" onClick={()=>setShowPurchaseModal(false)}><X/></button></div>
   <label>Fornecedor<select value={purchaseSupplier} onChange={e=>setPurchaseSupplier(e.target.value)}><option value="">Compra avulsa / sem fornecedor</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <div className="purchase-lines-heading"><b>Produtos recebidos</b><button type="button" className="text-btn" onClick={()=>setPurchaseLines(old=>[...old,{product_id:"",quantity:"1",unit_cost:""}])}><Plus size={14}/> Adicionar item</button></div>
   {purchaseLines.map((line,index)=><div className="purchase-line" key={index}><label>Produto<select value={line.product_id} onChange={e=>setPurchaseLines(old=>old.map((x,i)=>i===index?{...x,product_id:e.target.value,unit_cost:String(products.find(p=>p.id===e.target.value)?.cost_price??"")}:x))}><option value="">Selecione...</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div className="form-row"><label>Quantidade<input type="number" min="0.001" step="0.001" value={line.quantity} onChange={e=>setPurchaseLines(old=>old.map((x,i)=>i===index?{...x,quantity:e.target.value}:x))} required/></label><label>Custo unitário (R$)<input type="number" min="0" step="0.01" value={line.unit_cost} onChange={e=>setPurchaseLines(old=>old.map((x,i)=>i===index?{...x,unit_cost:e.target.value}:x))} required/></label></div>{purchaseLines.length>1&&<button type="button" className="remove-purchase-line" onClick={()=>setPurchaseLines(old=>old.filter((_,i)=>i!==index))}><Trash2 size={14}/> Remover item</button>}</div>)}
   <div className="purchase-total"><span>Total da compra</span><strong>{money(purchaseLines.reduce((sum,line)=>sum+Math.max(0,Number(line.quantity)||0)*Math.max(0,Number(line.unit_cost)||0),0))}</strong></div>
   <div className="form-row"><label>Forma de pagamento<select value={purchasePayment} onChange={e=>setPurchasePayment(e.target.value)}><option value="pix">Pix</option><option value="cash">Dinheiro</option><option value="credit">Crédito</option><option value="debit">Débito</option><option value="other">Outro</option></select></label><label>Situação<select value={purchasePaymentStatus} onChange={e=>setPurchasePaymentStatus(e.target.value)}><option value="pending">Pendente</option><option value="paid">Pago</option></select></label></div>
   <label>Observação (opcional)<input value={purchaseNote} onChange={e=>setPurchaseNote(e.target.value)} maxLength={240} placeholder="Ex.: nota fiscal, número do pedido..."/></label>
   <p className="cash-close-hint">Ao confirmar, as quantidades serão somadas ao estoque e o custo unitário será atualizado no cadastro de cada produto.</p><button className="primary full" disabled={busy||products.length===0}>{busy?"Registrando compra...":"Confirmar compra e atualizar estoque"}</button>
  </form></div>}
  {showSettlePurchase&&settlementPurchase&&<div className="modal-backdrop" onClick={()=>setShowSettlePurchase(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={settlePurchase}><div className="panel-head"><div><h3>Quitar compra</h3><p>{settlementPurchase.supplier_name||"Compra avulsa"} · {money(Number(settlementPurchase.total))}</p></div><button type="button" className="icon-btn" onClick={()=>setShowSettlePurchase(false)}><X/></button></div><label>Forma de pagamento<select value={settlementPayment} onChange={e=>setSettlementPayment(e.target.value)}><option value="pix">Pix</option><option value="cash">Dinheiro</option><option value="credit">Crédito</option><option value="debit">Débito</option><option value="other">Outro</option></select></label>{settlementPayment==="cash"&&!cash&&<p className="error">Abra o caixa antes de pagar em dinheiro.</p>}<p className="cash-close-hint">Ao confirmar, a compra será marcada como paga e lançada automaticamente como despesa no Financeiro. Se for em dinheiro, também será registrada como saída do caixa.</p><button className="primary full" disabled={busy||(settlementPayment==="cash"&&!cash)}>{busy?"Registrando pagamento...":"Confirmar pagamento"}</button></form></div>}
  {showMinStockModal&&stockProduct&&<div className="modal-backdrop" onClick={()=>setShowMinStockModal(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={saveMinStock}><div className="panel-head"><div><h3>Estoque mínimo</h3><p>{stockProduct.name}</p></div><button type="button" className="icon-btn" onClick={()=>setShowMinStockModal(false)}><X/></button></div><label>Alertar quando chegar a<input type="number" min="0" step="0.01" value={minStockValue} onChange={e=>setMinStockValue(e.target.value)} required/></label><p className="cash-close-hint">Quando a quantidade disponível ficar igual ou abaixo desse limite, o produto aparecerá nos alertas de reposição.</p><button className="primary full" disabled={busy}>{busy?"Salvando...":"Salvar limite mínimo"}</button></form></div>}
  {showStockModal&&stockProduct&&<div className="modal-backdrop" onClick={()=>setShowStockModal(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={adjustStock}><div className="panel-head"><div><h3>{stockType==="entry"?"Entrada de estoque":"Saída de estoque"}</h3><p>{stockProduct.name} · Disponível: {stockProduct.stock_quantity}</p></div><button type="button" className="icon-btn" onClick={()=>setShowStockModal(false)}><X/></button></div><label>Quantidade<input type="number" min="0.01" step="0.01" value={stockQuantity} onChange={e=>setStockQuantity(e.target.value)} required/></label><label>Observação (opcional)<input value={stockNote} onChange={e=>setStockNote(e.target.value)} maxLength={160} placeholder="Ex.: compra de fornecedor"/></label><button className="primary full" disabled={busy}>{busy?"Registrando...":stockType==="entry"?"Confirmar entrada":"Confirmar saída"}</button></form></div>}
  {showProduct&&<div className="modal-backdrop" onClick={()=>setShowProduct(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={addProduct}><div className="panel-head"><div><h3>Novo produto</h3><p>Cadastro direto no estoque do Rancho</p></div><button type="button" className="icon-btn" onClick={()=>setShowProduct(false)}><X/></button></div><label>Nome do produto<input value={productName} onChange={e=>setProductName(e.target.value)} required maxLength={100}/></label><label>Código de barras / SKU (opcional)<input value={productSku} onChange={e=>setProductSku(e.target.value)} maxLength={80} placeholder="Bipe ou digite o código"/></label><div className="form-row"><label>Preço de venda<input type="number" min="0.01" step="0.01" value={productPrice} onChange={e=>setProductPrice(e.target.value)} required/></label><label>Preço de custo<input type="number" min="0" step="0.01" value={productCost} onChange={e=>setProductCost(e.target.value)}/></label></div><label>Estoque inicial<input type="number" min="0" step="0.01" value={productStock} onChange={e=>setProductStock(e.target.value)}/></label><button className="primary full" disabled={busy}>{busy?"Salvando...":"Salvar produto"}</button></form></div>}
  {showExpense&&<div className="modal-backdrop" onClick={()=>setShowExpense(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={registerExpense}><div className="panel-head"><div><h3>Registrar despesa</h3><p>O lançamento será salvo no financeiro.</p></div><button type="button" className="icon-btn" onClick={()=>setShowExpense(false)}><X/></button></div><label>Descrição<input value={expenseDescription} onChange={e=>setExpenseDescription(e.target.value)} required maxLength={120}/></label><label>Categoria<select value={expenseCategory} onChange={e=>setExpenseCategory(e.target.value)}><option>Operacional</option><option>Fornecedor</option><option>Aluguel</option><option>Água e energia</option><option>Manutenção</option><option>Outros</option></select></label><label>Valor (R$)<input type="number" min="0.01" step="0.01" value={expenseAmount} onChange={e=>setExpenseAmount(e.target.value)} required/></label><label>Forma de pagamento<select value={expensePayment} onChange={e=>setExpensePayment(e.target.value)}><option value="pix">Pix</option><option value="cash">Dinheiro</option><option value="credit">Crédito</option><option value="debit">Débito</option><option value="other">Outro</option></select></label>{expensePayment==="cash"&&!cash&&<p className="error">Para registrar despesa em dinheiro, abra o caixa primeiro.</p>}<button className="primary full" disabled={busy||(expensePayment==="cash"&&!cash)}>{busy?"Salvando...":"Salvar despesa"}</button></form></div>}
  {showCloseCash&&<div className="modal-backdrop" onClick={()=>setShowCloseCash(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={closeCash}><div className="panel-head"><div><h3>Fechar caixa</h3><p>Confira o esperado e informe o dinheiro contado.</p></div><button type="button" className="icon-btn" onClick={()=>setShowCloseCash(false)}><X/></button></div><div className="cash-close-breakdown"><div><span>Dinheiro esperado</span><strong>{expectedCash===null?"Calculando...":money(expectedCash)}</strong></div><div><span>Dinheiro contado</span><strong>{countedCash===""?"Aguardando contagem":money(Number(countedCash))}</strong></div><div className={countedCash===""||expectedCash===null?"cash-difference pending":Number(countedCash)-expectedCash===0?"cash-difference even":Number(countedCash)-expectedCash>0?"cash-difference surplus":"cash-difference shortage"}><span>Diferença</span><strong>{countedCash===""||expectedCash===null?"—":money(Number(countedCash)-expectedCash)}</strong></div></div><label>Dinheiro contado no caixa (R$)<input type="number" min="0" step="0.01" value={countedCash} onChange={e=>setCountedCash(e.target.value)} placeholder="Digite o valor contado" required/></label><p className="cash-close-hint">A diferença será salva no histórico do fechamento para conferência do responsável.</p><button className="primary full" disabled={busy||expectedCash===null||countedCash===""}>{busy?"Fechando...":"Confirmar fechamento"}</button></form></div>}
  {showOpenCash&&<div className="modal-backdrop" onClick={()=>setShowOpenCash(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={openCash}><div className="panel-head"><div><h3>Abrir caixa</h3><p>Informe o dinheiro disponível no início do turno.</p></div><button type="button" className="icon-btn" onClick={()=>setShowOpenCash(false)}><X/></button></div><label>Valor inicial (R$)<input type="number" min="0" step="0.01" value={openingAmount} onChange={e=>setOpeningAmount(e.target.value)} required/></label><button className="primary full" disabled={busy}>{busy?"Abrindo...":"Confirmar abertura"}</button></form></div>}
 </div>;
}
function Stat({icon:Icon,label,value,note}:{icon:typeof CircleDollarSign;label:string;value:string;note:string}){return <div className="stat-card"><div className="stat-icon"><Icon size={19}/></div><span>{label}</span><strong>{value}</strong><small>{note}</small></div>}
function Empty({text}:{text:string}){return <div className="empty"><div className="empty-icon"><Activity size={20}/></div><p>{text}</p></div>}
function DataTable({headers,children}:{headers:string[];children:ReactNode}){return <div className="table-wrap"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>}
