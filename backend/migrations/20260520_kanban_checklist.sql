-- =========================================================
-- Migration: kanban_checklist
-- Data: 2026-05-20
-- Checklist automático por etapa do kanban de suporte
-- =========================================================

-- ── ALTER suporte_tickets ─────────────────────────────────
ALTER TABLE suporte_tickets
  ADD COLUMN em_garantia TINYINT(1) NOT NULL DEFAULT 0 AFTER problem_description;

-- ── ALTER suporte_spare_parts ─────────────────────────────
ALTER TABLE suporte_spare_parts
  ADD COLUMN cost_price DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER unit_price,
  ADD COLUMN sap_item_code VARCHAR(100) NULL AFTER cost_price;

-- ── ETAPAS (configuráveis — seed das 8 etapas atuais) ─────
CREATE TABLE suporte_etapas (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  slug     VARCHAR(50)  NOT NULL UNIQUE,
  label    VARCHAR(100) NOT NULL,
  ordem    INT          NOT NULL DEFAULT 0,
  cor      VARCHAR(100) NOT NULL DEFAULT '',
  ativa    TINYINT(1)   NOT NULL DEFAULT 1,
  criado_em DATETIME NOT NULL DEFAULT NOW()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO suporte_etapas (slug, label, ordem, cor) VALUES
  ('novo',                'Novo',               1, 'bg-slate-100 text-slate-700'),
  ('triagem',             'Triagem',            2, 'bg-blue-100 text-blue-700'),
  ('diagnostico',         'Diagnóstico',        3, 'bg-yellow-100 text-yellow-700'),
  ('analise_china',       'Análise China',      4, 'bg-orange-100 text-orange-700'),
  ('orcamento',           'Orçamento',          5, 'bg-violet-100 text-violet-700'),
  ('visita',              'Visita',             6, 'bg-cyan-100 text-cyan-700'),
  ('pesquisa_satisfacao', 'Pesq. Satisfação',   7, 'bg-teal-100 text-teal-700'),
  ('fechado',             'Fechado',            8, 'bg-green-100 text-green-700');

-- ── ATIVIDADES TEMPLATE ───────────────────────────────────
-- tipos: campos_obrigatorios | toggle_garantia | definir_proprietario |
--        relatorio_modal | spare_parts_cart | checkbox_duplo |
--        midia_texto | encaminhado_sim_nao | sim_nao | sim_nao_motivo |
--        data_picker | orcamento_builder | aprovacao_adm |
--        nps_link | reabertura | botao_finalizar

CREATE TABLE suporte_atividades_template (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  etapa_id   INT          NOT NULL,
  ordem      INT          NOT NULL DEFAULT 0,
  label      VARCHAR(200) NOT NULL,
  tipo       ENUM(
    'campos_obrigatorios',
    'toggle_garantia',
    'definir_proprietario',
    'relatorio_modal',
    'spare_parts_cart',
    'checkbox_duplo',
    'midia_texto',
    'encaminhado_sim_nao',
    'sim_nao',
    'sim_nao_motivo',
    'data_picker',
    'orcamento_builder',
    'aprovacao_adm',
    'nps_link',
    'reabertura',
    'botao_finalizar',
    'texto',
    'numero',
    'multipla_escolha',
    'upload',
    'confirmacao'
  ) NOT NULL,
  config     JSON         NULL,   -- configurações extras por tipo
  obrigatoria TINYINT(1)  NOT NULL DEFAULT 1,
  ativa      TINYINT(1)   NOT NULL DEFAULT 1,
  criado_em  DATETIME NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_sat_etapa FOREIGN KEY (etapa_id) REFERENCES suporte_etapas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─── SEED: atividades por etapa ──────────────────────────

-- NOVO
INSERT INTO suporte_atividades_template (etapa_id, ordem, label, tipo, config) VALUES
  ((SELECT id FROM suporte_etapas WHERE slug='novo'), 1, 'Validar informações obrigatórias', 'campos_obrigatorios',
    JSON_OBJECT('campos', JSON_ARRAY('customer_name','customer_document','customer_address','product_pn','product_description','priority','problem_type','problem_description'))),
  ((SELECT id FROM suporte_etapas WHERE slug='novo'), 2, 'Confirmar garantia do equipamento', 'toggle_garantia', NULL),
  ((SELECT id FROM suporte_etapas WHERE slug='novo'), 3, 'Definir proprietário do ticket', 'definir_proprietario',
    JSON_OBJECT('auto_interno', true));

-- TRIAGEM — v2 (sem atividades por ora)

-- DIAGNÓSTICO
INSERT INTO suporte_atividades_template (etapa_id, ordem, label, tipo) VALUES
  ((SELECT id FROM suporte_etapas WHERE slug='diagnostico'), 1, 'Validar comportamento da falha', 'relatorio_modal'),
  ((SELECT id FROM suporte_etapas WHERE slug='diagnostico'), 2, 'Confirmar causa raiz', 'relatorio_modal'),
  ((SELECT id FROM suporte_etapas WHERE slug='diagnostico'), 3, 'Identificar spare parts necessárias', 'spare_parts_cart'),
  ((SELECT id FROM suporte_etapas WHERE slug='diagnostico'), 4, 'Definir necessidade de visita ou contratação de parceiro', 'checkbox_duplo'),
  ((SELECT id FROM suporte_etapas WHERE slug='diagnostico'), 5, 'Registrar diagnóstico no ticket', 'relatorio_modal');

-- ANÁLISE DA CHINA
INSERT INTO suporte_atividades_template (etapa_id, ordem, label, tipo) VALUES
  ((SELECT id FROM suporte_etapas WHERE slug='analise_china'), 1, 'Consolidar informações técnicas', 'relatorio_modal'),
  ((SELECT id FROM suporte_etapas WHERE slug='analise_china'), 2, 'Encaminhar relatório para China', 'encaminhado_sim_nao'),
  ((SELECT id FROM suporte_etapas WHERE slug='analise_china'), 3, 'Anexar logs e evidências', 'midia_texto'),
  ((SELECT id FROM suporte_etapas WHERE slug='analise_china'), 4, 'Validar recomendação recebida e registrar no ticket', 'relatorio_modal'),
  ((SELECT id FROM suporte_etapas WHERE slug='analise_china'), 5, 'Atualizar ticket com orientação', 'relatorio_modal');

-- ORÇAMENTO
INSERT INTO suporte_atividades_template (etapa_id, ordem, label, tipo, config) VALUES
  ((SELECT id FROM suporte_etapas WHERE slug='orcamento'), 1, 'Verificar disponibilidade das spare parts', 'sim_nao',
    JSON_OBJECT('hint', 'Confirmar se as peças selecionadas estão em estoque. Se não, registrar estimativa de chegada.')),
  ((SELECT id FROM suporte_etapas WHERE slug='orcamento'), 2, 'Elaborar orçamento', 'orcamento_builder', NULL),
  ((SELECT id FROM suporte_etapas WHERE slug='orcamento'), 3, 'Encaminhar para aprovação', 'aprovacao_adm', NULL);

-- VISITA
INSERT INTO suporte_atividades_template (etapa_id, ordem, label, tipo, config) VALUES
  ((SELECT id FROM suporte_etapas WHERE slug='visita'), 1, 'Definir responsável pela visita técnica', 'definir_proprietario',
    JSON_OBJECT('label_parceiro', 'Parceiro externo', 'permite_parceiro', true)),
  ((SELECT id FROM suporte_etapas WHERE slug='visita'), 2, 'Registrar agendamento da visita técnica', 'data_picker', NULL),
  ((SELECT id FROM suporte_etapas WHERE slug='visita'), 3, 'Registrar separação de peças e ferramentas', 'sim_nao',
    JSON_OBJECT('label_sim', 'Separado', 'label_nao', 'Pendente')),
  ((SELECT id FROM suporte_etapas WHERE slug='visita'), 4, 'Executar atendimento técnico', 'sim_nao_motivo',
    JSON_OBJECT('label_motivo', 'Por que não foi executado?')),
  ((SELECT id FROM suporte_etapas WHERE slug='visita'), 5, 'Realizar testes no local', 'sim_nao_motivo',
    JSON_OBJECT('label_motivo', 'Por que os testes não foram realizados?')),
  ((SELECT id FROM suporte_etapas WHERE slug='visita'), 6, 'Validar funcionamento do carregador', 'sim_nao', NULL),
  ((SELECT id FROM suporte_etapas WHERE slug='visita'), 7, 'Registrar evidências da visita', 'midia_texto', NULL),
  ((SELECT id FROM suporte_etapas WHERE slug='visita'), 8, 'Anexar relatório de visita', 'midia_texto', NULL);

-- PESQUISA DE SATISFAÇÃO
INSERT INTO suporte_atividades_template (etapa_id, ordem, label, tipo, config) VALUES
  ((SELECT id FROM suporte_etapas WHERE slug='pesquisa_satisfacao'), 1, 'Confirmar conclusão do atendimento', 'sim_nao',
    JSON_OBJECT('restrito_adm', true)),
  ((SELECT id FROM suporte_etapas WHERE slug='pesquisa_satisfacao'), 2, 'Identificar necessidade de reabertura', 'reabertura', NULL),
  ((SELECT id FROM suporte_etapas WHERE slug='pesquisa_satisfacao'), 3, 'Registrar retorno recebido', 'relatorio_modal',
    JSON_OBJECT('restrito_adm', true)),
  ((SELECT id FROM suporte_etapas WHERE slug='pesquisa_satisfacao'), 4, 'Enviar link da pesquisa de satisfação', 'nps_link', NULL),
  ((SELECT id FROM suporte_etapas WHERE slug='pesquisa_satisfacao'), 5, 'Acompanhar resposta da pesquisa (7 dias)', 'sim_nao',
    JSON_OBJECT('restrito_adm', true));

-- FECHADO
INSERT INTO suporte_atividades_template (etapa_id, ordem, label, tipo, config) VALUES
  ((SELECT id FROM suporte_etapas WHERE slug='fechado'), 1, 'Validar relatório e evidências', 'sim_nao',
    JSON_OBJECT('restrito_adm', true)),
  ((SELECT id FROM suporte_etapas WHERE slug='fechado'), 2, 'Registrar conclusão do atendimento', 'relatorio_modal',
    JSON_OBJECT('restrito_adm', true)),
  ((SELECT id FROM suporte_etapas WHERE slug='fechado'), 3, 'Encerrar ticket no sistema', 'botao_finalizar',
    JSON_OBJECT('restrito_adm', true));

-- ── RESPOSTAS DE ATIVIDADE ────────────────────────────────
CREATE TABLE suporte_atividades_resposta (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id     INT NOT NULL,
  atividade_id  INT NOT NULL,
  concluida     TINYINT(1) NOT NULL DEFAULT 0,
  resposta      JSON NULL,        -- payload flexível por tipo
  concluido_por INT NULL,
  concluido_em  DATETIME NULL,
  criado_em     DATETIME NOT NULL DEFAULT NOW(),
  atualizado_em DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),

  UNIQUE KEY uq_sar_ticket_ativ (ticket_id, atividade_id),
  CONSTRAINT fk_sar_ticket    FOREIGN KEY (ticket_id)    REFERENCES suporte_tickets(id)              ON DELETE CASCADE,
  CONSTRAINT fk_sar_atividade FOREIGN KEY (atividade_id) REFERENCES suporte_atividades_template(id)  ON DELETE CASCADE,
  CONSTRAINT fk_sar_user      FOREIGN KEY (concluido_por) REFERENCES users(id_user)                  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── SOLICITAÇÕES DE NOVO SPARE PART ──────────────────────
CREATE TABLE suporte_spare_part_requests (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id    INT          NOT NULL,
  atividade_id INT          NOT NULL,
  descricao    TEXT         NOT NULL,
  status       ENUM('pendente','aprovado','recusado') NOT NULL DEFAULT 'pendente',
  criado_por   INT          NULL,
  criado_em    DATETIME NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_sspr_ticket    FOREIGN KEY (ticket_id)    REFERENCES suporte_tickets(id)             ON DELETE CASCADE,
  CONSTRAINT fk_sspr_atividade FOREIGN KEY (atividade_id) REFERENCES suporte_atividades_template(id) ON DELETE CASCADE,
  CONSTRAINT fk_sspr_user      FOREIGN KEY (criado_por)   REFERENCES users(id_user)                  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── ORÇAMENTOS ────────────────────────────────────────────
CREATE TABLE suporte_orcamentos (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id     INT          NOT NULL,
  status        ENUM('rascunho','aguardando_aprovacao','aprovado','recusado') NOT NULL DEFAULT 'rascunho',
  frete         DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  observacoes   TEXT          NULL,
  pdf_path      VARCHAR(500)  NULL,
  criado_por    INT           NULL,
  aprovado_por  INT           NULL,
  aprovado_em   DATETIME      NULL,
  criado_em     DATETIME NOT NULL DEFAULT NOW(),
  atualizado_em DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),

  KEY idx_so_ticket (ticket_id),
  CONSTRAINT fk_so_ticket       FOREIGN KEY (ticket_id)   REFERENCES suporte_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_so_criado_por   FOREIGN KEY (criado_por)  REFERENCES users(id_user)      ON DELETE SET NULL,
  CONSTRAINT fk_so_aprovado_por FOREIGN KEY (aprovado_por) REFERENCES users(id_user)     ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE suporte_orcamento_itens (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  orcamento_id    INT           NOT NULL,
  spare_part_id   INT           NULL,
  descricao       VARCHAR(300)  NOT NULL,
  quantidade      INT           NOT NULL DEFAULT 1,
  unit_price      DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cost_price      DECIMAL(12,2) NOT NULL DEFAULT 0.00,

  CONSTRAINT fk_soi_orcamento   FOREIGN KEY (orcamento_id)  REFERENCES suporte_orcamentos(id)  ON DELETE CASCADE,
  CONSTRAINT fk_soi_spare_part  FOREIGN KEY (spare_part_id) REFERENCES suporte_spare_parts(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
