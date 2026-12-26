-- Individual staff identities and PIN-only authentication for Rancho Amigos do Copo.
create table if not exists public.rancho_staff (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 auth_user_id uuid not null unique references auth.users(id) on delete cascade,
 name text not null,
 role text not null check (role in ('manager','cashier','waiter','kitchen')),
 pin_salt text not null,
 pin_hash text not null,
 active boolean not null default true,
 failed_attempts integer not null default 0,
 locked_until timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint rancho_staff_name_length check (char_length(btrim(name)) between 2 and 60)
);
create unique index if not exists rancho_staff_business_name_unique on public.rancho_staff (business_id, lower(name));
create index if not exists rancho_staff_business_active_idx on public.rancho_staff (business_id, active);
alter table public.rancho_staff enable row level security;
revoke all on public.rancho_staff from public, anon, authenticated;
grant all on public.rancho_staff to service_role;

create or replace function public.rancho_staff_fail_login(p_staff_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare v_locked_until timestamptz;
begin
 update public.rancho_staff
 set failed_attempts = failed_attempts + 1,
     locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else locked_until end,
     updated_at = now()
 where id = p_staff_id
 returning locked_until into v_locked_until;
 return v_locked_until;
end;
$$;
revoke all on function public.rancho_staff_fail_login(uuid) from public, anon, authenticated;
grant execute on function public.rancho_staff_fail_login(uuid) to service_role;
