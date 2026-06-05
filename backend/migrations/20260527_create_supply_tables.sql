-- Supply Chain module tables
-- All prefixed with supply_ to avoid conflicts with existing tables

CREATE TABLE IF NOT EXISTS supply_product_configs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  part_number VARCHAR(50) NOT NULL,
  descricao VARCHAR(255),
  descricao_apac VARCHAR(500) NULL,
  preco_venda_base DECIMAL(15,2),
  custo_fob_usd DECIMAL(15,4) DEFAULT 0,
  custo_frete_usd DECIMAL(15,4) DEFAULT 0,
  custo_nacionalizacao_usd DECIMAL(15,4) DEFAULT 0,
  taxa_cambio DECIMAL(10,4) DEFAULT 5.50,
  custo_total_brl DECIMAL(15,2) GENERATED ALWAYS AS (
    ROUND((custo_fob_usd + custo_frete_usd + custo_nacionalizacao_usd) * taxa_cambio, 2)
  ) STORED,
  percentual_pagamento_entrada DECIMAL(5,2) DEFAULT 30.00,
  percentual_pagamento_saldo DECIMAL(5,2) DEFAULT 70.00,
  prazo_pagamento_entrada_dias INT DEFAULT 30,
  prazo_pagamento_saldo_dias INT DEFAULT 150,
  prazo_pagamento_nacionalizacao_dias INT DEFAULT 90,
  prazo_embarque_dias INT DEFAULT 38,
  prazo_transito_dias INT DEFAULT 45,
  lead_time_total_dias INT DEFAULT 113,
  usar_override_manual TINYINT(1) DEFAULT 0,
  ativo TINYINT(1) DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_supply_part_number (part_number)
);

CREATE TABLE IF NOT EXISTS supply_forecast_headers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(255) NOT NULL,
  ano INT NOT NULL,
  descricao TEXT,
  status ENUM('rascunho', 'ativo', 'arquivado') DEFAULT 'rascunho',
  created_by INT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS supply_forecast_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  forecast_id INT NOT NULL,
  part_number VARCHAR(50) NOT NULL,
  mes INT NOT NULL COMMENT '1=Jan ... 12=Dez',
  ano INT NOT NULL,
  quantidade_prevista INT DEFAULT 0,
  preco_venda_unitario DECIMAL(15,2),
  faturamento_previsto DECIMAL(15,2) GENERATED ALWAYS AS (
    quantidade_prevista * COALESCE(preco_venda_unitario, 0)
  ) STORED,
  observacao TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (forecast_id) REFERENCES supply_forecast_headers(id) ON DELETE CASCADE,
  UNIQUE KEY uk_forecast_item (forecast_id, part_number, mes, ano)
);

CREATE TABLE IF NOT EXISTS supply_purchase_plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  referencia VARCHAR(100) COMMENT 'Ex: TSJN260123',
  descricao VARCHAR(255),
  data_pedido DATE,
  data_prontidao_prevista DATE,
  data_etd_prevista DATE,
  data_eta_prevista DATE,
  data_armazem_prevista DATE,
  valor_fob_usd DECIMAL(15,2) DEFAULT 0,
  valor_invoice_brl DECIMAL(15,2) DEFAULT 0,
  status ENUM('planejado','firme','embarcado','em_transito','porto_seco','recebido','cancelado') DEFAULT 'planejado',
  observacao TEXT,
  created_by INT,
  approved_by INT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS supply_purchase_plan_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  purchase_plan_id INT NOT NULL,
  part_number VARCHAR(50) NOT NULL,
  quantidade INT NOT NULL DEFAULT 0,
  custo_unitario_usd DECIMAL(15,4) DEFAULT 0,
  custo_total_usd DECIMAL(15,2) DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (purchase_plan_id) REFERENCES supply_purchase_plans(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS supply_cashflow_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  purchase_plan_id INT NOT NULL,
  tipo_evento ENUM('entrada_fornecedor','saldo_fornecedor','nacionalizacao','frete','outros') NOT NULL,
  descricao VARCHAR(255),
  percentual DECIMAL(5,2),
  valor_brl DECIMAL(15,2),
  data_prevista DATE,
  status ENUM('pendente','pago','cancelado') DEFAULT 'pendente',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (purchase_plan_id) REFERENCES supply_purchase_plans(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS supply_inventory_sources (
  id INT AUTO_INCREMENT PRIMARY KEY,
  part_number VARCHAR(50) NOT NULL,
  descricao VARCHAR(255),
  source_type ENUM('estoque_atual','pv','faturado','porto_seco','transito','compra_planejada','compra_aprovada') NOT NULL,
  source_reference_id INT NULL,
  source_reference_label VARCHAR(100),
  purchase_plan_id INT NULL,
  quantidade_total INT DEFAULT 0,
  quantidade_disponivel INT DEFAULT 0,
  data_prevista_disponibilidade DATE,
  status_fisico ENUM('em_estoque','faturado','porto_seco','em_transito','planejado','recebido','cancelado') DEFAULT 'planejado',
  origem_dado ENUM('sap','ar70os','manual') DEFAULT 'manual',
  observacao TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS supply_inventory_allocations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  source_id INT NOT NULL,
  part_number VARCHAR(50) NOT NULL,
  allocation_type ENUM('proposta','pv','faturamento','forecast','oportunidade','livre') NOT NULL,
  allocation_reference_id INT NULL,
  allocation_reference_label VARCHAR(100),
  vendedor_nome VARCHAR(255),
  cliente_nome VARCHAR(255),
  quantidade_alocada INT DEFAULT 0,
  prioridade TINYINT DEFAULT 4 COMMENT '1=faturado 2=PV 3=proposta 4=forecast 5=oportunidade',
  status ENUM('ativo','cancelado') DEFAULT 'ativo',
  observacao TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (source_id) REFERENCES supply_inventory_sources(id) ON DELETE CASCADE
);
