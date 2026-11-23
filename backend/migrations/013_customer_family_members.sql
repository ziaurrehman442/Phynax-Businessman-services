CREATE TABLE IF NOT EXISTS customer_family_members (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_user_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(160) NOT NULL,
  relationship_role VARCHAR(80) NOT NULL,
  date_of_birth DATE NULL,
  gender VARCHAR(40) NULL,
  nationality VARCHAR(80) NULL,
  identity_number VARCHAR(120) NULL,
  phone_e164 VARCHAR(20) NULL,
  email VARCHAR(254) NULL,
  avatar_data MEDIUMTEXT NULL,
  dashboard_access BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  KEY idx_family_customer (customer_user_id,full_name),
  CONSTRAINT fk_family_customer FOREIGN KEY (customer_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
