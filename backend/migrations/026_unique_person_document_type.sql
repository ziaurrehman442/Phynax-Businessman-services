-- Preserve references to the newest document before removing legacy duplicates.
UPDATE request_field_values fv
JOIN request_documents d ON d.id=fv.document_id
JOIN (
  SELECT customer_user_id,document_type_id,COALESCE(member_id,0) member_key,MAX(id) keeper_id
  FROM request_documents
  WHERE document_type_id IS NOT NULL
  GROUP BY customer_user_id,document_type_id,COALESCE(member_id,0)
) keepers ON keepers.customer_user_id=d.customer_user_id
  AND keepers.document_type_id=d.document_type_id
  AND keepers.member_key=COALESCE(d.member_id,0)
SET fv.document_id=keepers.keeper_id
WHERE d.id<>keepers.keeper_id;

DELETE duplicate
FROM request_documents duplicate
JOIN (
  SELECT customer_user_id,document_type_id,COALESCE(member_id,0) member_key,MAX(id) keeper_id
  FROM request_documents
  WHERE document_type_id IS NOT NULL
  GROUP BY customer_user_id,document_type_id,COALESCE(member_id,0)
) keepers ON keepers.customer_user_id=duplicate.customer_user_id
  AND keepers.document_type_id=duplicate.document_type_id
  AND keepers.member_key=COALESCE(duplicate.member_id,0)
WHERE duplicate.id<>keepers.keeper_id;

-- member_id has an ON DELETE SET NULL foreign key. Keep its normalized value
-- in an ordinary column so it can be indexed across supported MariaDB versions.
ALTER TABLE request_documents
  ADD COLUMN IF NOT EXISTS document_owner_key BIGINT UNSIGNED NOT NULL DEFAULT 0;

CREATE OR REPLACE TRIGGER request_document_owner_insert
BEFORE INSERT ON request_documents FOR EACH ROW
SET NEW.document_owner_key=COALESCE(NEW.member_id,0);

CREATE OR REPLACE TRIGGER request_document_owner_update
BEFORE UPDATE ON request_documents FOR EACH ROW
SET NEW.document_owner_key=COALESCE(NEW.member_id,0);

-- Foreign-key actions bypass child-table triggers. Unlink documents explicitly
-- so deleting a family member also updates the normalized owner.
CREATE OR REPLACE TRIGGER family_member_unlink_documents
BEFORE DELETE ON customer_family_members FOR EACH ROW
UPDATE request_documents SET member_id=NULL WHERE member_id=OLD.id;

UPDATE request_documents SET document_owner_key=COALESCE(member_id,0)
WHERE document_owner_key<>COALESCE(member_id,0);

CREATE UNIQUE INDEX IF NOT EXISTS uq_person_document_type
  ON request_documents (customer_user_id,document_type_id,document_owner_key);
