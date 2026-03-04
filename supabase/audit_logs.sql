create table if not exists public.audit_logs (
  id text primary key,
  action text not null,
  user_id text null,
  details jsonb null default '{}'::jsonb,
  "timestamp" timestamptz not null default now()
);

create index if not exists audit_logs_timestamp_idx
  on public.audit_logs ("timestamp" desc);

alter table public.audit_logs enable row level security;
