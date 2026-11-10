-- Foundation for later admin/agent/client isolation. No APIs are exposed in phase 1.
CREATE TABLE IF NOT EXISTS client_ownerships (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  client_user_id BIGINT UNSIGNED NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  assigned_agent_id BIGINT UNSIGNED NULL,
  assigned_by BIGINT UNSIGNED NOT NULL,
  assigned_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  released_at TIMESTAMP(6) NULL,
  active_client_id BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN released_at IS NULL THEN client_user_id ELSE NULL END) STORED,
  UNIQUE KEY uq_active_client_owner (active_client_id),
  KEY idx_ownership_org_agent (organization_id, assigned_agent_id, released_at),
  CONSTRAINT fk_owner_client FOREIGN KEY (client_user_id) REFERENCES users(id),
  CONSTRAINT fk_owner_org FOREIGN KEY (organization_id) REFERENCES organizations(id),
  CONSTRAINT fk_owner_agent FOREIGN KEY (assigned_agent_id) REFERENCES users(id),
  CONSTRAINT fk_owner_assigner FOREIGN KEY (assigned_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
