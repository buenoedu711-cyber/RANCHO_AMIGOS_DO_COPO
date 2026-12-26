alter table public.cash_sessions
  add column if not exists expected_cash numeric(12,2),
  add column if not exists cash_difference numeric(12,2);
