CREATE TABLE IF NOT EXISTS platform_bank_accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bank_name VARCHAR(160) NOT NULL,
  account_name VARCHAR(180) NOT NULL,
  account_number VARCHAR(100) NULL,
  iban VARCHAR(100) NULL,
  swift_code VARCHAR(50) NULL,
  instructions VARCHAR(500) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_bank_account_creator FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wallet_bank_transfers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_user_id BIGINT UNSIGNED NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  bank_account_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'AED',
  receipt_name VARCHAR(255) NOT NULL,
  receipt_mime VARCHAR(100) NOT NULL,
  receipt_data MEDIUMTEXT NOT NULL,
  status ENUM('pending','approved','declined') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(500) NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at TIMESTAMP(6) NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY idx_bank_transfer_status (status,created_at),
  CONSTRAINT fk_bank_transfer_customer FOREIGN KEY (customer_user_id) REFERENCES users(id),
  CONSTRAINT fk_bank_transfer_org FOREIGN KEY (organization_id) REFERENCES organizations(id),
  CONSTRAINT fk_bank_transfer_account FOREIGN KEY (bank_account_id) REFERENCES platform_bank_accounts(id),
  CONSTRAINT fk_bank_transfer_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
