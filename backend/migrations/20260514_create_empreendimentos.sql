-- Tabela de empreendimentos (projetos SAP / redes como DIA, MADERO)
CREATE TABLE IF NOT EXISTS empreendimentos (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  sap_abs_entry   INT NULL COMMENT 'OPMG.AbsEntry',
  nome            VARCHAR(100) NOT NULL,
  card_code       VARCHAR(20)  NULL COMMENT 'OPMG.CardCode',
  card_name       VARCHAR(200) NULL COMMENT 'OPMG.CardName — razão social',
  ativo           TINYINT(1)   NOT NULL DEFAULT 1,
  criado_em       DATETIME     NOT NULL DEFAULT NOW(),
  atualizado_em   DATETIME     NOT NULL DEFAULT NOW() ON UPDATE NOW(),
  UNIQUE KEY uq_sap_abs_entry (sap_abs_entry)
);

-- Tabela de pontos (sub-projetos SAP / vagas físicas)
CREATE TABLE IF NOT EXISTS empreendimento_pontos (
  id                       INT AUTO_INCREMENT PRIMARY KEY,
  id_empreendimento        INT          NOT NULL,
  codigo_sap               VARCHAR(80)  NULL COMMENT 'Código do sub-projeto OPHA',
  nome                     VARCHAR(200) NULL COMMENT 'Nome do sub-projeto / localização',
  uf                       VARCHAR(2)   NULL,
  cidade                   VARCHAR(100) NULL,
  endereco                 VARCHAR(200) NULL,
  status_ponto             ENUM(
    'disponivel_para_venda',
    'em_operacao',
    'em_elaboracao_projeto',
    'negociacao_comercial',
    'inviabilizado',
    'aguardando_liberacao_uc',
    'aguardando_aprovacao_projeto'
  ) NOT NULL DEFAULT 'disponivel_para_venda',
  concessionaria_energia   VARCHAR(100) NULL,
  descricao_equipamento    TEXT         NULL,
  cpo_card_code            VARCHAR(20)  NULL COMMENT 'CardCode do BP (CPO/cliente SAP)',
  cpo_nome                 VARCHAR(200) NULL COMMENT 'Desnormalizado para evitar join SAP em toda listagem',
  responsavel              VARCHAR(100) NULL,
  id_vendedor              INT          NULL,
  assinatura_contrato      DATE         NULL,
  inicio_operacao          DATE         NULL,
  fim_operacao             DATE         NULL,
  valor_aluguel            DECIMAL(12,2) NULL,
  status_carregador        ENUM(
    'faturado',
    'pendente_compra',
    'pendente_pv',
    'estoque_teison'
  ) NULL,
  quantidade_carregadores  INT          NULL,
  valor_venda_carregador   DECIMAL(12,2) NULL,
  pv                       VARCHAR(50)  NULL COMMENT 'Número do Pedido de Venda SAP',
  data_faturamento         DATE         NULL,
  observacao               TEXT         NULL,
  criado_em                DATETIME     NOT NULL DEFAULT NOW(),
  atualizado_em            DATETIME     NOT NULL DEFAULT NOW() ON UPDATE NOW(),
  FOREIGN KEY (id_empreendimento) REFERENCES empreendimentos(id) ON DELETE CASCADE,
  FOREIGN KEY (id_vendedor)       REFERENCES users(id_user)
);
