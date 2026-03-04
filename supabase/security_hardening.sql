-- Enable RLS on critical tables
alter table if exists public.visits enable row level security;
alter table if exists public.users enable row level security;
alter table if exists public.audit_logs enable row level security;

-- Visits policies:
-- 1) Allow public read/insert for kiosk/frontdesk workflows.
-- 2) Allow updates, but block direct client-side Approve/Reject status changes.
drop policy if exists visits_public_select on public.visits;
create policy visits_public_select
  on public.visits
  for select
  using (true);

drop policy if exists visits_public_insert on public.visits;
create policy visits_public_insert
  on public.visits
  for insert
  with check (true);

drop policy if exists visits_public_update_limited on public.visits;
create policy visits_public_update_limited
  on public.visits
  for update
  using (true)
  with check (lower(coalesce(status, '')) not in ('approved', 'rejected'));

-- Block direct deletes from clients.
drop policy if exists visits_public_delete_blocked on public.visits;
create policy visits_public_delete_blocked
  on public.visits
  for delete
  using (false);

-- Users table is backend-only in this app flow.
drop policy if exists users_no_client_access on public.users;
create policy users_no_client_access
  on public.users
  for all
  using (false)
  with check (false);

-- Audit logs should be read/written via Edge Function only.
drop policy if exists audit_logs_no_client_access on public.audit_logs;
create policy audit_logs_no_client_access
  on public.audit_logs
  for all
  using (false)
  with check (false);
