CREATE TABLE IF NOT EXISTS executive_geracao_caixa (
	id INT NOT NULL AUTO_INCREMENT,

	id_run     INT          NULL,
	empresa_id VARCHAR(20)  NOT NULL,
	ambiente   VARCHAR(20)  NOT NULL,

	tipo       ENUM('entrada','saida') NOT NULL,

	doc_entry  INT          NOT NULL,
	doc_num    INT          NULL,
	doc_date   DATE         NULL,

	card_code  VARCHAR(50)  NULL,
	card_name  VARCHAR(255) NULL,
	bpl_id     INT          NULL,
	filial     VARCHAR(150) NULL,

	cash_sum      DECIMAL(15,2) NOT NULL DEFAULT 0,
	transfer_sum  DECIMAL(15,2) NOT NULL DEFAULT 0,
	boe_sum       DECIMAL(15,2) NOT NULL DEFAULT 0,
	valor_total   DECIMAL(15,2) NOT NULL DEFAULT 0,

	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

	PRIMARY KEY (id),

	UNIQUE KEY uq_exec_gc_empresa_ambiente_tipo_doc (
		empresa_id,
		ambiente,
		tipo,
		doc_entry
	),

	KEY idx_exec_gc_empresa_ambiente (empresa_id, ambiente),
	KEY idx_exec_gc_tipo             (tipo),
	KEY idx_exec_gc_doc_date         (doc_date),
	KEY idx_exec_gc_filial           (filial)
);
