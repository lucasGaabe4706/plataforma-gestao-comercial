-- =========================================================
-- Migration: create_clientes_and_link_propostas
-- Data: 2026-04-22
-- Objetivo:
-- 1) Criar a tabela clientes
-- 2) Garantir unicidade por cpf/cnpj normalizado
-- 3) Adicionar id_cliente na tabela propostas
-- 4) Criar vínculo entre propostas e clientes
-- =========================================================

START TRANSACTION;

-- ---------------------------------------------------------
-- 1) Cria a tabela clientes
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS clientes (
    id_cliente INT NOT NULL AUTO_INCREMENT,
    cpf_cnpj VARCHAR(20) NOT NULL,
    cpf_cnpj_normalizado VARCHAR(14) NOT NULL,
    nome VARCHAR(150) DEFAULT NULL,
    email VARCHAR(120) DEFAULT NULL,
    telefone VARCHAR(30) DEFAULT NULL,
    cep VARCHAR(9) DEFAULT NULL,
    logradouro VARCHAR(150) DEFAULT NULL,
    numero VARCHAR(20) DEFAULT NULL,
    complemento VARCHAR(100) DEFAULT NULL,
    bairro VARCHAR(100) DEFAULT NULL,
    cidade VARCHAR(100) DEFAULT NULL,
    uf CHAR(2) DEFAULT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id_cliente),
    UNIQUE KEY uq_clientes_cpf_cnpj_normalizado (cpf_cnpj_normalizado),
    KEY idx_clientes_nome (nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ---------------------------------------------------------
-- 2) Adiciona id_cliente em propostas
-- Observação:
-- MySQL 8 não suporta IF NOT EXISTS no ADD COLUMN do jeito
-- que a gente gostaria em todos os cenários, então fazemos
-- de forma direta assumindo ambiente alinhado.
-- ---------------------------------------------------------
ALTER TABLE propostas
    ADD COLUMN id_cliente INT NULL AFTER id_vendedor;

-- ---------------------------------------------------------
-- 3) Cria índice para o novo vínculo
-- ---------------------------------------------------------
ALTER TABLE propostas
    ADD KEY idx_propostas_id_cliente (id_cliente);

-- ---------------------------------------------------------
-- 4) Cria foreign key entre propostas e clientes
-- ---------------------------------------------------------
ALTER TABLE propostas
    ADD CONSTRAINT fk_propostas_cliente
    FOREIGN KEY (id_cliente) REFERENCES clientes(id_cliente);

COMMIT;