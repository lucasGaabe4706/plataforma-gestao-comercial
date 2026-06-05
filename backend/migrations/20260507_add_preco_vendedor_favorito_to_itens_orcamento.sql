-- Migration: 20260507_add_preco_vendedor_favorito_to_itens_orcamento
-- Permite que o vendedor sobrescreva o preço base por item e marque produtos favoritos do cliente

ALTER TABLE itens_orcamento
  ADD COLUMN preco_vendedor DECIMAL(10,2) NULL DEFAULT NULL
    COMMENT 'Preço definido pelo vendedor. NULL = usa preco_base.'
    AFTER preco_base,
  ADD COLUMN favorito TINYINT(1) NOT NULL DEFAULT 0
    COMMENT 'Produto marcado como favorito pelo cliente neste orçamento.'
    AFTER total_item;

CREATE INDEX idx_itens_orcamento_favorito ON itens_orcamento (favorito);
