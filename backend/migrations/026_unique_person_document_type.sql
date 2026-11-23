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

ALTER TABLE request_documents
  ADD COLUMN document_owner_key BIGINT UNSIGNED GENERATED ALWAYS AS (COALESCE(member_id,0)) STORED,
  ADD UNIQUE KEY uq_person_document_type (customer_user_id,document_type_id,document_owner_key);
