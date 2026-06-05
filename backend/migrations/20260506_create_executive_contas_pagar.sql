CREATE TABLE IF NOT EXISTS executive_contas_pagar (
	id_titulo INT NOT NULL AUTO_INCREMENT,

	empresa_id VARCHAR(20) NOT NULL,
	ambiente VARCHAR(20) NOT NULL,

	doc_entry INT NULL,
	doc_num INT NULL,
	numero_nf VARCHAR(50) NULL,

	card_code VARCHAR(50) NULL,
	fornecedor VARCHAR(255) NULL,

	filial VARCHAR(150) NULL,

	data_emissao DATE NULL,
	data_vencimento DATE NULL,

	valor_documento DECIMAL(15,2) NOT NULL DEFAULT 0.00,
	valor_pago DECIMAL(15,2) NOT NULL DEFAULT 0.00,
	saldo_em_aberto DECIMAL(15,2) NOT NULL DEFAULT 0.00,

	dias_em_aberto INT NOT NULL DEFAULT 0,

	status_vencimento ENUM(
		'a_vencer',
		'vencido',
		'vence_hoje'
	) NOT NULL DEFAULT 'a_vencer',

	created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		ON UPDATE CURRENT_TIMESTAMP,

	PRIMARY KEY (id_titulo),

	UNIQUE KEY uq_exec_cp_empresa_ambiente_docentry (
		empresa_id,
		ambiente,
		doc_entry
	),

	KEY idx_exec_cp_empresa_ambiente (
		empresa_id,
		ambiente
	),

	KEY idx_exec_cp_vencimento (
		data_vencimento
	),

	KEY idx_exec_cp_fornecedor (
		card_code
	)
);
