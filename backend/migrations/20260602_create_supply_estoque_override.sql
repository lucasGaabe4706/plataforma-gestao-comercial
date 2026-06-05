-- Overrides manuais de estoque para o módulo Supply.
-- O SAP fornece a base (supply_estoque); esta tabela guarda ajustes manuais.
-- qtd_armazem NULL = usar o valor do SAP; número explícito = override.
-- qtd_porto_nacional e qtd_porto_pendente são sempre manuais (SAP não separa ainda).

CREATE TABLE IF NOT EXISTS supply_estoque_override (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  part_number         VARCHAR(50)   NOT NULL,
  qtd_armazem         INT           NULL     COMMENT 'NULL = usar SAP; número = override manual',
  qtd_porto_nacional  INT           NOT NULL DEFAULT 0 COMMENT 'Já nacionalizado em 02_EADI',
  qtd_porto_pendente  INT           NOT NULL DEFAULT 0 COMMENT 'A nacionalizar (POs em 02_EADI - produtos em 02_EADI)',
  alterado_por        VARCHAR(255)  NULL,
  alterado_em         DATETIME      NULL,
  UNIQUE KEY uk_override_pn (part_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
