# Supabase (Postgres) to MySQL Migration Runbook

This runbook is tailored to this project's active tables and app usage:

- `visits`
- `users`
- `audit_logs`
- `role_credentials`

It is designed for low-risk migration with validation and rollback.

## 1) Pre-Migration Decisions

1. Decide MySQL target version (recommended: MySQL 8.0+).
2. Keep all source writes in UTC during migration window.
3. Freeze schema changes in Supabase until cutover completes.
4. Confirm final app backend strategy:
   - Keep Supabase Auth + Postgres API, or
   - Move API persistence/auth fully to MySQL.

## 2) Export from Supabase Postgres

Use a direct Postgres connection string from Supabase project settings.

PowerShell:

```powershell
$env:PG_URI="postgresql://<user>:<password>@<host>:5432/postgres?sslmode=require"
pg_dump $env:PG_URI --schema-only --no-owner --no-privileges > pg_schema.sql
pg_dump $env:PG_URI --data-only --inserts --column-inserts --no-owner --no-privileges > pg_data.sql
```

Notes:

- Keep the schema dump as immutable evidence of source structure.
- For very large data, use chunked exports per table instead of one big dump.

## 3) Build MySQL Schema

Use `mysql_schema_core.sql` in this folder as the base mapping for core tables.

PowerShell:

```powershell
mysql -h <mysql_host> -u <mysql_user> -p <mysql_db> < .\docs\mysql-migration\mysql_schema_core.sql
```

## 4) Data Migration Strategy

Recommended order:

1. `users`
2. `role_credentials`
3. `visits`
4. `audit_logs`

If dataset is large, use `pgloader` with pre-created tables:

```lisp
LOAD DATABASE
  FROM postgresql://<pg_user>:<pg_password>@<pg_host>:5432/postgres
  INTO mysql://<mysql_user>:<mysql_password>@<mysql_host>:3306/<mysql_db>
  WITH create no tables, include no drop, batch rows = 10000;
```

## 5) Critical Compatibility Gaps

1. Row Level Security policies do not migrate to MySQL.
2. Postgres RPC function `verify_role_login` does not migrate directly.
3. Postgres `extensions.crypt(...)` workflow should be replaced with app/service-layer password verification (bcrypt/argon2).
4. JSON behavior differs (`jsonb` vs MySQL `json`); validate JSON queries if any are added later.

## 6) Validation (No-Cutover Until Green)

Run `validation_queries.sql` for both source and target. Compare:

1. Row counts per table.
2. Primary key uniqueness.
3. Nullability-sensitive columns.
4. Status distribution in `visits`.
5. Date/time ranges in `visits` and `audit_logs`.

Proceed only if all checks match expected values.

## 7) Cutover Plan

1. Put app in maintenance/read-only mode.
2. Run final delta copy (changes since initial copy).
3. Run validation queries again.
4. Switch app/API connection to MySQL.
5. Smoke test:
   - Role login
   - Visitor check-in
   - Frontdesk approve/reject
   - Audit log write/read

## 8) Rollback Plan

1. Keep Supabase untouched until 24-48h stabilization.
2. If any P1/P2 defect appears, revert app/API to Supabase immediately.
3. Preserve MySQL logs and failed records for replay after fix.

## 9) Project-Specific Notes

1. This project currently has mixed persistence paths (frontend direct Supabase writes and edge-function writes).
2. For deterministic behavior after migration, route all writes through one backend API layer.
3. Keep `decision_reason`, `duration_minutes`, and audit actor metadata (`details`) consistent across all write paths.
