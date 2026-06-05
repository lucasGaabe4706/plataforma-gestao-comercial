-- Adiciona tipos genéricos de campo ao ENUM suporte_atividades_template.tipo
ALTER TABLE suporte_atividades_template
MODIFY COLUMN tipo ENUM(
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
) NOT NULL;
