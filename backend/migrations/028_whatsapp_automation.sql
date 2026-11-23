CREATE TABLE IF NOT EXISTS whatsapp_accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_type ENUM('platform','company','agent') NOT NULL,
  organization_id BIGINT UNSIGNED NULL,
  owner_user_id BIGINT UNSIGNED NULL,
  session_key VARCHAR(120) NOT NULL UNIQUE,
  display_name VARCHAR(160) NOT NULL,
  phone_e164 VARCHAR(24) NULL,
  status ENUM('INITIALIZING','SCAN_QR','CONNECTED','DISCONNECTED') NOT NULL DEFAULT 'DISCONNECTED',
  qr_data LONGTEXT NULL,
  auto_reply_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  knowledge_text TEXT NULL,
  last_error VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  KEY idx_whatsapp_org (organization_id,account_type),
  CONSTRAINT fk_whatsapp_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_whatsapp_owner FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_whatsapp_creator FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_id BIGINT UNSIGNED NOT NULL,
  wa_message_id VARCHAR(255) NULL,
  contact_phone VARCHAR(24) NOT NULL,
  contact_name VARCHAR(180) NULL,
  matched_user_id BIGINT UNSIGNED NULL,
  direction ENUM('incoming','outgoing') NOT NULL,
  sender_type ENUM('customer','ai','manual','system') NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_whatsapp_message (account_id,wa_message_id),
  KEY idx_whatsapp_contact (account_id,contact_phone,created_at),
  CONSTRAINT fk_whatsapp_message_account FOREIGN KEY (account_id) REFERENCES whatsapp_accounts(id) ON DELETE CASCADE,
  CONSTRAINT fk_whatsapp_matched_user FOREIGN KEY (matched_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
