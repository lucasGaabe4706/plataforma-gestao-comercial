-- =========================================================
-- Migration: create_suporte_tables
-- Data: 2026-05-18
-- =========================================================

-- ── TICKETS ──────────────────────────────────────────────
CREATE TABLE suporte_tickets (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  public_code     VARCHAR(20)  NOT NULL UNIQUE,
  source          ENUM('cliente','interno') NOT NULL DEFAULT 'cliente',
  stage           ENUM('novo','triagem','diagnostico','analise_china','orcamento','visita','pesquisa_satisfacao','fechado') NOT NULL DEFAULT 'novo',
  priority        ENUM('baixa','media','alta','critica') NOT NULL DEFAULT 'media',
  assignee_id     INT NULL,
  created_by      INT NULL,

  -- Cliente
  customer_name     VARCHAR(200) NOT NULL,
  customer_document VARCHAR(30)  NOT NULL,
  customer_email    VARCHAR(150) NULL,
  customer_phone    VARCHAR(30)  NULL,
  customer_address  TEXT        NOT NULL,

  -- Produto / compra
  purchase_date      DATE         NULL,
  invoice_number     VARCHAR(100) NULL,
  product_pn         VARCHAR(100) NOT NULL,
  product_description TEXT        NOT NULL,

  -- Instalação
  install_address TEXT NOT NULL,

  -- Problema
  problem_type        ENUM('tela_publicidade','tela_operacao','inicio_recarga','entrega_potencia','recarga_simultanea','outros') NOT NULL DEFAULT 'outros',
  problem_description TEXT NOT NULL,

  closed_at    DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT NOW(),
  updated_at   DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),

  KEY idx_suporte_tickets_stage    (stage),
  KEY idx_suporte_tickets_assignee (assignee_id),
  CONSTRAINT fk_suporte_tickets_assignee  FOREIGN KEY (assignee_id) REFERENCES users(id_user) ON DELETE SET NULL,
  CONSTRAINT fk_suporte_tickets_created_by FOREIGN KEY (created_by)  REFERENCES users(id_user) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── ATTACHMENTS ───────────────────────────────────────────
