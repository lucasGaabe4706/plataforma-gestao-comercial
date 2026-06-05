-- =========================================================
-- Migration: add can_edit and can_approve to user_module_permissions
-- Data: 2026-05-20
-- Objetivo:
-- Adicionar colunas de granularidade de permissão:
--   can_edit    → pode editar registros do módulo
--   can_approve → pode aprovar ações no módulo
-- =========================================================

ALTER TABLE `user_module_permissions`
  ADD COLUMN IF NOT EXISTS `can_edit`    TINYINT(1) NOT NULL DEFAULT 0 AFTER `allowed`,
  ADD COLUMN IF NOT EXISTS `can_approve` TINYINT(1) NOT NULL DEFAULT 0 AFTER `can_edit`;
