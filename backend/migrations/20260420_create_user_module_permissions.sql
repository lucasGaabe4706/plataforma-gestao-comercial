-- =========================================================
-- Migration: create user_module_permissions
-- Data: 2026-04-20
-- Objetivo:
-- Criar a tabela de permissões por módulo para os usuários
-- do AR70 OS.
-- =========================================================

CREATE TABLE `user_module_permissions` (
  `id_permission` INT NOT NULL AUTO_INCREMENT,
  `id_user` INT NOT NULL,
  `module_key` VARCHAR(50) NOT NULL,
  `allowed` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_permission`),
  UNIQUE KEY `uq_user_module_permission` (`id_user`, `module_key`),
  KEY `idx_user_module_permissions_user` (`id_user`),
  CONSTRAINT `fk_user_module_permissions_user`
    FOREIGN KEY (`id_user`) REFERENCES `users` (`id_user`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;