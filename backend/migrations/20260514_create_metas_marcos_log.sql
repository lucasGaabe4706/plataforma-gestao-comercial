CREATE TABLE IF NOT EXISTS metas_marcos_log (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  tipo         ENUM('vendedor', 'teison') NOT NULL,
  ref_id       INT NULL COMMENT 'vendedor_metas.id para vendedor, NULL para teison',
  mes_ano      VARCHAR(7) NOT NULL,
  marco        TINYINT NOT NULL COMMENT '50, 75 ou 100',
  notificado_em DATETIME DEFAULT NOW(),
  UNIQUE KEY uq_marco_log (tipo, ref_id, mes_ano, marco)
);
