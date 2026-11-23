ALTER TABLE user_profiles
  ADD COLUMN whatsapp_e164 VARCHAR(32) NULL AFTER notification_preferences;
