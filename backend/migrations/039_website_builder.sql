CREATE TABLE IF NOT EXISTS builder_projects (
 customer_id BIGINT UNSIGNED PRIMARY KEY,
 revision INT UNSIGNED NOT NULL,
 content JSON NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS builder_jobs (
 id CHAR(36) PRIMARY KEY,
 customer_id BIGINT UNSIGNED NOT NULL,
 organization_id BIGINT UNSIGNED NOT NULL,
 operation ENUM('generate','edit') NOT NULL,
 status ENUM('reserved','completed','released') NOT NULL,
 reserved_fils INT UNSIGNED NOT NULL,
 tokens INT UNSIGNED NOT NULL DEFAULT 0,
 charged_fils INT UNSIGNED NOT NULL DEFAULT 0,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX(customer_id,created_at),
 INDEX(status,created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS builder_images (
 id CHAR(36) PRIMARY KEY,
 customer_id BIGINT UNSIGNED NOT NULL,
 mime VARCHAR(20) NOT NULL,
 bytes MEDIUMBLOB NOT NULL,
 INDEX(customer_id)
) ENGINE=InnoDB;

