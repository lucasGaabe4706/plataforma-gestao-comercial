-- Adiciona flag can_comment às três tabelas de permissões de módulo.
-- Hierarquia suporte após esta migration:
--   allowed=1, can_comment=0, can_approve=0, can_edit=0  => Básico   (somente leitura)
--   allowed=1, can_comment=1, can_approve=0, can_edit=0  => Matriz   (leitura + comentários + dados do ticket)
--   allowed=1, can_comment=1, can_approve=1, can_edit=0  => Comum    (atividades + tickets próprios)
--   allowed=1, can_comment=1, can_approve=1, can_edit=1  => Staff    (gestão completa)

ALTER TABLE user_module_permissions
  ADD COLUMN can_comment TINYINT(1) NOT NULL DEFAULT 0 AFTER allowed;

ALTER TABLE setor_module_permissions
  ADD COLUMN can_comment TINYINT(1) NOT NULL DEFAULT 0 AFTER allowed;

ALTER TABLE cargo_module_permissions
  ADD COLUMN can_comment TINYINT(1) NOT NULL DEFAULT 0 AFTER allowed;

-- Usuários que já tinham Comum ou Staff no suporte ganham can_comment=1
UPDATE user_module_permissions
SET can_comment = 1
WHERE module_key = 'suporte' AND allowed = 1 AND can_approve = 1;

UPDATE user_module_permissions
SET can_comment = 1
WHERE module_key = 'suporte' AND allowed = 1 AND can_edit = 1;
