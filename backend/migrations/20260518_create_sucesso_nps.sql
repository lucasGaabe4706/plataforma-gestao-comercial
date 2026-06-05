-- Módulo: Sucesso do Cliente — NPS

CREATE TABLE sucesso_nps_templates (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  nome       VARCHAR(150) NOT NULL,
  descricao  TEXT NULL,
  ativo      TINYINT NOT NULL DEFAULT 1,
  criado_por INT NULL,
  criado_em  DATETIME NOT NULL DEFAULT NOW(),
  FOREIGN KEY (criado_por) REFERENCES users(id_user) ON DELETE SET NULL
);

CREATE TABLE sucesso_nps_campos (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  template_id INT NOT NULL,
  ordem       INT NOT NULL DEFAULT 0,
  tipo        ENUM('nps','rating','texto','input','select','simnao') NOT NULL,
  label       VARCHAR(300) NOT NULL,
  obrigatorio TINYINT NOT NULL DEFAULT 1,
  config      JSON NULL,       -- rating: {"max":5} | select: {"opcoes":["A","B"]}
  placeholder VARCHAR(200) NULL,
  FOREIGN KEY (template_id) REFERENCES sucesso_nps_templates(id) ON DELETE CASCADE
);

CREATE TABLE sucesso_nps_envios (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  template_id    INT NOT NULL,
  cliente_id     INT NOT NULL,
  slug           VARCHAR(40) NOT NULL UNIQUE,
  status         ENUM('pendente','visualizado','respondido') NOT NULL DEFAULT 'pendente',
  enviado_por    INT NULL,
  criado_em      DATETIME NOT NULL DEFAULT NOW(),
  visualizado_em DATETIME NULL,
  respondido_em  DATETIME NULL,
  FOREIGN KEY (template_id) REFERENCES sucesso_nps_templates(id),
  FOREIGN KEY (cliente_id)  REFERENCES clientes(id_cliente),
  FOREIGN KEY (enviado_por) REFERENCES users(id_user) ON DELETE SET NULL
);

CREATE TABLE sucesso_nps_respostas (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  envio_id    INT NOT NULL UNIQUE,
  submetido_em DATETIME NOT NULL DEFAULT NOW(),
  FOREIGN KEY (envio_id) REFERENCES sucesso_nps_envios(id) ON DELETE CASCADE
);

CREATE TABLE sucesso_nps_respostas_campos (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  resposta_id INT NOT NULL,
  campo_id    INT NOT NULL,
  valor       TEXT NULL,
  FOREIGN KEY (resposta_id) REFERENCES sucesso_nps_respostas(id) ON DELETE CASCADE,
  FOREIGN KEY (campo_id)    REFERENCES sucesso_nps_campos(id)
);
