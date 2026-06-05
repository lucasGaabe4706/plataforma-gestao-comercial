-- 20260505_create_executive_faturamento_tables.sql
-- Módulo Executivo AR70OS
-- Estrutura para armazenar extrações de faturamento SAP LATAM/APAC

CREATE TABLE IF NOT EXISTS executive_sync_runs (
	id_run BIGINT NOT NULL AUTO_INCREMENT,
	empresa_id VARCHAR(20) NOT NULL,
	ambiente VARCHAR(10) NOT NULL DEFAULT 'HML',
	rotina VARCHAR(100) NOT NULL,
	data_inicio DATE NOT NULL,
	data_fim DATE NOT NULL,
	status ENUM('iniciado', 'sucesso', 'erro') NOT NULL DEFAULT 'iniciado',
	total_paginas INT NOT NULL DEFAULT 0,
	total_documentos INT NOT NULL DEFAULT 0,
	total_linhas INT NOT NULL DEFAULT 0,
	mensagem_erro TEXT DEFAULT NULL,
	iniciado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
	finalizado_em DATETIME DEFAULT NULL,
	PRIMARY KEY (id_run),
	KEY idx_exec_empresa_periodo (empresa_id, ambiente, data_inicio, data_fim),
	KEY idx_exec_rotina_status (rotina, status),
	KEY idx_exec_iniciado_em (iniciado_em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


CREATE TABLE IF NOT EXISTS executive_faturamento_linhas (
	id_linha BIGINT NOT NULL AUTO_INCREMENT,
	id_run BIGINT DEFAULT NULL,

	empresa_id VARCHAR(20) NOT NULL,
	ambiente VARCHAR(10) NOT NULL DEFAULT 'HML',

	tipo_doc VARCHAR(50) NOT NULL,
	doc_num VARCHAR(50) DEFAULT NULL,
	data_emissao DATE DEFAULT NULL,
	tipo_doc_base VARCHAR(100) DEFAULT NULL,
	doc_base VARCHAR(50) DEFAULT NULL,

	filial VARCHAR(150) DEFAULT NULL,
	numero_nf VARCHAR(50) DEFAULT NULL,

	card_code VARCHAR(50) DEFAULT NULL,
	cpf_cnpj VARCHAR(30) DEFAULT NULL,
	cliente VARCHAR(255) DEFAULT NULL,

	projeto VARCHAR(100) DEFAULT NULL,
	part_number VARCHAR(80) DEFAULT NULL,
	grupo_itens VARCHAR(150) DEFAULT NULL,
	descricao TEXT DEFAULT NULL,
	cfop VARCHAR(20) DEFAULT NULL,
	deposito VARCHAR(50) DEFAULT NULL,

	quantidade DECIMAL(18,6) NOT NULL DEFAULT 0,
	valor_unitario DECIMAL(18,6) NOT NULL DEFAULT 0,
	receita_bruta DECIMAL(18,2) NOT NULL DEFAULT 0,

	custo_unitario DECIMAL(18,6) NOT NULL DEFAULT 0,
	custo_total DECIMAL(18,2) NOT NULL DEFAULT 0,

	despesas_adicionais DECIMAL(18,2) NOT NULL DEFAULT 0,
	vendedor VARCHAR(150) DEFAULT NULL,
	departamento VARCHAR(100) DEFAULT NULL,
	imposto_total DECIMAL(18,2) NOT NULL DEFAULT 0,

	data_vencimento DATE DEFAULT NULL,
	valor_nfe DECIMAL(18,2) NOT NULL DEFAULT 0,
	valor_pago DECIMAL(18,2) NOT NULL DEFAULT 0,
	saldo_devido DECIMAL(18,2) NOT NULL DEFAULT 0,
	status_pagamento VARCHAR(50) DEFAULT NULL,

	margem_contribuicao DECIMAL(18,2) NOT NULL DEFAULT 0,
	margem_contribuicao_percentual DECIMAL(18,6) NOT NULL DEFAULT 0,

	municipio_cliente VARCHAR(150) DEFAULT NULL,
	estado_cliente VARCHAR(50) DEFAULT NULL,

	extraido_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

	PRIMARY KEY (id_linha),

	KEY idx_exec_fat_run (id_run),
	KEY idx_exec_fat_empresa_data (empresa_id, ambiente, data_emissao),
	KEY idx_exec_fat_tipo_doc (tipo_doc),
	KEY idx_exec_fat_doc (empresa_id, ambiente, tipo_doc, doc_num),
	KEY idx_exec_fat_cliente (card_code),
	KEY idx_exec_fat_part_number (part_number),

	CONSTRAINT fk_exec_faturamento_run
		FOREIGN KEY (id_run)
		REFERENCES executive_sync_runs (id_run)
		ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;