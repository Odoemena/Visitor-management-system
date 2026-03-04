-- Validation checks to run before and after migration.
-- Run equivalent checks on both source (Postgres) and target (MySQL) and compare.

-- =========================
-- A) Row counts (MySQL)
-- =========================
SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
UNION ALL
SELECT 'role_credentials', COUNT(*) FROM role_credentials
UNION ALL
SELECT 'visits', COUNT(*) FROM visits
UNION ALL
SELECT 'audit_logs', COUNT(*) FROM audit_logs;

-- =========================
-- B) Key uniqueness
-- =========================
SELECT id, COUNT(*) AS c FROM users GROUP BY id HAVING COUNT(*) > 1;
SELECT email, COUNT(*) AS c FROM users GROUP BY email HAVING COUNT(*) > 1;
SELECT id, COUNT(*) AS c FROM visits GROUP BY id HAVING COUNT(*) > 1;
SELECT id, COUNT(*) AS c FROM audit_logs GROUP BY id HAVING COUNT(*) > 1;
SELECT role, COUNT(*) AS c FROM role_credentials GROUP BY role HAVING COUNT(*) > 1;
SELECT email, COUNT(*) AS c FROM role_credentials GROUP BY email HAVING COUNT(*) > 1;

-- =========================
-- C) Null checks on required business fields
-- =========================
SELECT COUNT(*) AS users_missing_email FROM users WHERE email IS NULL OR TRIM(email) = '';
SELECT COUNT(*) AS role_credentials_missing_hash FROM role_credentials WHERE password_hash IS NULL OR TRIM(password_hash) = '';
SELECT COUNT(*) AS audit_missing_action FROM audit_logs WHERE action IS NULL OR TRIM(action) = '';

-- =========================
-- D) Visit status distribution
-- =========================
SELECT COALESCE(status, '<<NULL>>') AS status, COUNT(*) AS c
FROM visits
GROUP BY COALESCE(status, '<<NULL>>')
ORDER BY c DESC;

-- =========================
-- E) Visit lifecycle consistency
-- =========================
SELECT COUNT(*) AS checkout_before_checkin
FROM visits
WHERE check_in_time IS NOT NULL
  AND check_out_time IS NOT NULL
  AND check_out_time < check_in_time;

SELECT COUNT(*) AS completed_without_checkout
FROM visits
WHERE LOWER(COALESCE(status, '')) = 'completed'
  AND check_out_time IS NULL;

SELECT COUNT(*) AS approved_missing_decision_reason
FROM visits
WHERE LOWER(COALESCE(status, '')) = 'approved'
  AND (decision_reason IS NULL OR TRIM(decision_reason) = '');

-- =========================
-- F) Timestamp range sanity
-- =========================
SELECT
  MIN(check_in_time) AS min_check_in_time,
  MAX(check_in_time) AS max_check_in_time,
  MIN(check_out_time) AS min_check_out_time,
  MAX(check_out_time) AS max_check_out_time
FROM visits;

SELECT
  MIN(`timestamp`) AS min_audit_ts,
  MAX(`timestamp`) AS max_audit_ts
FROM audit_logs;

-- =========================
-- G) Lightweight reconciliation fingerprints
-- =========================
SELECT
  COUNT(*) AS visits_count,
  COALESCE(SUM(COALESCE(duration_minutes, 0)), 0) AS visits_duration_sum
FROM visits;

SELECT
  COUNT(*) AS audit_count,
  COALESCE(SUM(CHAR_LENGTH(action)), 0) AS audit_action_chars_sum
FROM audit_logs;
