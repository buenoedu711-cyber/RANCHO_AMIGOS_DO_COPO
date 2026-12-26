grant update on public.purchases to authenticated;

drop policy if exists "Managers update purchases" on public.purchases;
create policy "Managers update purchases"
on public.purchases
for update
to authenticated
using (
  exists (
    select 1 from public.business_members m
    where m.business_id = purchases.business_id
      and m.user_id = (select auth.uid())
      and m.active = true
      and m.role in ('owner','manager')
  )
)
with check (
  exists (
    select 1 from public.business_members m
    where m.business_id = purchases.business_id
      and m.user_id = (select auth.uid())
      and m.active = true
      and m.role in ('owner','manager')
  )
);
