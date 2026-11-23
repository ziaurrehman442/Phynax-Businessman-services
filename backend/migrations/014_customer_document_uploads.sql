ALTER TABLE request_documents
  ADD COLUMN original_name VARCHAR(255) NULL AFTER name,
  ADD COLUMN mime_type VARCHAR(100) NULL AFTER original_name,
  ADD COLUMN file_data MEDIUMTEXT NULL AFTER mime_type;
