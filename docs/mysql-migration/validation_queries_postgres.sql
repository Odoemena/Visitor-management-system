-- Source-side validation checks for Supabase Postgres.
-- Run these before export and compare results with MySQL checks.

-- =========================
-- A) Row counts (Postgres)
-- =========================
select 'users' as table_name, count(*) as row_count from public.users
union all
select 'role_credentials', count(*) from public.role_credentials
union all
select 'visits', count(*) from public.visits
union all
select 'audit_logs', count(*) from public.audit_logs;

-- =========================
-- B) Key uniqueness
-- =========================
select id, count(*) as c from public.users group by id having count(*) > 1;
select email, count(*) as c from public.users group by email having count(*) > 1;
select id, count(*) as c from public.visits group by id having count(*) > 1;
select id, count(*) as c from public.audit_logs group by id having count(*) > 1;
select role, count(*) as c from public.role_credentials group by role having count(*) > 1;
select email, count(*) as c from public.role_credentials group by email having count(*) > 1;

-- =========================
-- C) Null checks on required business fields
-- =========================
select count(*) as users_missing_email from public.users where email is null or btrim(email) = '';
select count(*) as role_credentials_missing_hash from public.role_credentials where password_hash is null or btrim(password_hash) = '';
select count(*) as audit_missing_action from public.audit_logs where action is null or btrim(action) = '';

-- =========================
-- D) Visit status distribution
-- =========================
select coalesce(status, '<<NULL>>') as status, count(*) as c
from public.visits
group by coalesce(status, '<<NULL>>')
order by c desc;

-- =========================
-- E) Visit lifecycle consistency
-- =========================
select count(*) as checkout_before_checkin
from public.visits
where check_in_time is not null
  and check_out_time is not null
  and check_out_time < check_in_time;

select count(*) as completed_without_checkout
from public.visits
where lower(coalesce(status, '')) = 'completed'
  and check_out_time is null;

select count(*) as approved_missing_decision_reason
from public.visits
where lower(coalesce(status, '')) = 'approved'
  and (decision_reason is null or btrim(decision_reason) = '');

-- =========================
-- F) Timestamp range sanity
-- =========================
select
  min(check_in_time) as min_check_in_time,
  max(check_in_time) as max_check_in_time,
  min(check_out_time) as min_check_out_time,
  max(check_out_time) as max_check_out_time
from public.visits;

select
  min("timestamp") as min_audit_ts,
  max("timestamp") as max_audit_ts
from public.audit_logs;

-- =========================
-- G) Lightweight reconciliation fingerprints
-- =========================
select
  count(*) as visits_count,
  coalesce(sum(coalesce(duration_minutes, 0)), 0) as visits_duration_sum
from public.visits;

select
  count(*) as audit_count,
  coalesce(sum(length(action)), 0) as audit_action_chars_sum
from public.audit_logs;
