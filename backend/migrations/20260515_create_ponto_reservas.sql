CREATE TABLE IF NOT EXISTS ponto_reservas (
  id                    INT AUTO_INCREMENT PRIMARY KEY,
  id_ponto              INT NOT NULL,
  id_vendedor           INT NOT NULL,

  -- Dados do formulário de reserva
  razao_social          VARCHAR(200) NULL,
  cpf_cnpj              VARCHAR(20)  NULL,
  endereco_responsavel  VARCHAR(300) NULL,
  email_responsavel     VARCHAR(150) NULL,
  testemunha            VARCHAR(200) NULL,
  cpf_testemunha        VARCHAR(20)  NULL,
  email_testemunha      VARCHAR(150) NULL,
  carregador_comprado   VARCHAR(200) NULL,
  nome_ponto_reserva    VARCHAR(200) NULL,

  -- Controle de fila
  posicao_fila          INT NOT NULL DEFAULT 1,
  status                ENUM('ativa','expirada','convertida','cancelada') NOT NULL DEFAULT 'ativa',
  expira_em             DATETIME NULL,   -- preenchido apenas quando posicao_fila = 1

  criado_em             DATETIME NOT NULL DEFAULT NOW(),
  atualizado_em         DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),

  FOREIGN KEY (id_ponto)    REFERENCES empreendimento_pontos(id) ON DELETE CASCADE,
  FOREIGN KEY (id_vendedor) REFERENCES users(id_user)
);
