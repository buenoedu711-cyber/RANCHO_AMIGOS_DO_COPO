alter table public.products
  add column if not exists min_stock numeric(12,2) not null default 5;

alter table public.products
  add constraint products_min_stock_nonnegative
  check (min_stock >= 0);

comment on column public.products.min_stock is
  'Quantidade mínima para alertas de reposição do estoque.';

create or replace function public.set_product_min_stock(
  p_business_id uuid,
  p_product_id uuid,
  p_min_stock numeric
)
returns numeric
language plpgsql
set search_path = ''
as $function$
declare
  v_min_stock numeric;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para alterar o estoque mínimo.';
  end if;

  if not exists (
    select 1
    from public.business_members m
    where m.business_id = p_business_id
      and m.user_id = auth.uid()
      and m.active = true
      and m.role in ('owner', 'manager')
  ) then
    raise exception 'Somente proprietário ou gerente pode alterar o estoque mínimo.';
  end if;

  if p_min_stock is null or p_min_stock < 0 then
    raise exception 'O estoque mínimo não pode ser negativo.';
  end if;

  update public.products
  set min_stock = p_min_stock,
      updated_at = now()
  where id = p_product_id
    and business_id = p_business_id
    and active = true
  returning min_stock into v_min_stock;

  if not found then
    raise exception 'Produto não encontrado ou inativo.';
  end if;

  return v_min_stock;
end;
$function$;

revoke execute on function public.set_product_min_stock(uuid, uuid, numeric) from public, anon;
grant execute on function public.set_product_min_stock(uuid, uuid, numeric) to authenticated;
