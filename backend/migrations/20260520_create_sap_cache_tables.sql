-- 20260520_create_sap_cache_tables.sql
-- Garante que as tabelas de cache do SAP existam (criadas manualmente antes do sistema de migrations)

CREATE TABLE IF NOT EXISTS sap_clientes_cache (
  card_code   VARCHAR(50)  NOT NULL,
  card_name   VARCHAR(255) NOT NULL,
  card_fname  VARCHAR(255) NULL,
  cpf_cnpj    VARCHAR(20)  NULL,
  phone1      VARCHAR(50)  NULL,
  phone2      VARCHAR(50)  NULL,
  email       VARCHAR(255) NULL,
  group_code  INT          NULL,
  currency    VARCHAR(10)  NULL,
  updated_at  DATETIME     NOT NULL DEFAULT NOW(),
  PRIMARY KEY (card_code),
  KEY idx_sap_clientes_cpf_cnpj (cpf_cnpj)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sap_bp_payment_methods (
  id            INT          AUTO_INCREMENT PRIMARY KEY,
  card_code     VARCHAR(50)  NOT NULL,
  pay_meth_cod  VARCHAR(50)  NOT NULL,
  pay_meth_desc VARCHAR(255) NOT NULL DEFAULT '',
  is_default    TINYINT(1)   NOT NULL DEFAULT 0,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  updated_at    DATETIME     NOT NULL DEFAULT NOW(),
  UNIQUE KEY uq_bp_pm (card_code, pay_meth_cod),
  KEY idx_bp_pm_card (card_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
