-- Alinha collation de supply_plano_itens e supply_metas* com o restante do banco (utf8mb4_general_ci)
ALTER TABLE supply_plano_itens
  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

ALTER TABLE supply_metas
  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

ALTER TABLE supply_metas_mensais
  CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
