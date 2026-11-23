ALTER TABLE platform_services
  ADD COLUMN organization_id BIGINT UNSIGNED NULL AFTER id,
  ADD KEY idx_platform_services_org (organization_id,status),
  ADD CONSTRAINT fk_platform_service_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE platform_services DROP INDEX uq_platform_service_name;
ALTER TABLE platform_services ADD UNIQUE KEY uq_company_service_name (organization_id,name);

-- Existing platform services remain available to companies that explicitly enabled them.
-- Newly created services are always owned by one organization.
