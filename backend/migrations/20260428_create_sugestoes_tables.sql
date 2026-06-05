CREATE TABLE IF NOT EXISTS sugestoes (
  id_sugestao INT NOT NULL AUTO_INCREMENT,
  id_usuario INT NOT NULL,
  tipo ENUM('melhoria', 'bug', 'duvida', 'outro') NOT NULL DEFAULT 'melhoria',
  titulo VARCHAR(150) NOT NULL,
  descricao TEXT NOT NULL,
  status ENUM('nova', 'em_analise', 'em_desenvolvimento', 'resolvida', 'recusada') NOT NULL DEFAULT 'nova',
  prioridade ENUM('baixa', 'media', 'alta') NOT NULL DEFAULT 'media',
  criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id_sugestao),
  KEY idx_sugestoes_usuario (id_usuario),
  KEY idx_sugestoes_status (status),
  CONSTRAINT fk_sugestoes_usuario
    FOREIGN KEY (id_usuario) REFERENCES users(id_user)
    ON UPDATE CASCADE
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sugestao_anexos (
  id_anexo INT NOT NULL AUTO_INCREMENT,
  id_sugestao INT NOT NULL,
  caminho_arquivo VARCHAR(255) NOT NULL,
  nome_original VARCHAR(255) DEFAULT NULL,
  mime_type VARCHAR(100) DEFAULT NULL,
  tamanho_bytes INT DEFAULT NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_anexo),
  KEY idx_sugestao_anexos_sugestao (id_sugestao),
  CONSTRAINT fk_sugestao_anexos_sugestao
    FOREIGN KEY (id_sugestao) REFERENCES sugestoes(id_sugestao)
    ON DELETE CASCADE
    ON UPDATE CASCADE
);