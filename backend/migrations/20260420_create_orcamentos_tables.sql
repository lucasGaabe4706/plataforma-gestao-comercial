
-- =========================================================
-- Migration: create orcamentos + itens_orcamento
-- Data: 2026-04-20
-- Objetivo:
-- Criar a estrutura do módulo de orçamentos frios,
-- separado do fluxo de propostas comerciais.
-- =========================================================

CREATE TABLE `orcamentos` (
  `id_orcamento` INT NOT NULL AUTO_INCREMENT,
  `numero_orcamento` VARCHAR(20) NOT NULL,
  `id_vendedor` INT NOT NULL,
  `nome_vendedor` VARCHAR(100) NOT NULL,
  `valor_total` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `pdf_path` VARCHAR(255) DEFAULT NULL,
  `status` ENUM('gerado','cancelado') NOT NULL DEFAULT 'gerado',
  `criado_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `atualizado_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_orcamento`),
  UNIQUE KEY `uq_orcamentos_numero` (`numero_orcamento`),
  KEY `idx_orcamentos_vendedor` (`id_vendedor`),
  CONSTRAINT `fk_orcamentos_vendedor`
    FOREIGN KEY (`id_vendedor`) REFERENCES `users` (`id_user`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `itens_orcamento` (
  `id_item_orcamento` INT NOT NULL AUTO_INCREMENT,
  `id_orcamento` INT NOT NULL,
  `id_produto` INT NOT NULL,
  `part_number` VARCHAR(50) DEFAULT NULL,
  `nome_produto` VARCHAR(100) DEFAULT NULL,
  `descricao` VARCHAR(255) DEFAULT NULL,
  `quantidade` INT NOT NULL DEFAULT 1,
  `preco_base` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `total_item` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id_item_orcamento`),
  KEY `idx_itens_orcamento_orcamento` (`id_orcamento`),
  KEY `idx_itens_orcamento_produto` (`id_produto`),
  CONSTRAINT `fk_itens_orcamento_orcamento`
    FOREIGN KEY (`id_orcamento`) REFERENCES `orcamentos` (`id_orcamento`) ON DELETE CASCADE,
  CONSTRAINT `fk_itens_orcamento_produto`
    FOREIGN KEY (`id_produto`) REFERENCES `produtos` (`id_produto`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;