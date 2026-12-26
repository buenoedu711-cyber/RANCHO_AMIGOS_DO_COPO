alter table public.expenses
  add column if not exists purchase_id uuid references public.purchases(id) on delete set null,
  add column if not exists payment_method text not null default 'other';

create unique index if not exists expenses_purchase_id_unique
  on public.expenses(purchase_id)
  where purchase_id is not null;

alter table public.purchases
  add column if not exists paid_at timestamptz;

update public.purchases
set paid_at = created_at
where payment_status = 'paid' and paid_at is null;

insert into public.expenses (business_id, description, category, amount, paid_at, created_by, purchase_id, payment_method)
select p.business_id,
       'Compra - ' || coalesce(nullif(p.supplier_name, ''), 'Fornecedor não informado'),
       'Compras', p.total, coalesce(p.paid_at, p.created_at), p.created_by, p.id, p.payment_method
from public.purchases p
where p.payment_status = 'paid'
  and not exists (select 1 from public.expenses e where e.purchase_id = p.id);

drop function if exists public.register_purchase(uuid, uuid, text, text, text, jsonb);

create or replace function public.register_purchase(
  p_business_id uuid, p_supplier_id uuid, p_payment_method text, p_payment_status text,
  p_note text, p_items jsonb, p_cash_session_id uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_purchase_id uuid;
  v_supplier_name text;
  v_item jsonb;
  v_product public.products%rowtype;
  v_quantity numeric;
  v_unit_cost numeric;
  v_total numeric := 0;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para registrar uma compra.'; end if;
  if not exists (
    select 1 from public.business_members m
    where m.business_id=p_business_id and m.user_id=auth.uid()
      and m.active and m.role in ('owner','manager')
  ) then raise exception 'Somente proprietário ou gerente pode registrar compras.'; end if;
  if p_payment_method not in ('cash','pix','credit','debit','other') then raise exception 'Forma de pagamento inválida.'; end if;
  if p_payment_status not in ('paid','pending') then raise exception 'Situação de pagamento inválida.'; end if;
  if p_payment_status='paid' and p_payment_method='cash' and not exists (
    select 1 from public.cash_sessions c
    where c.id=p_cash_session_id and c.business_id=p_business_id and c.status='open'
  ) then raise exception 'Abra o caixa antes de registrar uma compra paga em dinheiro.'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items)=0 then
    raise exception 'Adicione pelo menos um produto à compra.';
  end if;
  if p_supplier_id is not null then
    select s.name into v_supplier_name from public.suppliers s
    where s.id=p_supplier_id and s.business_id=p_business_id and s.active;
    if not found then raise exception 'Fornecedor não encontrado ou inativo.'; end if;
  end if;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_cost := (v_item->>'unit_cost')::numeric;
    if v_quantity is null or v_quantity <= 0 or v_unit_cost is null or v_unit_cost < 0 then
      raise exception 'Quantidade ou custo inválido em um dos itens.';
    end if;
    select * into v_product from public.products
    where id=(v_item->>'product_id')::uuid and business_id=p_business_id and active=true
    for update;
    if not found then raise exception 'Um dos produtos não existe ou está inativo.'; end if;
    v_total := v_total + round(v_quantity*v_unit_cost,2);
  end loop;
  insert into public.purchases(business_id,supplier_id,supplier_name,total,payment_method,payment_status,note,created_by,paid_at)
  values(p_business_id,p_supplier_id,v_supplier_name,round(v_total,2),p_payment_method,p_payment_status,
         nullif(trim(coalesce(p_note,'')),''),auth.uid(),case when p_payment_status='paid' then now() else null end)
  returning id into v_purchase_id;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_cost := (v_item->>'unit_cost')::numeric;
    select * into v_product from public.products
    where id=(v_item->>'product_id')::uuid and business_id=p_business_id and active=true
    for update;
    insert into public.purchase_items(purchase_id,business_id,product_id,quantity,unit_cost,subtotal)
    values(v_purchase_id,p_business_id,v_product.id,v_quantity,v_unit_cost,round(v_quantity*v_unit_cost,2));
    update public.products set stock_quantity=stock_quantity+v_quantity,cost_price=v_unit_cost,updated_at=now()
    where id=v_product.id and business_id=p_business_id;
    insert into public.stock_movements(business_id,product_id,movement_type,quantity,note,created_by)
    values(p_business_id,v_product.id,'purchase',v_quantity,'Compra #'||left(v_purchase_id::text,8),auth.uid());
  end loop;
  if p_payment_status='paid' then
    insert into public.expenses(business_id,description,category,amount,created_by,purchase_id,payment_method)
    values(p_business_id,'Compra - '||coalesce(nullif(v_supplier_name,''),'Fornecedor não informado'),
           'Compras',round(v_total,2),auth.uid(),v_purchase_id,p_payment_method);
    if p_payment_method='cash' then
      insert into public.cash_movements(business_id,cash_session_id,type,amount,description,created_by)
      values(p_business_id,p_cash_session_id,'expense',round(v_total,2),
             'Compra paga - '||coalesce(nullif(v_supplier_name,''),'Fornecedor não informado'),auth.uid());
    end if;
  end if;
  return v_purchase_id;
end;
$function$;

create or replace function public.settle_purchase(
  p_business_id uuid, p_purchase_id uuid, p_payment_method text, p_cash_session_id uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_purchase public.purchases%rowtype;
  v_expense_id uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para continuar.'; end if;
  if not exists (
    select 1 from public.business_members m
    where m.business_id=p_business_id and m.user_id=auth.uid()
      and m.active and m.role in ('owner','manager')
  ) then raise exception 'Somente proprietário ou gerente pode dar baixa em compras.'; end if;
  if p_payment_method not in ('cash','pix','credit','debit','other') then raise exception 'Forma de pagamento inválida.'; end if;
  select * into v_purchase from public.purchases where id=p_purchase_id and business_id=p_business_id for update;
  if not found then raise exception 'Compra não encontrada.'; end if;
  if v_purchase.payment_status='paid' then raise exception 'Esta compra já está paga.'; end if;
  if p_payment_method='cash' and not exists (
    select 1 from public.cash_sessions c
    where c.id=p_cash_session_id and c.business_id=p_business_id and c.status='open'
  ) then raise exception 'Abra o caixa antes de pagar uma compra em dinheiro.'; end if;
  update public.purchases set payment_status='paid',payment_method=p_payment_method,paid_at=now()
  where id=p_purchase_id and business_id=p_business_id;
  insert into public.expenses(business_id,description,category,amount,created_by,purchase_id,payment_method)
  values(p_business_id,'Compra - '||coalesce(nullif(v_purchase.supplier_name,''),'Fornecedor não informado'),
         'Compras',v_purchase.total,auth.uid(),p_purchase_id,p_payment_method)
  returning id into v_expense_id;
  if p_payment_method='cash' then
    insert into public.cash_movements(business_id,cash_session_id,type,amount,description,created_by)
    values(p_business_id,p_cash_session_id,'expense',v_purchase.total,
           'Compra paga - '||coalesce(nullif(v_purchase.supplier_name,''),'Fornecedor não informado'),auth.uid());
  end if;
  return v_expense_id;
end;
$function$;

revoke execute on function public.register_purchase(uuid,uuid,text,text,text,jsonb,uuid) from public, anon;
grant execute on function public.register_purchase(uuid,uuid,text,text,text,jsonb,uuid) to authenticated;
revoke execute on function public.settle_purchase(uuid,uuid,text,uuid) from public, anon;
grant execute on function public.settle_purchase(uuid,uuid,text,uuid) to authenticated;
