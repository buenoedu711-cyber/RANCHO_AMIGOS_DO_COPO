create table public.suppliers (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 name text not null,
 contact_name text,
 phone text,
 notes text,
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint suppliers_name_not_blank check (length(trim(name)) > 0)
);
create index suppliers_business_name_idx on public.suppliers(business_id, lower(name));

create table public.purchases (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 supplier_id uuid references public.suppliers(id) on delete set null,
 supplier_name text,
 total numeric(12,2) not null check (total >= 0),
 payment_method text not null default 'other' check (payment_method in ('cash','pix','credit','debit','other')),
 payment_status text not null default 'pending' check (payment_status in ('paid','pending')),
 note text,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index purchases_business_created_idx on public.purchases(business_id, created_at desc);

create table public.purchase_items (
 id uuid primary key default gen_random_uuid(),
 purchase_id uuid not null references public.purchases(id) on delete cascade,
 business_id uuid not null references public.businesses(id) on delete cascade,
 product_id uuid not null references public.products(id),
 quantity numeric(12,3) not null check (quantity > 0),
 unit_cost numeric(12,2) not null check (unit_cost >= 0),
 subtotal numeric(12,2) not null check (subtotal >= 0)
);
create index purchase_items_purchase_idx on public.purchase_items(purchase_id);
create index purchase_items_business_idx on public.purchase_items(business_id);

alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
revoke all on public.suppliers, public.purchases, public.purchase_items from anon, authenticated;
grant select, insert, update on public.suppliers to authenticated;
grant select on public.purchases, public.purchase_items to authenticated;

create policy "Managers read suppliers" on public.suppliers for select to authenticated
using (exists (select 1 from public.business_members m where m.business_id=suppliers.business_id and m.user_id=(select auth.uid()) and m.active and m.role in ('owner','manager')));
create policy "Managers manage suppliers" on public.suppliers for all to authenticated
using (exists (select 1 from public.business_members m where m.business_id=suppliers.business_id and m.user_id=(select auth.uid()) and m.active and m.role in ('owner','manager')))
with check (exists (select 1 from public.business_members m where m.business_id=suppliers.business_id and m.user_id=(select auth.uid()) and m.active and m.role in ('owner','manager')));
create policy "Managers read purchases" on public.purchases for select to authenticated
using (exists (select 1 from public.business_members m where m.business_id=purchases.business_id and m.user_id=(select auth.uid()) and m.active and m.role in ('owner','manager')));
create policy "Managers read purchase items" on public.purchase_items for select to authenticated
using (exists (select 1 from public.business_members m where m.business_id=purchase_items.business_id and m.user_id=(select auth.uid()) and m.active and m.role in ('owner','manager')));
create policy "Managers create purchase headers" on public.purchases for insert to authenticated
with check (exists (select 1 from public.business_members m where m.business_id=purchases.business_id and m.user_id=(select auth.uid()) and m.active and m.role in ('owner','manager')));
create policy "Managers create purchase items" on public.purchase_items for insert to authenticated
with check (exists (select 1 from public.business_members m where m.business_id=purchase_items.business_id and m.user_id=(select auth.uid()) and m.active and m.role in ('owner','manager')));

create or replace function public.register_purchase(
 p_business_id uuid,p_supplier_id uuid,p_payment_method text,p_payment_status text,p_note text,p_items jsonb
) returns uuid language plpgsql set search_path = '' as $function$
declare
 v_purchase_id uuid; v_supplier_name text; v_item jsonb; v_product public.products%rowtype;
 v_quantity numeric; v_unit_cost numeric; v_total numeric := 0;
begin
 if auth.uid() is null then raise exception 'Entre na sua conta para registrar uma compra.'; end if;
 if not exists (select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=auth.uid() and m.active and m.role in ('owner','manager')) then
  raise exception 'Somente proprietário ou gerente pode registrar compras.';
 end if;
 if p_payment_method not in ('cash','pix','credit','debit','other') then raise exception 'Forma de pagamento inválida.'; end if;
 if p_payment_status not in ('paid','pending') then raise exception 'Situação de pagamento inválida.'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Adicione pelo menos um produto à compra.'; end if;
 if p_supplier_id is not null then
  select s.name into v_supplier_name from public.suppliers s where s.id=p_supplier_id and s.business_id=p_business_id and s.active;
  if not found then raise exception 'Fornecedor não encontrado ou inativo.'; end if;
 end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_quantity := (v_item->>'quantity')::numeric; v_unit_cost := (v_item->>'unit_cost')::numeric;
  if v_quantity is null or v_quantity<=0 or v_unit_cost is null or v_unit_cost<0 then raise exception 'Quantidade ou custo inválido em um dos itens.'; end if;
  select * into v_product from public.products where id=(v_item->>'product_id')::uuid and business_id=p_business_id and active=true for update;
  if not found then raise exception 'Um dos produtos não existe ou está inativo.'; end if;
  v_total := v_total + round(v_quantity*v_unit_cost,2);
 end loop;
 insert into public.purchases(business_id,supplier_id,supplier_name,total,payment_method,payment_status,note,created_by)
 values(p_business_id,p_supplier_id,v_supplier_name,round(v_total,2),p_payment_method,p_payment_status,nullif(trim(coalesce(p_note,'')),''),auth.uid())
 returning id into v_purchase_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_quantity := (v_item->>'quantity')::numeric; v_unit_cost := (v_item->>'unit_cost')::numeric;
  select * into v_product from public.products where id=(v_item->>'product_id')::uuid and business_id=p_business_id and active=true for update;
  insert into public.purchase_items(purchase_id,business_id,product_id,quantity,unit_cost,subtotal)
  values(v_purchase_id,p_business_id,v_product.id,v_quantity,v_unit_cost,round(v_quantity*v_unit_cost,2));
  update public.products set stock_quantity=stock_quantity+v_quantity,cost_price=v_unit_cost,updated_at=now()
  where id=v_product.id and business_id=p_business_id;
  insert into public.stock_movements(business_id,product_id,movement_type,quantity,note,created_by)
  values(p_business_id,v_product.id,'purchase',v_quantity,'Compra #'||left(v_purchase_id::text,8),auth.uid());
 end loop;
 return v_purchase_id;
end;
$function$;
revoke execute on function public.register_purchase(uuid,uuid,text,text,text,jsonb) from public, anon;
grant execute on function public.register_purchase(uuid,uuid,text,text,text,jsonb) to authenticated;
