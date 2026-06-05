-- Alinha collation de suporte_etapas.slug com suporte_tickets.stage (ENUM)
ALTER TABLE suporte_etapas
  MODIFY COLUMN slug VARCHAR(50) NOT NULL COLLATE utf8mb4_general_ci,
  MODIFY COLUMN label VARCHAR(100) NOT NULL COLLATE utf8mb4_general_ci;

ALTER TABLE suporte_atividades_template
  MODIFY COLUMN label VARCHAR(200) NOT NULL COLLATE utf8mb4_general_ci;
