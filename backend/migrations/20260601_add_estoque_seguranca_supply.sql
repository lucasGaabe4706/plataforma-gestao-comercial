-- Adiciona coluna de estoque de segurança (colchão mínimo) em supply_product_configs
ALTER TABLE supply_product_configs
  ADD COLUMN estoque_seguranca INT NOT NULL DEFAULT 0
    COMMENT 'Quantidade mínima a manter em estoque (colchão de segurança)'
  AFTER preco_venda_base;
