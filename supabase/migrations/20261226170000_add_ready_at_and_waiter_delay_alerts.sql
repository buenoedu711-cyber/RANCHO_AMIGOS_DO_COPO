alter table public.tab_items add column if not exists ready_at timestamptz;

create or replace function public.update_tab_item_status(p_business_id uuid, p_item_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare v_role text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para atualizar o pedido.'; end if;
  select m.role into v_role from public.business_members m
  where m.business_id=p_business_id and m.user_id=auth.uid() and m.active limit 1;
  if v_role is null or v_role not in ('owner','manager','cashier','kitchen','waiter') then
    raise exception 'Você não tem acesso para atualizar pedidos deste estabelecimento.';
  end if;
  if p_status not in ('pending','preparing','ready','delivered','cancelled') then
    raise exception 'Status do pedido inválido.';
  end if;
  update public.tab_items i
  set status=p_status,
      ready_at=case when p_status='ready' then coalesce(i.ready_at,now()) else null end
  where i.id=p_item_id and i.business_id=p_business_id
    and exists (select 1 from public.tabs t where t.id=i.tab_id and t.status='open');
  if not found then raise exception 'Item não encontrado ou comanda já encerrada.'; end if;
end;
$function$;

revoke all on function public.update_tab_item_status(uuid,uuid,text) from public, anon;
grant execute on function public.update_tab_item_status(uuid,uuid,text) to authenticated;
