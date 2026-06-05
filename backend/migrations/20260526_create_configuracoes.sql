CREATE TABLE IF NOT EXISTS configuracoes (
  chave        VARCHAR(100) NOT NULL PRIMARY KEY,
  valor        TEXT         NOT NULL,
  atualizado_por INT NULL,
  atualizado_em  DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),
  FOREIGN KEY (atualizado_por) REFERENCES users(id_user) ON DELETE SET NULL
);