CREATE TABLE suporte_ticket_attachments (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id    INT         NOT NULL,
  storage_path VARCHAR(500) NOT NULL,
  file_name    VARCHAR(300) NOT NULL,
  mime_type    VARCHAR(100) NULL,
  size_bytes   BIGINT       NULL,
  uploaded_by  INT          NULL,
  created_at   DATETIME NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_sta_ticket     FOREIGN KEY (ticket_id)   REFERENCES suporte_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_sta_uploader   FOREIGN KEY (uploaded_by) REFERENCES users(id_user)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── EVENTS (histórico / timeline) ────────────────────────
CREATE TABLE suporte_ticket_events (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id    INT  NOT NULL,
  user_id      INT  NULL,
  event_type   ENUM('comentario','mudanca_etapa','mudanca_responsavel','tarefa','inicio_atendimento','fim_atendimento') NOT NULL,
  content      TEXT NULL,
  metadata     JSON NULL,
  scheduled_for DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT NOW(),

  KEY idx_ste_ticket (ticket_id),
  CONSTRAINT fk_ste_ticket FOREIGN KEY (ticket_id) REFERENCES suporte_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_ste_user   FOREIGN KEY (user_id)   REFERENCES users(id_user)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── TIME SESSIONS ─────────────────────────────────────────
CREATE TABLE suporte_ticket_time_sessions (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id  INT NOT NULL,
  user_id    INT NOT NULL,
  started_at DATETIME NOT NULL DEFAULT NOW(),
  ended_at   DATETIME NULL,
  notes      TEXT NULL,

  CONSTRAINT fk_stts_ticket FOREIGN KEY (ticket_id) REFERENCES suporte_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_stts_user   FOREIGN KEY (user_id)   REFERENCES users(id_user)      ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── SPARE PARTS ───────────────────────────────────────────
CREATE TABLE suporte_spare_parts (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  pn          VARCHAR(100) NOT NULL UNIQUE,
  description TEXT         NOT NULL,
  stock_qty   INT          NOT NULL DEFAULT 0,
  unit_price  DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  created_at  DATETIME NOT NULL DEFAULT NOW(),
  updated_at  DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE suporte_ticket_parts (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id     INT           NOT NULL,
  spare_part_id INT           NOT NULL,
  quantity      INT           NOT NULL CHECK (quantity > 0),
  unit_price    DECIMAL(12,2) NOT NULL,
  used_by       INT           NULL,
  created_at    DATETIME NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_stp_ticket     FOREIGN KEY (ticket_id)     REFERENCES suporte_tickets(id)     ON DELETE CASCADE,
  CONSTRAINT fk_stp_spare_part FOREIGN KEY (spare_part_id) REFERENCES suporte_spare_parts(id) ON DELETE RESTRICT,
  CONSTRAINT fk_stp_used_by    FOREIGN KEY (used_by)       REFERENCES users(id_user)           ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── PARTNERS ──────────────────────────────────────────────
CREATE TABLE suporte_partners (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(200) NOT NULL,
  contact_name VARCHAR(200) NULL,
  email        VARCHAR(150) NULL,
  phone        VARCHAR(30)  NULL,
  document     VARCHAR(30)  NULL,
  region       VARCHAR(100) NULL,
  city         VARCHAR(100) NULL,
  state        CHAR(2)      NULL,
  notes        TEXT         NULL,
  active       TINYINT(1)   NOT NULL DEFAULT 1,
  created_at   DATETIME NOT NULL DEFAULT NOW(),
  updated_at   DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE suporte_ticket_partner_costs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id   INT           NOT NULL,
  partner_id  INT           NOT NULL,
  description TEXT          NOT NULL,
  amount      DECIMAL(12,2) NOT NULL,
  status      ENUM('pendente','aprovado','rejeitado','reembolsado') NOT NULL DEFAULT 'pendente',
  approved_by INT           NULL,
  approved_at DATETIME      NULL,
  created_by  INT           NULL,
  created_at  DATETIME NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_stpc_ticket     FOREIGN KEY (ticket_id)   REFERENCES suporte_tickets(id)  ON DELETE CASCADE,
  CONSTRAINT fk_stpc_partner    FOREIGN KEY (partner_id)  REFERENCES suporte_partners(id) ON DELETE RESTRICT,
  CONSTRAINT fk_stpc_approved   FOREIGN KEY (approved_by) REFERENCES users(id_user)        ON DELETE SET NULL,
  CONSTRAINT fk_stpc_created_by FOREIGN KEY (created_by)  REFERENCES users(id_user)        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── EXPENSES ──────────────────────────────────────────────
CREATE TABLE suporte_ticket_expenses (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id    INT           NOT NULL,
  category     ENUM('frete_peca','passagem_aerea','combustivel','pedagio','hospedagem','alimentacao','locacao_veiculo','outros') NOT NULL,
  description  TEXT          NOT NULL,
  amount       DECIMAL(12,2) NOT NULL,
  expense_date DATE          NOT NULL DEFAULT (CURRENT_DATE),
  receipt_path VARCHAR(500)  NULL,
  status       ENUM('pendente','aprovado','rejeitado','reembolsado') NOT NULL DEFAULT 'pendente',
  approved_by  INT           NULL,
  approved_at  DATETIME      NULL,
  created_by   INT           NULL,
  created_at   DATETIME NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_ste2_ticket      FOREIGN KEY (ticket_id)  REFERENCES suporte_tickets(id) ON DELETE CASCADE,
  CONSTRAINT fk_ste2_approved    FOREIGN KEY (approved_by) REFERENCES users(id_user)      ON DELETE SET NULL,
  CONSTRAINT fk_ste2_created_by  FOREIGN KEY (created_by)  REFERENCES users(id_user)      ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── RESOURCES ─────────────────────────────────────────────
CREATE TABLE suporte_resources (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(200) NOT NULL,
  type        ENUM('kit_ferramentas','carro','outro') NOT NULL,
  identifier  VARCHAR(100) NULL,
  description TEXT         NULL,
  active      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT NOW(),
  updated_at  DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE suporte_resource_reservations (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  resource_id INT      NOT NULL,
  user_id     INT      NOT NULL,
  ticket_id   INT      NULL,
  starts_at   DATETIME NOT NULL,
  ends_at     DATETIME NOT NULL,
  notes       TEXT     NULL,
  created_at  DATETIME NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_srr_resource FOREIGN KEY (resource_id) REFERENCES suporte_resources(id)  ON DELETE CASCADE,
  CONSTRAINT fk_srr_user     FOREIGN KEY (user_id)     REFERENCES users(id_user)           ON DELETE CASCADE,
  CONSTRAINT fk_srr_ticket   FOREIGN KEY (ticket_id)   REFERENCES suporte_tickets(id)     ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── NPS ───────────────────────────────────────────────────
CREATE TABLE suporte_nps_responses (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id INT NOT NULL,
  score     TINYINT NOT NULL CHECK (score BETWEEN 0 AND 10),
  comment   TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_snps_ticket FOREIGN KEY (ticket_id) REFERENCES suporte_tickets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
