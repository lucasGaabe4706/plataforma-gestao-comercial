-- Tabela genérica de configurações/metadados do hub
CREATE TABLE IF NOT EXISTS hub_settings (
  chave        VARCHAR(100) NOT NULL PRIMARY KEY,
  valor        TEXT         NULL,
  atualizado_em DATETIME    NOT NULL DEFAULT NOW() ON UPDATE NOW()
);
