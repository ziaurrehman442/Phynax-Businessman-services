ALTER TABLE conversation_messages
  MODIFY message_type ENUM('text','image','video','audio','file','system') NOT NULL DEFAULT 'text',
  MODIFY body TEXT NULL,
  ADD COLUMN attachment_name VARCHAR(255) NULL AFTER body,
  ADD COLUMN attachment_mime VARCHAR(100) NULL AFTER attachment_name,
  ADD COLUMN attachment_data MEDIUMTEXT NULL AFTER attachment_mime;

ALTER TABLE assistant_messages
  ADD COLUMN attachment_name VARCHAR(255) NULL AFTER content,
  ADD COLUMN attachment_mime VARCHAR(100) NULL AFTER attachment_name,
  ADD COLUMN attachment_data MEDIUMTEXT NULL AFTER attachment_mime;

CREATE TABLE IF NOT EXISTS service_sub_services (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  service_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(160) NOT NULL,
  name_ar VARCHAR(160) NULL,
  name_fr VARCHAR(160) NULL,
  name_ur VARCHAR(160) NULL,
  description VARCHAR(500) NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  KEY idx_sub_services_service (service_id,status,sort_order),
  CONSTRAINT fk_sub_service_service FOREIGN KEY (service_id) REFERENCES platform_services(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sub_service_steps (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sub_service_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(180) NOT NULL,
  description VARCHAR(500) NULL,
  government_fee DECIMAL(14,2) NOT NULL DEFAULT 0,
  company_fee DECIMAL(14,2) NOT NULL DEFAULT 0,
  vat DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_price DECIMAL(14,2) NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL DEFAULT 'AED',
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  KEY idx_service_steps_sub (sub_service_id,status,sort_order),
  CONSTRAINT fk_service_step_sub FOREIGN KEY (sub_service_id) REFERENCES service_sub_services(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE platform_requests
  ADD COLUMN sub_service_id BIGINT UNSIGNED NULL AFTER service_id,
  ADD COLUMN current_step_id BIGINT UNSIGNED NULL AFTER sub_service_id,
  ADD COLUMN quoted_total DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER current_step_id,
  ADD COLUMN currency CHAR(3) NOT NULL DEFAULT 'AED' AFTER quoted_total,
  ADD CONSTRAINT fk_request_sub_service FOREIGN KEY (sub_service_id) REFERENCES service_sub_services(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_request_current_step FOREIGN KEY (current_step_id) REFERENCES sub_service_steps(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS request_steps (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT UNSIGNED NOT NULL,
  source_step_id BIGINT UNSIGNED NULL,
  name VARCHAR(180) NOT NULL,
  government_fee DECIMAL(14,2) NOT NULL DEFAULT 0,
  company_fee DECIMAL(14,2) NOT NULL DEFAULT 0,
  vat DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_price DECIMAL(14,2) NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL DEFAULT 'AED',
  status ENUM('pending','in_progress','completed','skipped') NOT NULL DEFAULT 'pending',
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  completed_at TIMESTAMP(6) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY idx_request_steps_request (request_id,sort_order),
  CONSTRAINT fk_request_step_request FOREIGN KEY (request_id) REFERENCES platform_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_request_step_source FOREIGN KEY (source_step_id) REFERENCES sub_service_steps(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
