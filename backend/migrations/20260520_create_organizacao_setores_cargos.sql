-- Criação das tabelas de organização (setores e cargos)

CREATE TABLE IF NOT EXISTS setores (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  nome          VARCHAR(100) NOT NULL,
  descricao     VARCHAR(300) NULL,
  criado_em     DATETIME NOT NULL DEFAULT NOW(),
  atualizado_em DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW()
);

CREATE TABLE IF NOT EXISTS cargos (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  id_setor      INT NOT NULL,
  nome          VARCHAR(100) NOT NULL,
  slug          VARCHAR(50)  NOT NULL UNIQUE,
  criado_em     DATETIME NOT NULL DEFAULT NOW(),
  atualizado_em DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),
  FOREIGN KEY (id_setor) REFERENCES setores(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS cargo_module_permissions (
  id_cargo   INT NOT NULL,
  module_key VARCHAR(50) NOT NULL,
  allowed    TINYINT(1) NOT NULL DEFAULT 0,
  can_edit   TINYINT(1) NOT NULL DEFAULT 0,
  can_approve TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_cargo, module_key),
  FOREIGN KEY (id_cargo) REFERENCES cargos(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS setor_module_permissions (
  id_setor   INT NOT NULL,
  module_key VARCHAR(50) NOT NULL,
  allowed    TINYINT(1) NOT NULL DEFAULT 0,
  can_edit   TINYINT(1) NOT NULL DEFAULT 0,
  can_approve TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_setor, module_key),
  FOREIGN KEY (id_setor) REFERENCES setores(id) ON DELETE CASCADE
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS id_cargo INT NULL AFTER cargo;
ALTER TABLE users ADD FOREIGN KEY (id_cargo) REFERENCES cargos(id) ON DELETE SET NULL;

-- Setores e cargos serão configurados manualmente via interface após o deploy.
