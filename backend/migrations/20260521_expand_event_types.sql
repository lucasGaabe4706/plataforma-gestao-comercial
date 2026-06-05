-- Expande o ENUM event_type para incluir tipos usados nas rotas
ALTER TABLE suporte_ticket_events
MODIFY COLUMN event_type ENUM(
  'comentario',
  'mudanca_etapa',
  'mudanca_responsavel',
  'edicao_dados',
  'tarefa',
  'inicio_atendimento',
  'fim_atendimento',
  'atividade_concluida'
) NOT NULL;
