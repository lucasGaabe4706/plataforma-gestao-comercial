ALTER TABLE empreendimento_pontos
  MODIFY COLUMN status_ponto ENUM(
    'disponivel_para_venda',
    'em_operacao',
    'em_elaboracao_projeto',
    'negociacao_comercial',
    'inviabilizado',
    'aguardando_liberacao_uc',
    'aguardando_aprovacao_projeto',
    'devolucao_madero'
  ) NOT NULL DEFAULT 'disponivel_para_venda';
