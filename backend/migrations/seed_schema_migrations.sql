-- =========================================================
-- seed_schema_migrations.sql
-- Execute UMA ÚNICA VEZ no banco de produção para inicializar
-- o controle de migrations.
--
-- Isso marca todas as migrations já existentes como aplicadas,
-- para que o script migrate.js saiba o ponto de partida.
--
-- ANTES de rodar este seed, confirme se todas as migrations
-- abaixo realmente foram aplicadas no banco.
-- =========================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
  filename   VARCHAR(255) NOT NULL PRIMARY KEY,
  applied_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO schema_migrations (filename) VALUES
  ('2026-04-20_add_max_loyalty_discount.sql'),
  ('20260420_create_orcamentos_tables.sql'),
  ('20260420_create_user_module_permissions.sql'),
  ('20260422_create_clientes_and_link_propostas.sql'),
  ('20260427_add_dashboard_propostas_indexes.sql'),
  ('20260428_create_sugestoes_tables.sql'),
  ('20260428_add_cliente_fields_to_orcamentos.sql'),
  ('20260505_create_executive_faturamento_tables.sql'),
  ('20260506_create_executive_contas_pagar.sql'),
  ('20260506_create_executive_contas_receber.sql'),
  ('20260507_create_executive_estoque.sql'),
  ('20260507_create_executive_geracao_caixa.sql'),
  ('20260507_create_executive_saldo_bancario.sql'),
  ('20260507_add_orcamento_tracking_propostas.sql'),
  ('20260507_add_preco_vendedor_favorito_to_itens_orcamento.sql'),
  ('20260507_add_rejeitado_status_orcamentos.sql'),
  ('20260512_add_moeda_to_saldo_bancario.sql'),
  ('20260513_create_vendedor_metas.sql'),
  ('20260514_add_sap_slp_to_users.sql'),
  ('20260514_create_metas_marcos_log.sql'),
  ('20260514_create_empreendimentos.sql'),
  ('20260515_add_cargo_adm_empreendimentos.sql'),
  ('20260515_create_ponto_reservas.sql'),
  ('20260515_add_devolucao_madero_status.sql'),
  ('20260515_cleanup_duplicatas_pontos.sql'),
  ('20260518_add_cargo_suporte.sql'),
  ('20260518_add_tempo_segundos_respostas.sql'),
  ('20260518_create_sucesso_nps.sql'),
  ('20260518_create_suporte_tables.sql'),
  ('20260519_alter_suporte_partners.sql'),
  ('20260519_alter_user_module_permissions_granular.sql');
