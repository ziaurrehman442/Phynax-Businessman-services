ALTER TABLE builder_projects ADD COLUMN preview_token CHAR(36) NULL, ADD UNIQUE KEY uq_builder_preview_token (preview_token);
