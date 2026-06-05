-- Tabela de estoque do módulo Supply, populada por sync com SAP.
-- Depósitos mapeados:
--   02_TERCE, 04_TERCE  →  status_fisico = 'em_estoque'  (armazém local)
--   02_EADI             →  status_fisico = 'porto_seco'  (depósito EADI)
-- Só armazena part_numbers presentes em supply_product_configs.

CREATE TABLE IF NOT EXISTS supply_estoque (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  part_number     VARCHAR(50)                       NOT NULL,
  deposito        VARCHAR(20)                       NOT NULL COMMENT '02_TERCE / 04_TERCE / 02_EADI',
  status_fisico   ENUM('em_estoque', 'porto_seco')  NOT NULL,
  quantidade      INT                               NOT NULL DEFAULT 0,
  sincronizado_em DATETIME                          NULL     COMMENT 'Timestamp da última leitura SAP',
  UNIQUE KEY uk_estoque_pn_deposito (part_number, deposito),
  INDEX idx_estoque_pn (part_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
