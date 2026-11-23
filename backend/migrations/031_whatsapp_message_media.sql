ALTER TABLE whatsapp_messages
  ADD COLUMN message_type ENUM('text','image','video','audio','document') NOT NULL DEFAULT 'text' AFTER body,
  ADD COLUMN attachment_name VARCHAR(255) NULL AFTER message_type,
  ADD COLUMN attachment_mime VARCHAR(120) NULL AFTER attachment_name,
  ADD COLUMN attachment_data MEDIUMTEXT NULL AFTER attachment_mime;
