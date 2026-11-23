CREATE TABLE IF NOT EXISTS agent_service_allocations (
  organization_id BIGINT UNSIGNED NOT NULL,
  agent_user_id BIGINT UNSIGNED NOT NULL,
  service_id BIGINT UNSIGNED NOT NULL,
  sub_service_id BIGINT UNSIGNED NOT NULL,
  assigned_by BIGINT UNSIGNED NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (agent_user_id,sub_service_id),
  KEY idx_agent_allocation_match (organization_id,sub_service_id,active,agent_user_id),
  CONSTRAINT fk_agent_allocation_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT fk_agent_allocation_agent FOREIGN KEY (agent_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_agent_allocation_service FOREIGN KEY (service_id) REFERENCES platform_services(id) ON DELETE CASCADE,
  CONSTRAINT fk_agent_allocation_sub FOREIGN KEY (sub_service_id) REFERENCES service_sub_services(id) ON DELETE CASCADE,
  CONSTRAINT fk_agent_allocation_actor FOREIGN KEY (assigned_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE meetings
  ADD COLUMN room_token CHAR(36) NULL AFTER meeting_url,
  ADD COLUMN reminder_10_sent_at TIMESTAMP(6) NULL AFTER status,
  ADD COLUMN start_notified_at TIMESTAMP(6) NULL AFTER reminder_10_sent_at,
  ADD UNIQUE KEY uq_meeting_room_token (room_token),
  ADD KEY idx_meeting_reminder (status,starts_at,reminder_10_sent_at,start_notified_at);
