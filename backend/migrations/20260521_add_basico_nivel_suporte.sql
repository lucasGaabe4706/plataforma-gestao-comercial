-- Promove usuários existentes do módulo suporte que tinham acesso Comum
-- (allowed=1, can_edit=0) para can_approve=1, distinguindo-os do novo nível Básico.
-- Após esta migration:
--   allowed=1, can_edit=0, can_approve=0  => Básico (view-only)
--   allowed=1, can_edit=0, can_approve=1  => Comum  (atividades + tickets próprios)
--   allowed=1, can_edit=1                 => Staff   (gestão completa)
UPDATE user_module_permissions
SET can_approve = 1
WHERE module_key = 'suporte'
  AND allowed   = 1
  AND can_edit  = 0
  AND can_approve = 0;
