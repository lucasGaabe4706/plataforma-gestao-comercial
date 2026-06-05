CREATE TABLE IF NOT EXISTS notificacao_campanhas (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  cargo_origem   VARCHAR(100) NULL,
  acao           VARCHAR(50)  NOT NULL,
  titulo         VARCHAR(200) NOT NULL,
  mensagem       TEXT         NOT NULL,
  link           VARCHAR(500) NULL,
  destinos_json  TEXT         NOT NULL,
  total_enviado  INT          NOT NULL DEFAULT 0,
  enviada_por    INT          NOT NULL,
  criado_em      DATETIME     NOT NULL DEFAULT NOW(),
  FOREIGN KEY (enviada_por) REFERENCES users(id_user)
);
