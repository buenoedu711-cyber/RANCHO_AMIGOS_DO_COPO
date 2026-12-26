-- Mesas, comandas, permissões da cozinha e fechamento transacional.
create unique index if not exists dining_tables_business_name_uidx
  on public.dining_tables (business_id, lower(name));

insert into public.dining_tables (business_id, name)
select '3ac2d142-67cc-4eb6-99a6-119a15b28579'::uuid, 'Mesa ' || lpad(n::text, 2, '0')
from generate_series(1,10) as n
where not exists (
  select 1 from public.dining_tables d
  where d.business_id='3ac2d142-67cc-4eb6-99a6-119a15b28579'::uuid
    and lower(d.name)=lower('Mesa ' || lpad(n::text, 2, '0'))
);

drop policy if exists "members read dining tables" on public.dining_tables;
create policy "members read dining tables" on public.dining_tables
for select to authenticated
using (exists (
  select 1 from public.business_members m
  where m.business_id=dining_tables.business_id
    and m.user_id=(select auth.uid()) and m.active
));

drop policy if exists "managers insert dining tables" on public.dining_tables;
create policy "managers insert dining tables" on public.dining_tables
for insert to authenticated
with check (exists (
  select 1 from public.business_members m
  where m.business_id=dining_tables.business_id
    and m.user_id=(select auth.uid()) and m.active
    and m.role in ('owner','manager')
));

drop policy if exists "kitchen update tab items" on public.tab_items;
create policy "kitchen update tab items" on public.tab_items
for update to authenticated
using (exists (
  select 1 from public.business_members m
  where m.business_id=tab_items.business_id
    and m.user_id=(select auth.uid()) and m.active
    and m.role in ('owner','manager','cashier','kitchen','waiter')
))
with check (exists (
  select 1 from public.business_members m
  where m.business_id=tab_items.business_id
    and m.user_id=(select auth.uid()) and m.active
    and m.role in ('owner','manager','cashier','kitchen','waiter')
));

create or replace function public.update_tab_item_status(
  p_business_id uuid, p_item_id uuid, p_status text
) returns void
language plpgsql security invoker set search_path = ''
as $function$
declare v_role text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para atualizar o pedido.'; end if;
  select m.role into v_role from public.business_members m
  where m.business_id=p_business_id and m.user_id=auth.uid() and m.active limit 1;
  if v_role is null then raise exception 'Você não tem acesso a este estabelecimento.'; end if;
  if v_role not in ('owner','manager','cashier','kitchen','waiter') then raise exception 'Seu perfil não pode atualizar pedidos.'; end if;
  if p_status not in ('pending','preparing','ready','served','cancelled') then raise exception 'Status do pedido inválido.'; end if;
  update public.tab_items i set status=p_status
  where i.id=p_item_id and i.business_id=p_business_id
    and exists (select 1 from public.tabs t where t.id=i.tab_id and t.status='open');
  if not found then raise exception 'Item não encontrado ou comanda já encerrada.'; end if;
end;
$function$;

