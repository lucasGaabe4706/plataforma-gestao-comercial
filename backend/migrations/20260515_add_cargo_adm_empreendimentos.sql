ALTER TABLE users
  MODIFY cargo ENUM(
    'vendedor',
    'gestor',
    'admin',
    'ti',
    'operacoes',
    'backoffice',
    'adm_empreendimentos'
  ) NOT NULL;
