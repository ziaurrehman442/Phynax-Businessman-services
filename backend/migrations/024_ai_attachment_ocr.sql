ALTER TABLE assistant_messages
  ADD COLUMN attachment_extracted_name VARCHAR(180) NULL AFTER attachment_data,
  ADD COLUMN attachment_ocr_text TEXT NULL AFTER attachment_extracted_name,
  ADD COLUMN attachment_document_number VARCHAR(160) NULL AFTER attachment_ocr_text,
  ADD COLUMN attachment_detected_expiry DATE NULL AFTER attachment_document_number;
