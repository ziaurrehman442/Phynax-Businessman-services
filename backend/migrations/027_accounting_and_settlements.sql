ALTER TABLE users MODIFY role ENUM('super_admin','admin','agent','accountant','user') NOT NULL DEFAULT 'user';

CREATE TABLE IF NOT EXISTS organization_accounting_settings (
  organization_id BIGINT UNSIGNED PRIMARY KEY,
  commission_rate DECIMAL(7,4) NOT NULL DEFAULT 0,
  commission_basis ENUM('all_collections','service_charges') NOT NULL DEFAULT 'all_collections',
  settlement_frequency ENUM('daily','weekly','monthly','manual') NOT NULL DEFAULT 'monthly',
  settlement_day TINYINT UNSIGNED NULL,
  next_settlement_at DATE NULL,
  updated_by BIGINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_accounting_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_accounting_updater FOREIGN KEY (updated_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS organization_settlements (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL,
  period_from DATETIME(6) NOT NULL,
  period_to DATETIME(6) NOT NULL,
  cash_collected DECIMAL(14,2) NOT NULL DEFAULT 0,
  gateway_collected DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_collected DECIMAL(14,2) NOT NULL DEFAULT 0,
  commission_rate DECIMAL(7,4) NOT NULL DEFAULT 0,
  commission_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  settlement_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  status ENUM('pending','settled','company_owes','cancelled') NOT NULL DEFAULT 'pending',
  reference VARCHAR(160) NULL,
  note VARCHAR(500) NULL,
  settled_at DATETIME(6) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  KEY idx_settlement_org_time (organization_id,created_at),
  CONSTRAINT fk_settlement_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_settlement_creator FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
