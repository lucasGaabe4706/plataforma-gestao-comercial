-- =========================================================
-- Migration: add cliente fields to orcamentos
-- Data: 2026-04-28
-- Objetivo:
-- Adicionar dados do cliente ao orçamento frio,
-- permitindo PDF completo e futura conversão em proposta.
-- =========================================================

ALTER TABLE `orcamentos`
  ADD COLUMN `nome_cliente` VARCHAR(150) DEFAULT NULL AFTER `nome_vendedor`,
  ADD COLUMN `cpf_cnpj` VARCHAR(20) DEFAULT NULL AFTER `nome_cliente`,
  ADD COLUMN `email_cliente` VARCHAR(120) DEFAULT NULL AFTER `cpf_cnpj`,
  ADD COLUMN `telefone_cliente` VARCHAR(30) DEFAULT NULL AFTER `email_cliente`,
  ADD COLUMN `cep` VARCHAR(9) DEFAULT NULL AFTER `telefone_cliente`,
  ADD COLUMN `logradouro` VARCHAR(150) DEFAULT NULL AFTER `cep`,
  ADD COLUMN `numero` VARCHAR(20) DEFAULT NULL AFTER `logradouro`,
  ADD COLUMN `complemento` VARCHAR(100) DEFAULT NULL AFTER `numero`,
  ADD COLUMN `bairro` VARCHAR(100) DEFAULT NULL AFTER `complemento`,
  ADD COLUMN `cidade` VARCHAR(100) DEFAULT NULL AFTER `bairro`,
  ADD COLUMN `uf` CHAR(2) DEFAULT NULL AFTER `cidade`,
  ADD COLUMN `observacoes` TEXT DEFAULT NULL AFTER `valor_total`;