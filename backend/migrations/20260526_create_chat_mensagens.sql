CREATE TABLE IF NOT EXISTS chat_mensagens (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  id_remetente    INT NOT NULL,
  id_destinatario INT NOT NULL,
  texto           TEXT NOT NULL,
  lida            TINYINT NOT NULL DEFAULT 0,
  criado_em       DATETIME NOT NULL DEFAULT NOW(),
  FOREIGN KEY (id_remetente)    REFERENCES users(id_user),
  FOREIGN KEY (id_destinatario) REFERENCES users(id_user),
  INDEX idx_par_remetente  (id_remetente, id_destinatario),
  INDEX idx_par_destinatario (id_destinatario, id_remetente),
  INDEX idx_nao_lidas (id_destinatario, lida)
);
