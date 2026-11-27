ALTER TABLE whatsapp_accounts MODIFY account_type ENUM('platform','company','agent','customer_bot') NOT NULL;

CREATE TABLE customer_bots (
 owner_id BIGINT UNSIGNED PRIMARY KEY,
 widget_key CHAR(36) NOT NULL UNIQUE,
 name VARCHAR(100) NOT NULL DEFAULT 'Business assistant',
 knowledge TEXT NOT NULL,
 website VARCHAR(255) NOT NULL DEFAULT '',
 web_enabled BOOLEAN NOT NULL DEFAULT FALSE,
 wa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
 text_enabled BOOLEAN NOT NULL DEFAULT TRUE,
 voice_enabled BOOLEAN NOT NULL DEFAULT TRUE,
 FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE customer_bot_packs (
 session_id VARCHAR(255) PRIMARY KEY,
 owner_id BIGINT UNSIGNED NOT NULL,
 status ENUM('open','paid','expired') NOT NULL DEFAULT 'open',
 INDEX(owner_id,status),
 FOREIGN KEY(owner_id) REFERENCES customer_bots(owner_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE customer_bot_replies (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 owner_id BIGINT UNSIGNED NOT NULL,
 channel ENUM('website','whatsapp') NOT NULL,
 conversation VARCHAR(100) NOT NULL,
 request_key CHAR(64) NOT NULL,
 question TEXT NOT NULL,
 answer TEXT,
 audio MEDIUMTEXT,
 show_text BOOLEAN NOT NULL,
 status ENUM('reserved','ready') NOT NULL DEFAULT 'reserved',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(owner_id,channel,conversation,request_key),
 INDEX(owner_id,channel,conversation,id),
 FOREIGN KEY(owner_id) REFERENCES customer_bots(owner_id) ON DELETE CASCADE
) ENGINE=InnoDB;
