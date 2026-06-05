CREATE TABLE IF NOT EXISTS executive_saldo_bancario (
	id_conta INT NOT NULL AUTO_INCREMENT,

	empresa_id VARCHAR(20) NOT NULL,
	ambiente   VARCHAR(20) NOT NULL,

	acct_code VARCHAR(50)  NOT NULL,
	acct_name VARCHAR(255) NULL,

	filial VARCHAR(150) NULL,

	saldo          DECIMAL(15,2) NOT NULL DEFAULT 0.00,
	data_referencia DATE         NOT NULL,

	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

	PRIMARY KEY (id_conta),

	UNIQUE KEY uq_exec_sb_empresa_ambiente_conta (
		empresa_id,
		ambiente,
		acct_code
	),

	KEY idx_exec_sb_empresa_ambiente (empresa_id, ambiente),
	KEY idx_exec_sb_filial           (filial),
	KEY idx_exec_sb_data             (data_referencia)
);
