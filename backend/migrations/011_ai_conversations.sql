CREATE TABLE IF NOT EXISTS ai_conversations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL DEFAULT 'New chat',
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  KEY idx_ai_conversation_user_time (user_id,updated_at),
  CONSTRAINT fk_ai_conversation_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE assistant_messages
  ADD COLUMN conversation_id BIGINT UNSIGNED NULL AFTER id,
  ADD KEY idx_assistant_conversation_time (conversation_id,id),
  ADD CONSTRAINT fk_assistant_conversation FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE;

INSERT INTO ai_conversations (user_id,title,created_at,updated_at)
SELECT user_id,'Previous chat',MIN(created_at),MAX(created_at)
FROM assistant_messages WHERE conversation_id IS NULL GROUP BY user_id;

UPDATE assistant_messages am
JOIN ai_conversations ac ON ac.user_id=am.user_id AND ac.title='Previous chat'
SET am.conversation_id=ac.id WHERE am.conversation_id IS NULL;
