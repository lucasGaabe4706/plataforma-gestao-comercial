-- =========================================================
-- Migration: alter_user_module_permissions_granular
-- Data: 2026-05-19
-- Adiciona permissões granulares por módulo (editar, aprovar)
-- =========================================================

ALTER TABLE user_module_permissions
  ADD COLUMN can_edit    TINYINT(1) NOT NULL DEFAULT 0 AFTER allowed,
  ADD COLUMN can_approve TINYINT(1) NOT NULL DEFAULT 0 AFTER can_edit;
