CREATE TABLE IF NOT EXISTS executive_estoque (
	id INT NOT NULL AUTO_INCREMENT,

	empresa_id VARCHAR(20)  NOT NULL,
	ambiente   VARCHAR(20)  NOT NULL,

	item_code  VARCHAR(50)  NOT NULL,
	item_name  VARCHAR(255) NULL,

	deposito   VARCHAR(50)  NULL,
	filial     VARCHAR(150) NULL,

	quantidade    DECIMAL(15,3) NOT NULL DEFAULT 0,
	preco_medio   DECIMAL(15,2) NOT NULL DEFAULT 0,
	valor_total   DECIMAL(15,2) NOT NULL DEFAULT 0,

	data_referencia DATE NOT NULL,

	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

	PRIMARY KEY (id),

	UNIQUE KEY uq_exec_estoque_empresa_ambiente_item_dep (
		empresa_id,
		ambiente,
		item_code,
		deposito
	),

	KEY idx_exec_estoque_empresa_ambiente (empresa_id, ambiente),
	KEY idx_exec_estoque_filial           (filial),
	KEY idx_exec_estoque_data             (data_referencia)
);