create or replace function public.checkout_tab(
  p_business_id uuid, p_tab_id uuid, p_cash_session_id uuid,
  p_payment_method text, p_discount numeric default 0
) returns uuid
language plpgsql security invoker set search_path = ''
as $function$
declare
  v_tab public.tabs%rowtype;
  v_sale_id uuid;
  v_item public.tab_items%rowtype;
  v_product public.products%rowtype;
  v_subtotal numeric := 0;
  v_discount numeric := coalesce(p_discount,0);
  v_paid numeric;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para fechar a comanda.'; end if;
  if not exists (
    select 1 from public.business_members m
    where m.business_id=p_business_id and m.user_id=auth.uid()
      and m.active and m.role in ('owner','manager','cashier')
  ) then raise exception 'Somente caixa, gerente ou proprietário pode fechar comandas.'; end if;
  if p_payment_method not in ('cash','pix','credit','debit','other') then raise exception 'Forma de pagamento inválida.'; end if;
  if not exists (
    select 1 from public.cash_sessions c
    where c.id=p_cash_session_id and c.business_id=p_business_id and c.status='open'
  ) then raise exception 'Abra o caixa antes de fechar a comanda.'; end if;
  select * into v_tab from public.tabs where id=p_tab_id and business_id=p_business_id for update;
  if not found then raise exception 'Comanda não encontrada.'; end if;
  if v_tab.status <> 'open' then raise exception 'Esta comanda já foi encerrada.'; end if;
  if not exists (
    select 1 from public.tab_items i
    where i.tab_id=p_tab_id and i.business_id=p_business_id and i.status <> 'cancelled'
  ) then raise exception 'Adicione pelo menos um item à comanda.'; end if;
  for v_item in
    select * from public.tab_items i
    where i.tab_id=p_tab_id and i.business_id=p_business_id and i.status <> 'cancelled'
    order by i.product_id
  loop
    if v_item.product_id is null then raise exception 'Um item da comanda não está vinculado a um produto.'; end if;
    select * into v_product from public.products p
    where p.id=v_item.product_id and p.business_id=p_business_id and p.active=true for update;
    if not found then raise exception 'Um produto da comanda não está mais disponível.'; end if;
    if v_product.stock_controlled and v_product.stock_quantity < v_item.quantity then
      raise exception 'Estoque insuficiente para: %', v_product.name;
    end if;
    v_subtotal := v_subtotal + (v_item.unit_price * v_item.quantity);
  end loop;
  if v_discount < 0 or v_discount > v_subtotal then raise exception 'Desconto inválido.'; end if;
  v_paid := v_subtotal-v_discount;
  if v_paid <= 0 then raise exception 'O total da comanda precisa ser maior que zero.'; end if;
  insert into public.sales(business_id,tab_id,total,discount,status,sold_by)
  values(p_business_id,p_tab_id,v_subtotal,v_discount,'paid',auth.uid()) returning id into v_sale_id;
  for v_item in
    select * from public.tab_items i
    where i.tab_id=p_tab_id and i.business_id=p_business_id and i.status <> 'cancelled'
    order by i.product_id
  loop
    select * into v_product from public.products p
    where p.id=v_item.product_id and p.business_id=p_business_id and p.active=true for update;
    insert into public.sale_items(business_id,sale_id,product_id,product_name,quantity,unit_price,line_total)
    values(p_business_id,v_sale_id,v_item.product_id,v_item.product_name,v_item.quantity,v_item.unit_price,v_item.quantity*v_item.unit_price);
    if v_product.stock_controlled then
      update public.products set stock_quantity=stock_quantity-v_item.quantity,updated_at=now()
      where id=v_item.product_id and business_id=p_business_id;
      insert into public.stock_movements(business_id,product_id,movement_type,quantity,note,created_by)
      values(p_business_id,v_item.product_id,'sale',-v_item.quantity,'Comanda '||left(p_tab_id::text,8),auth.uid());
    end if;
  end loop;
  insert into public.payments(business_id,sale_id,method,amount) values(p_business_id,v_sale_id,p_payment_method,v_paid);
  insert into public.cash_movements(business_id,cash_session_id,type,amount,description,created_by)
  values(p_business_id,p_cash_session_id,'sale',v_paid,'Comanda '||left(p_tab_id::text,8),auth.uid());
  update public.tabs set status='closed',closed_at=now() where id=p_tab_id and business_id=p_business_id and status='open';
  return v_sale_id;
end;
$function$;

revoke all on function public.update_tab_item_status(uuid,uuid,text) from public, anon;
grant execute on function public.update_tab_item_status(uuid,uuid,text) to authenticated;
revoke all on function public.checkout_tab(uuid,uuid,uuid,text,numeric) from public, anon;
grant execute on function public.checkout_tab(uuid,uuid,uuid,text,numeric) to authenticated;

create unique index if not exists tabs_one_open_per_table_uidx
  on public.tabs (business_id, table_id) where status='open' and table_id is not null;
