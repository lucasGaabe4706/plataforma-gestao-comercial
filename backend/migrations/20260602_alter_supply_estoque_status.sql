-- Adiciona porto_seco_pendente ao ENUM e atualiza unique key para incluir status_fisico,
-- permitindo duas linhas por produto/deposito (porto_seco + porto_seco_pendente no 02_EADI).

ALTER TABLE supply_estoque
  MODIFY COLUMN status_fisico ENUM('em_estoque', 'porto_seco', 'porto_seco_pendente') NOT NULL,
  DROP INDEX uk_estoque_pn_deposito,
  ADD UNIQUE KEY uk_estoque_pn_dep_status (part_number, deposito, status_fisico);
