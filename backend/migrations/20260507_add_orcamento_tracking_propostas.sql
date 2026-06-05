-- Migration: 20260507_add_orcamento_tracking_propostas
-- Rastreamento de orçamentos → propostas: status convertido + FK de origem

ALTER TABLE orcamentos
  MODIFY COLUMN status ENUM('gerado', 'cancelado', 'rejeitado', 'convertido') NOT NULL DEFAULT 'gerado';

ALTER TABLE propostas
  ADD COLUMN id_orcamento_origem INT NULL DEFAULT NULL
    COMMENT 'ID do orçamento que originou esta proposta (rastreamento de funil)'
    AFTER id_cliente;

CREATE INDEX idx_propostas_orcamento_origem ON propostas (id_orcamento_origem);
