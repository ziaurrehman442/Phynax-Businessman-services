ALTER TABLE conversation_messages MODIFY attachment_data LONGTEXT NULL;
ALTER TABLE assistant_messages MODIFY attachment_data LONGTEXT NULL;
ALTER TABLE request_documents MODIFY file_data LONGTEXT NULL;
ALTER TABLE wallet_bank_transfers MODIFY receipt_data LONGTEXT NOT NULL;
