-- Adiciona 'pv_feito', 'faturada', 'cancelada', 'rejeitada' ao ENUM de propostas.status
-- preservando todos os valores existentes: rejeitada_cliente, rejeitada_gestor,
-- faturamento_enviado, expirada
-- pv_feito: proposta aprovada que virou PV no SAP
-- rejeitada: proposta recusada pelo cliente antes de virar PV

ALTER TABLE propostas
  MODIFY COLUMN status ENUM(
    'ativa',
    'em_aprovacao',
    'em_negociacao',
    'aprovada_cliente',
    'rejeitada_cliente',
    'rejeitada_gestor',
    'para_faturar',
    'faturamento_enviado',
    'expirada',
    'pv_feito',
    'faturada',
    'cancelada',
    'rejeitada'
  ) NOT NULL DEFAULT 'ativa';

INSERT IGNORE INTO schema_migrations (filename)
VALUES ('20260528_add_pv_feito_rejeitada_status_propostas.sql');
