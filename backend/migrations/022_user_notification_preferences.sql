ALTER TABLE user_profiles
  ADD COLUMN notification_preferences JSON NULL AFTER locale;
