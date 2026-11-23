ALTER TABLE platform_requests
  ADD COLUMN beneficiary_member_id BIGINT UNSIGNED NULL AFTER customer_user_id,
  ADD CONSTRAINT fk_request_beneficiary FOREIGN KEY (beneficiary_member_id) REFERENCES customer_family_members(id) ON DELETE SET NULL;
