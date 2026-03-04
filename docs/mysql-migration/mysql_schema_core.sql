-- Core MySQL schema for this project's active data model.
-- Target: MySQL 8.0+
-- Charset/collation chosen for stable UTF-8 behavior.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) NOT NULL,
  email VARCHAR(320) NOT NULL,
  name VARCHAR(255) NULL,
  role VARCHAR(50) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role),
  KEY idx_users_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS role_credentials (
  id CHAR(36) NOT NULL,
  role VARCHAR(50) NOT NULL,
  email VARCHAR(320) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_role_credentials_role (role),
  UNIQUE KEY uq_role_credentials_email (email),
  CONSTRAINT chk_role_credentials_role
    CHECK (role IN ('admin', 'frontdesk', 'visitor'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS visits (
  id VARCHAR(64) NOT NULL,
  visitor_name VARCHAR(255) NULL,
  phone_number VARCHAR(30) NULL,
  description TEXT NULL,
  visit_type VARCHAR(255) NULL,
  host_staff VARCHAR(255) NULL,
  status VARCHAR(50) NULL,
  check_in_time DATETIME(6) NULL,
  check_out_time DATETIME(6) NULL,
  duration_minutes INT NULL,
  decision_reason TEXT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_visits_status (status),
  KEY idx_visits_check_in_time (check_in_time),
  KEY idx_visits_check_out_time (check_out_time),
  KEY idx_visits_host_staff (host_staff),
  KEY idx_visits_visitor_name (visitor_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(128) NOT NULL,
  action VARCHAR(100) NOT NULL,
  user_id VARCHAR(64) NULL,
  details JSON NULL,
  `timestamp` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY idx_audit_logs_timestamp (`timestamp`),
  KEY idx_audit_logs_action (action),
  KEY idx_audit_logs_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Optional FK if and only if all user_id values map to users.id in your data.
-- ALTER TABLE audit_logs
--   ADD CONSTRAINT fk_audit_logs_user
--   FOREIGN KEY (user_id) REFERENCES users(id);
