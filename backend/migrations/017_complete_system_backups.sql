ALTER TABLE system_backups
  ADD COLUMN backup_type ENUM('database','code') NOT NULL DEFAULT 'database' AFTER status,
  ADD COLUMN filename VARCHAR(255) NULL AFTER format,
  MODIFY COLUMN format ENUM('json','zip') NOT NULL DEFAULT 'json';
