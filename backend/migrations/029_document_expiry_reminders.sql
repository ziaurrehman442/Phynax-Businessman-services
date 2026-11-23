CREATE TABLE IF NOT EXISTS document_expiry_reminders (
  document_id BIGINT UNSIGNED NOT NULL,
  days_before SMALLINT NOT NULL,
  sent_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (document_id, days_before),
  CONSTRAINT fk_expiry_reminder_document FOREIGN KEY (document_id)
    REFERENCES request_documents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
