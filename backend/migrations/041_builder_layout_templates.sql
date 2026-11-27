CREATE TABLE builder_layout_templates (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  layout ENUM('studio','journal','showcase') NOT NULL,
  structure JSON NOT NULL
) ENGINE=InnoDB;

INSERT INTO builder_layout_templates(layout,structure) VALUES
('studio','[{"key":"Home","sections":3},{"key":"Services","sections":3},{"key":"Contact Us","sections":2}]'),
('journal','[{"key":"Home","sections":3},{"key":"About Us","sections":3},{"key":"Blog / News","sections":3}]'),
('showcase','[{"key":"Home","sections":3},{"key":"Gallery","sections":3},{"key":"Contact Us","sections":2}]');

INSERT INTO builder_layout_templates(layout,structure)
SELECT 'studio', CONCAT('[',GROUP_CONCAT(JSON_OBJECT('key',q.page_key,'sections',q.section_count) ORDER BY q.pos),']')
FROM (
  SELECT p.customer_id,n.pos,JSON_UNQUOTE(JSON_EXTRACT(p.content,CONCAT('$.pages[',n.pos,'].key'))) page_key,
    JSON_LENGTH(p.content,CONCAT('$.pages[',n.pos,'].sections')) section_count
  FROM builder_projects p CROSS JOIN (SELECT 0 pos UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5) n
) q WHERE q.page_key IN ('Home','About Us','Services','Gallery','Contact Us','Blog / News') AND q.section_count BETWEEN 1 AND 8
GROUP BY q.customer_id;
