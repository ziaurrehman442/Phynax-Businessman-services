ALTER TABLE whatsapp_accounts
  ADD COLUMN IF NOT EXISTS is_primary_notification_sender BOOLEAN NOT NULL DEFAULT FALSE AFTER account_type;

UPDATE whatsapp_accounts SET is_primary_notification_sender=FALSE;
UPDATE whatsapp_accounts
   SET is_primary_notification_sender=TRUE
 WHERE id=(
   SELECT id FROM (
     SELECT id FROM whatsapp_accounts
      WHERE account_type='platform'
      ORDER BY (LOWER(display_name)='phynxa') DESC,id ASC
      LIMIT 1
   ) primary_platform
 );

CREATE INDEX idx_whatsapp_primary_sender
  ON whatsapp_accounts(account_type,is_primary_notification_sender,status);
