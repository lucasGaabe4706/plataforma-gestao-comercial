-- =========================================================
-- Migration: alter_suporte_partners
-- Data: 2026-05-19
-- Expande tabela de parceiros para cadastro completo de pós-venda
-- =========================================================

ALTER TABLE suporte_partners
  -- Endereço completo (texto livre)
  ADD COLUMN endereco              TEXT         NULL AFTER state,

  -- Estados em que pode atuar (JSON array de UFs, ex: ["SP","RJ","MG"])
  ADD COLUMN estados_atuacao       TEXT         NULL AFTER endereco,

  -- Observação sobre limitação de região
  ADD COLUMN obs_regiao            TEXT         NULL AFTER estados_atuacao,

  -- Equipe disponível (ex: "3 técnicos, 1 engenheiro")
  ADD COLUMN equipe_disponivel     VARCHAR(300) NULL AFTER obs_regiao,

  -- 1 = possui engenheiro que assina ART, 0 = apenas técnico
  ADD COLUMN tem_engenheiro        TINYINT(1)   NULL AFTER equipe_disponivel,

  -- Certificações
  ADD COLUMN nr10                  TINYINT(1)   NOT NULL DEFAULT 0 AFTER tem_engenheiro,
  ADD COLUMN nr35                  TINYINT(1)   NOT NULL DEFAULT 0 AFTER nr10,

  -- Ferramentas disponíveis para campo (texto livre)
  ADD COLUMN ferramentas           TEXT         NULL AFTER nr35,

  -- Possui veículo elétrico para testes em campo
  ADD COLUMN veiculo_eletrico      TINYINT(1)   NOT NULL DEFAULT 0 AFTER ferramentas,

  -- Tipos de serviço (JSON array de keys)
  ADD COLUMN tipos_servico         TEXT         NULL AFTER veiculo_eletrico,

  -- Anexos
  ADD COLUMN cartao_cnpj_path      VARCHAR(500) NULL AFTER tipos_servico,
  ADD COLUMN politica_precos_path  VARCHAR(500) NULL AFTER cartao_cnpj_path,

  -- Links
  ADD COLUMN site_url              VARCHAR(500) NULL AFTER politica_precos_path,
  ADD COLUMN instagram_url         VARCHAR(500) NULL AFTER site_url,
  ADD COLUMN linkedin_url          VARCHAR(500) NULL AFTER instagram_url;
