CREATE TABLE IF NOT EXISTS executivo_pvs (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  doc_entry   INT          NOT NULL,
  doc_num     INT          NOT NULL,
  doc_date    DATE,
  doc_due_date DATE,
  card_code   VARCHAR(50),
  card_name   VARCHAR(200),
  doc_total   DECIMAL(15,4) NOT NULL DEFAULT 0,
  doc_currency VARCHAR(10)  NOT NULL DEFAULT 'BRL',
  sincronizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_doc_entry (doc_entry),
  INDEX idx_doc_due_date (doc_due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
