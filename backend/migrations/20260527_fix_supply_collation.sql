-- Corrige collation das tabelas supply para utf8mb4_general_ci (padrão do banco)
-- supply_product_configs tem coluna GENERATED STORED (DECIMAL), então usa MODIFY COLUMN
-- nas colunas VARCHAR em vez de CONVERT TO (que pode falhar com generated columns).
ALTER TABLE supply_product_configs
  MODIFY COLUMN part_number VARCHAR(50)  CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  MODIFY COLUMN descricao   VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NULL,
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

ALTER TABLE supply_forecast_headers      CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
ALTER TABLE supply_forecast_items        CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
ALTER TABLE supply_purchase_plans        CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
ALTER TABLE supply_purchase_plan_items   CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
ALTER TABLE supply_cashflow_events       CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
ALTER TABLE supply_inventory_sources     CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
ALTER TABLE supply_inventory_allocations CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
