CREATE TABLE IF NOT EXISTS vendedor_metas (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  id_vendedor   INT NOT NULL,
  mes_ano       VARCHAR(7) NOT NULL,
  meta_receita  DECIMAL(15,2) NOT NULL,
  criado_em     DATETIME DEFAULT NOW(),
  atualizado_em DATETIME DEFAULT NOW() ON UPDATE NOW(),
  UNIQUE KEY uq_vendedor_mes (id_vendedor, mes_ano),
  FOREIGN KEY (id_vendedor) REFERENCES users(id_user)
);
