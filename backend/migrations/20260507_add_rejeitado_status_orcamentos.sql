-- Migration: 20260507_add_rejeitado_status_orcamentos
-- Adiciona status 'rejeitado' ao enum de orcamentos (distinto de 'cancelado')

ALTER TABLE orcamentos
  MODIFY COLUMN status ENUM('gerado', 'cancelado', 'rejeitado') NOT NULL DEFAULT 'gerado';
