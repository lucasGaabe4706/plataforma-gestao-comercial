-- Adiciona campo de descrição APAC (inglês) nos parâmetros de produto do Supply
-- Idempotente: verifica se tabela e coluna já existem antes de alterar.
-- (Em fresh installs, create_supply_tables.sql já inclui descricao_apac, então este é no-op.)

SET @tbl = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'supply_product_configs');

SET @col = IF(@tbl > 0,
              (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'supply_product_configs'
               AND COLUMN_NAME = 'descricao_apac'),
              0);

SET @s1 = IF(@tbl > 0 AND @col = 0,
  'ALTER TABLE supply_product_configs ADD COLUMN descricao_apac VARCHAR(500) NULL AFTER descricao',
  'SELECT 1');
PREPARE p1 FROM @s1; EXECUTE p1; DEALLOCATE PREPARE p1;

SET @s2 = IF(@tbl > 0,
  'UPDATE supply_product_configs SET descricao_apac = descricao WHERE descricao IS NOT NULL AND LENGTH(descricao) > 0 AND descricao_apac IS NULL',
  'SELECT 1');
PREPARE p2 FROM @s2; EXECUTE p2; DEALLOCATE PREPARE p2;
