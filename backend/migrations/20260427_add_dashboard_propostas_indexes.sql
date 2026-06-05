ALTER TABLE propostas
ADD INDEX idx_propostas_status_criada_em (status, criada_em),
ADD INDEX idx_propostas_criada_em (criada_em);