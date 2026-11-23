CREATE TABLE IF NOT EXISTS sub_service_request_fields (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sub_service_id BIGINT UNSIGNED NOT NULL,
  label VARCHAR(160) NOT NULL,
  field_type ENUM('text','select','checkbox','document') NOT NULL,
  placeholder VARCHAR(255) NULL,
  options_json JSON NULL,
  document_type_id BIGINT UNSIGNED NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  KEY idx_sub_service_request_fields (sub_service_id,active,sort_order),
  CONSTRAINT fk_request_field_sub_service FOREIGN KEY (sub_service_id) REFERENCES service_sub_services(id) ON DELETE CASCADE,
  CONSTRAINT fk_request_field_document_type FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS request_field_values (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT UNSIGNED NOT NULL,
  field_id BIGINT UNSIGNED NOT NULL,
  value_text TEXT NULL,
  document_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_request_field_value (request_id,field_id),
  CONSTRAINT fk_request_field_value_request FOREIGN KEY (request_id) REFERENCES platform_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_request_field_value_field FOREIGN KEY (field_id) REFERENCES sub_service_request_fields(id) ON DELETE CASCADE,
  CONSTRAINT fk_request_field_value_document FOREIGN KEY (document_id) REFERENCES request_documents(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
