CREATE TABLE IF NOT EXISTS web_offers (
 id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
 kind ENUM('domain','hosting') NOT NULL,
 label VARCHAR(120) NOT NULL,
 configuration_id VARCHAR(100) NOT NULL,
 provider_id VARCHAR(100) NOT NULL,
 category_id VARCHAR(100) NOT NULL,
 sku VARCHAR(120) NOT NULL,
 price DECIMAL(12,2) NOT NULL,
 commission_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
 enabled BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE KEY uq_offer(configuration_id,sku)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS web_purchases (
 id CHAR(36) PRIMARY KEY,
 customer_id BIGINT UNSIGNED NOT NULL,
 organization_id BIGINT UNSIGNED NOT NULL,
 agent_id BIGINT UNSIGNED NULL,
 domain VARCHAR(253) NOT NULL,
 contact_cipher TEXT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 INDEX(customer_id,created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS web_purchase_items (
 uuid CHAR(36) PRIMARY KEY,
 purchase_id CHAR(36) NOT NULL,
 kind ENUM('domain','hosting') NOT NULL,
 domain VARCHAR(253) NOT NULL,
 label VARCHAR(120) NOT NULL,
 price DECIMAL(12,2) NOT NULL,
 commission DECIMAL(12,2) NOT NULL,
 configuration_id VARCHAR(100) NOT NULL,
 provider_id VARCHAR(100) NOT NULL,
 category_id VARCHAR(100) NOT NULL,
 sku VARCHAR(120) NOT NULL,
 status ENUM('paid','active','review','refunded') NOT NULL DEFAULT 'paid',
 next_attempt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 active_domain VARCHAR(253) GENERATED ALWAYS AS (IF(status='refunded',NULL,domain)) STORED,
 UNIQUE KEY uq_service(kind,active_domain),
 INDEX(status,next_attempt),
 FOREIGN KEY(purchase_id) REFERENCES web_purchases(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS web_agent_commissions (
 item_uuid CHAR(36) PRIMARY KEY,
 agent_id BIGINT UNSIGNED NOT NULL,
 amount DECIMAL(12,2) NOT NULL,
 earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 INDEX(agent_id),
 FOREIGN KEY(item_uuid) REFERENCES web_purchase_items(uuid)
) ENGINE=InnoDB;

