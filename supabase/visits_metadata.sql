alter table public.visits
  add column if not exists description text null,
  add column if not exists decision_reason text null;
