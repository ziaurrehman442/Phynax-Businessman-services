CREATE TABLE IF NOT EXISTS document_types (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(500) NULL,
  requires_expiry BOOLEAN NOT NULL DEFAULT TRUE,
  accepted_mime_types VARCHAR(255) NOT NULL DEFAULT 'application/pdf,image/jpeg,image/png,image/webp',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  KEY idx_document_types_org_active (organization_id,active,name),
  CONSTRAINT fk_document_type_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_document_type_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE request_documents
  ADD COLUMN document_type_id BIGINT UNSIGNED NULL AFTER request_id,
  ADD COLUMN member_id BIGINT UNSIGNED NULL AFTER customer_user_id,
  ADD COLUMN document_number VARCHAR(160) NULL AFTER name,
  ADD COLUMN notes VARCHAR(1000) NULL AFTER document_number,
  ADD COLUMN extracted_name VARCHAR(180) NULL AFTER notes,
  ADD COLUMN ocr_text MEDIUMTEXT NULL AFTER extracted_name,
  ADD COLUMN ai_source VARCHAR(40) NULL AFTER ocr_text,
  ADD COLUMN name_mismatch_confirmed BOOLEAN NOT NULL DEFAULT FALSE AFTER ai_source,
  ADD CONSTRAINT fk_request_document_type FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_request_document_member FOREIGN KEY (member_id) REFERENCES customer_family_members(id) ON DELETE SET NULL;
