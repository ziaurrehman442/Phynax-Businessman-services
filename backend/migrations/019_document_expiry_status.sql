ALTER TABLE request_documents
  MODIFY COLUMN status ENUM('pending','approved','rejected','expiring','expired') NOT NULL DEFAULT 'pending';

UPDATE request_documents
SET status = CASE
  WHEN expires_at < CURDATE() THEN 'expired'
  WHEN expires_at <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) THEN 'expiring'
  ELSE status
END
WHERE expires_at IS NOT NULL;
