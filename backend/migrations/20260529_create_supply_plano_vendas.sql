-- Supply: Meta de vendas anual + alocação mensal + plano de produtos por mês

CREATE TABLE IF NOT EXISTS supply_metas (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  ano          INT NOT NULL,
  meta_anual   DECIMAL(15,2) NOT NULL DEFAULT 0,
  criado_por   VARCHAR(255),
  criado_em    DATETIME DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_meta_ano (ano)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS supply_metas_mensais (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  meta_id  INT NOT NULL,
  mes      INT NOT NULL COMMENT '1=Jan ... 12=Dez',
  meta_mes DECIMAL(15,2) NOT NULL DEFAULT 0,
  UNIQUE KEY uk_meta_mes (meta_id, mes),
  FOREIGN KEY (meta_id) REFERENCES supply_metas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Plano de produtos por mês (quebra-cabeça do diretor)
CREATE TABLE IF NOT EXISTS supply_plano_itens (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  ano           INT NOT NULL,
  mes           INT NOT NULL COMMENT '1=Jan ... 12=Dez',
  part_number   VARCHAR(50) NOT NULL,
  quantidade    INT NOT NULL DEFAULT 0,
  criado_em     DATETIME DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_plano_item (ano, mes, part_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
