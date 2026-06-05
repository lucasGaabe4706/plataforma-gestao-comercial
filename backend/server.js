// backend/server.js
import express from "express";
import { createServer } from "http";
import { spawn } from "child_process";
import { Server as SocketIOServer } from "socket.io";
import jwt from "jsonwebtoken";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import cron from "node-cron";
import dotenv from "dotenv";
import { setIO } from "./socket.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
	path: path.resolve(__dirname, ".env"),
	override: true,
});

/* ==========================================================
   ROTAS
========================================================== */
import authRoutes from "./routes/auth.js";
import usuariosRoutes from "./routes/usuarios.js";
import propostasRoutes from "./routes/propostas.js";
import produtosRoutes from "./routes/produtos.js";
import estoqueRoutes from "./routes/estoque.js";
import importacoesRoutes from "./routes/importacoes.js";
import pdfRoutes from "./routes/pdf.js";
import faturamentoVendedoresRouter from "./routes/faturamentovendedores.js";
import faturamentoBackofficeRouter from "./routes/faturamentoBackoffice.js";
import dashboardRoutes from "./routes/dashboards/index.js";
import sapStockRoutes from "./routes/sapStock.js";
import sapImportacoesRoutes from "./routes/sapImportacoes.js";
import sapClientesRouter from "./routes/sapClientes.js";
import sapSalesPersonsRouter from "./routes/sapSalesPersons.js";
import fidelidadeRoutes from "./routes/fidelidade.js";
import pricingAdminRoutes from "./routes/pricingAdmin.js";
import pricingSimulatorRoutes from "./routes/pricingSimulator.js";
import pricingRangesRoutes from "./routes/pricingRanges.js";
import walletSyncRoutes from "./routes/sync/wallet.js";
import notificacoesRoutes from "./routes/notificacoes.js";
import orcamentosRoutes from "./routes/orcamentos.js";
import autorizacoesRoutes from "./routes/autorizacoes.js";
import clientesRoutes from "./routes/clientes.js";
import dashboardGerencialRoutes from "./routes/dashboardGerencial.js";
import sugestoesRoutes from "./routes/sugestoes.js";
import executivoRoutes from "./routes/executivo.js";
import logisticaRoutes from "./routes/logistica.js";
import metasRoutes from "./routes/metas.js";
import empreendimentosRoutes from "./routes/empreendimentos.js";
import suporteRoutes from "./routes/suporte.js";
import sucessoRoutes from "./routes/sucesso.js";
import organizacaoRoutes from "./routes/organizacao.js";
import chatRoutes from "./routes/chat.js";
import supplyRoutes from "./routes/supply.js";
import governancaEstoqueRoutes from "./routes/governancaEstoque.js";
import { rodarAlertasMeta } from "./jobs/alertasMeta.js";
import { sincronizarCustosSparePartsSap } from "./services/supSapSync.js";
import { registerSyncRunner, enqueueExecutiveSync } from "./services/executiveSyncQueue.js";
import { runAllExecutiveSyncs } from "./services/executivoSyncOrchestrator.js";
/* ==========================================================
   INFRA
========================================================== */
import db from "./db.js";

const app = express();
app.set("trust proxy", 1); // lê IP real do header X-Forwarded-For (Nginx)


const PORT = Number(process.env.PORT || 3001);
const HUB_BASE_URL = process.env.HUB_BASE_URL || `http://localhost:${PORT}`;

const BASE_ORIGINS = ["http://localhost:5173", "http://localhost:4173", "http://localhost:3000"];
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? [...new Set([...BASE_ORIGINS, ...process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())])]
  : BASE_ORIGINS;

/* ==========================================================
   CORS
========================================================== */
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS bloqueado para origin: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-user-id"],
  }),
);

/* ==========================================================
   BODY PARSERS
========================================================== */
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

/* ==========================================================
   ARQUIVOS ESTÁTICOS
========================================================== */
app.use("/api/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

/* ==========================================================
   ROTAS DA API
========================================================== */

/* Auth / usuários */
app.use("/api/auth", authRoutes);
app.use("/api/usuarios", usuariosRoutes);

/* Core do Hub */
app.use("/api/propostas", propostasRoutes);
app.use("/api/produtos", produtosRoutes);
app.use("/api/estoque", estoqueRoutes);
app.use("/api/importacoes", importacoesRoutes);
app.use("/api/pdf", pdfRoutes);

/* Faturamento */
app.use("/api/faturamento", faturamentoVendedoresRouter);
app.use("/api/faturamento", faturamentoBackofficeRouter);

/* SAP */
app.use("/api/sap", sapStockRoutes);
app.use("/api/sap", sapClientesRouter);
app.use("/api/sap", sapSalesPersonsRouter);
app.use("/api/sap-importacoes", sapImportacoesRoutes);

/* Admin */
app.use("/api/admin/fidelidade", fidelidadeRoutes);
app.use("/api/admin/pricing", pricingAdminRoutes);

/* Pricing Engine */
app.use("/api/pricing", pricingSimulatorRoutes);
app.use("/api/pricing", pricingRangesRoutes);

/* Dashboards */
app.use("/api/dashboard", dashboardRoutes);

/* Sync */
app.use("/api/sync", walletSyncRoutes);

/*Notificações */
app.use("/api/notificacoes", notificacoesRoutes);

/* Orçamentos */
app.use("/api/orcamentos", orcamentosRoutes);

/* Autorização de módulos */
app.use("/api/autorizacoes", autorizacoesRoutes);

/* Clientes */
app.use("/api/clientes", clientesRoutes);

/* Dashboard Gerencial */
app.use("/api/dashboard-gerencial", dashboardGerencialRoutes);
app.use("/api/executivo", executivoRoutes);
/* Sugestões */
app.use("/api/sugestoes", sugestoesRoutes);
/* Logística */
app.use("/api/logistica", logisticaRoutes);
/* Metas de Vendedores */
app.use("/api/metas", metasRoutes);
app.use("/api/empreendimentos", empreendimentosRoutes);
app.use("/api/suporte", suporteRoutes);
app.use("/api/sucesso", sucessoRoutes);
app.use("/api/organizacao", organizacaoRoutes);
app.use("/api/chat", chatRoutes);
/* Supply Chain */
app.use("/api/supply", supplyRoutes);
app.use("/api/governanca-estoque", governancaEstoqueRoutes);
/* ==========================================================
   WEBHOOK DE DEPLOY (chamado pelo GitHub Actions)
========================================================== */
app.post("/api/deploy", (req, res) => {
  const token = req.headers["x-deploy-token"];
  if (!token || token !== process.env.DEPLOY_TOKEN) {
    return res.status(401).json({ ok: false, error: "Unauthorized" });
  }
  res.json({ ok: true, message: "Deploy iniciado" });
  const proc = spawn("bash", ["/var/www/hub-de-vendas/deploy.sh"], {
    detached: true,
    stdio: "ignore",
  });
  proc.unref();
});

/* ==========================================================
   ROTA HEALTHCHECK / DEFAULT
========================================================== */
app.get("/", (req, res) => {
  res.send("✅ Servidor rodando corretamente!");
});

/* ==========================================================
   404
========================================================== */
app.use((req, res) => {
  res.status(404).json({ error: "Rota não encontrada" });
});

/* ==========================================================
   SCHEDULER — CONFIG
========================================================== */

// 🔥 MODO TESTE TURBO (sincroniza o tempo todo)
const CRON_FAST_MODE =
  (process.env.CRON_FAST_MODE ?? "false").toString().trim() === "true";

const CRON_FAST_SAP_INTERVAL_SEC = Number(
  process.env.CRON_FAST_SAP_INTERVAL_SEC || 10,
);

const CRON_FAST_EXPIRE_INTERVAL_SEC = Number(
  process.env.CRON_FAST_EXPIRE_INTERVAL_SEC || 30,
);

const CRON_FAST_RUN_IMPORTACOES =
  (process.env.CRON_FAST_RUN_IMPORTACOES ?? "false").toString().trim() ===
  "true";

const CRON_FAST_IMPORT_INTERVAL_SEC = Number(
  process.env.CRON_FAST_IMPORT_INTERVAL_SEC || 300,
);

const CRON_FAST_RUN_FIDELIDADE =
  (process.env.CRON_FAST_RUN_FIDELIDADE ?? "false").toString().trim() ===
  "true";

const CRON_FAST_FIDELIDADE_INTERVAL_SEC = Number(
  process.env.CRON_FAST_FIDELIDADE_INTERVAL_SEC || 600,
);

/* ==========================================================
   SCHEDULER — HORÁRIOS OFICIAIS
========================================================== */
const CRON_TIMEZONE = "America/Sao_Paulo";

/**
 * HORÁRIOS DOS JOBS
 *
 * 1) SAP Sync principal (estoque / reservado principal)
 *    - Todo início de hora
 *    - Ex.: 09:00, 10:00, 11:00...
 */
const CRON_SAP_SYNC_PRINCIPAL = "0 * * * *";

/**
 * 2) SAP Sync committed complementar
 *    - Todo início de hora + 5 minutos
 *    - Ex.: 09:05, 10:05, 11:05...
 */
const CRON_SAP_COMMITTED_EXTRA = "5 * * * *";

/**
 * 3) Importações SAP (Purchase Orders)
 *    - 1x por dia às 10:30
 */
const CRON_IMPORTACOES_DAILY = "30 10 * * *";

/**
 * 4) Fidelidade SAP
 *    - 1x por dia às 13:00
 */
const CRON_FIDELIDADE_DAILY = "0 13 * * *";

/**
 * 5) Expiração de negociações
 *    - Todo hora no minuto 12
 *    - Ex.: 09:12, 10:12, 11:12...
 */
const CRON_EXPIRE_NEGOCIACOES = "12 * * * *";

/**
 * 6) Wallet Sync
 *    - Todo dia às 07:00
 */
const CRON_WALLET_SYNC = "0 7 * * *";

/**
 * 7) Executive Dashboard Full Sync (LATAM + APAC)
 *    - Todo dia às 06:00 — PRIORIDADE MÁXIMA
 *    - Roda antes de tudo para garantir dados atualizados no início do dia
 */
const CRON_EXECUTIVE_SYNC = "0 6 * * *";

/**
 * 8) Alertas de Meta de Vendedores
 *    - Todo dia às 08:00
 */
const CRON_ALERTAS_META = "0 8 * * *";

/* ==========================================================
   SCHEDULER — FLAGS
========================================================== */
let isSyncRunning = false;
let isNegotiationExpireRunning = false;
let isFidelidadeSyncRunning = false;

/* ==========================================================
   SCHEDULER — HELPERS
========================================================== */
async function callSync(routePath, body = null) {
  const url = `${HUB_BASE_URL}${routePath}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text().catch(() => "");

  if (!res.ok) {
    throw new Error(`Sync falhou ${res.status} em ${routePath} :: ${text}`);
  }

  return text ? JSON.parse(text) : null;
}

/**
 * ✅ Ordem correta:
 * 1) instock-from-hub (auditoria)
 * 2) committed-to-hub (atualiza reservado primeiro)
 * 3) instock-to-hub (recalcula disponível usando reservado atualizado)
 *
 * Horário oficial:
 * - Todo início de hora (00 minutos)
 */
async function runSapSyncJobs() {
  if (isSyncRunning) {
    console.log("⏭️ Sync SAP principal já em execução. Pulando este ciclo.");
    return;
  }

  isSyncRunning = true;

  try {
    const whStockRaw =
      process.env.SAP_WAREHOUSE_STOCK ||
      process.env.SAP_DEFAULT_WAREHOUSE ||
      "01";

    const whReservedRaw =
      process.env.SAP_WAREHOUSE_RESERVED ||
      process.env.SAP_DEFAULT_WAREHOUSE ||
      "01";

    const whStock = String(whStockRaw).trim().toUpperCase();
    const whReserved = String(whReservedRaw).trim().toUpperCase();

    console.log(
      `🔁 SAP Sync principal [horário oficial: de hora em hora, no minuto 00] | STOCK=${whStock} | RESERVED=${whReserved}`,
    );

    const a = await callSync(
      `/api/sap/sync/instock-from-hub?warehouse=${encodeURIComponent(
        whStock,
      )}&includeZero=true`,
    );
    console.log("✅ instock-from-hub:", a?.meta || a);

    const c = await callSync(
      `/api/sap/sync/committed-to-hub?warehouse=${encodeURIComponent(
        whReserved,
      )}`,
    );
    console.log("✅ committed-to-hub:", c?.meta || c);

    const b = await callSync(
      `/api/sap/sync/instock-to-hub?warehouse=${encodeURIComponent(whStock)}`,
    );
    console.log("✅ instock-to-hub:", b?.meta || b);
  } catch (err) {
    console.error("❌ Erro no scheduler SAP sync principal:", err.message);
  } finally {
    isSyncRunning = false;
  }
}

/**
 * Sync complementar apenas do committed.
 *
 * Horário oficial:
 * - Todo início de hora + 5 minutos
 */
async function runSapCommittedExtraJob() {
  if (isSyncRunning) {
    console.log("⏭️ Sync SAP já em execução. Pulando committed complementar.");
    return;
  }

  isSyncRunning = true;

  try {
    const wh = "04_VENDA";

    console.log(
      "🔁 SAP Sync committed complementar [horário oficial: de hora em hora, no minuto 05] | warehouse=04_VENDA",
    );

    const b = await callSync(
      `/api/sap/sync/committed-to-hub?warehouse=${encodeURIComponent(wh)}`,
    );

    console.log("✅ committed-to-hub complementar:", b?.meta || b);
  } catch (err) {
    console.error("❌ Erro no cron committed complementar:", err.message);
  } finally {
    isSyncRunning = false;
  }
}

/**
 * Sync diário de importações SAP.
 *
 * Horário oficial:
 * - Todo dia às 10:30
 */
async function runSapImportacoesDailySync() {
  if (isSyncRunning) {
    console.log("⏭️ Sync SAP já em execução. Pulando importações.");
    return;
  }

  isSyncRunning = true;

  try {
    const prefix = (process.env.SAP_IMPORT_PO_PREFIX || "TS").toString().trim();
    const onlyOpen =
      (process.env.SAP_IMPORT_PO_ONLY_OPEN ?? "true").toString().trim() ===
      "true";

    console.log(
      `🔁 SAP Importações Sync [horário oficial: todo dia às 10:30] | prefix=${prefix || "ALL"} | onlyOpen=${onlyOpen}`,
    );

    const r = await callSync(
      `/api/sap-importacoes/sync/purchase-orders?onlyOpen=${encodeURIComponent(
        String(onlyOpen),
      )}&prefix=${encodeURIComponent(prefix || "ALL")}`,
    );

    console.log("✅ sap-importacoes sync:", r?.meta || r);
  } catch (err) {
    console.error("❌ Erro no cron de importações:", err.message);
  } finally {
    isSyncRunning = false;
  }
}

/**
 * Sync diário da fidelidade a partir do SAP.
 *
 * Horário oficial:
 * - Todo dia às 13:00
 */
async function runFidelidadeSapDailySync() {
  if (isFidelidadeSyncRunning) {
    console.log("⏭️ Sync de fidelidade já em execução. Pulando este ciclo.");
    return;
  }

  isFidelidadeSyncRunning = true;

  try {
    console.log("🔁 Fidelidade SAP Sync [horário oficial: todo dia às 13:00]");

    const result = await callSync("/api/admin/fidelidade/sync-sap", {
      pageSize: 200,
      yearsBack: 5,
    });

    console.log("✅ fidelidade sync-sap:", result);
  } catch (err) {
    console.error("❌ Erro no cron de fidelidade SAP:", err.message);
  } finally {
    isFidelidadeSyncRunning = false;
  }
}

/**
 * Expira negociações vencidas.
 *
 * Horário oficial:
 * - Todo hora no minuto 12
 */
async function runExpireNegotiationsJob() {
  if (isNegotiationExpireRunning) {
    console.log("⏭️ Expiração de negociação já em execução. Pulando.");
    return;
  }

  isNegotiationExpireRunning = true;

  try {
    const dbpLocal = db.promise();

    console.log(
      "⏰ Job: Expirar negociações vencidas [horário oficial: de hora em hora, no minuto 12]",
    );

    const [expired] = await dbpLocal.query(`
      SELECT id_proposta
      FROM propostas
      WHERE pdf_path IS NOT NULL
        AND negociacao_expira_em IS NOT NULL
        AND negociacao_expira_em <= NOW()
        AND status = 'em_negociacao'
    `);

    if (!expired.length) {
      console.log("✅ Nenhuma negociação vencida.");
      return;
    }

    for (const row of expired) {
      const idProposta = row.id_proposta;

      const conn = await dbpLocal.getConnection();

      try {
        await conn.beginTransaction();

        const [itens] = await conn.query(
          `
          SELECT id_produto, quantidade, prazo
          FROM itens_proposta
          WHERE id_proposta = ?
          `,
          [idProposta],
        );

        for (const it of itens) {
          const prazo = String(it.prazo || "").toLowerCase();
          if (prazo !== "pronta entrega") continue;

          const qtd = Number(it.quantidade || 0);
          if (qtd <= 0) continue;

          await conn.query(
            `
            UPDATE estoque_produtos
            SET
              disponivel = disponivel + ?,
              em_negociacao = GREATEST(em_negociacao - ?, 0),
              atualizado_em = NOW()
            WHERE id_produto = ?
            `,
            [qtd, qtd, it.id_produto],
          );
        }

        await conn.query(
          `
          UPDATE propostas
          SET status = 'expirada',
              negociacao_expira_em = NULL,
              atualizada_em = NOW()
          WHERE id_proposta = ?
          `,
          [idProposta],
        );

        await conn.commit();
        console.log(
          `✅ Negociação expirada e estoque devolvido. Proposta: ${idProposta}`,
        );
      } catch (e) {
        await conn.rollback();
        console.error(`❌ Falha ao expirar proposta ${idProposta}:`, e.message);
      } finally {
        conn.release();
      }
    }
  } catch (err) {
    console.error("❌ Erro no job de expiração de negociação:", err.message);
  } finally {
    isNegotiationExpireRunning = false;
  }
}

async function runExpirePontoReservasJob() {
  try {
    const dbp = db.promise();
    const [expiradas] = await dbp.query(
      "SELECT id, id_ponto FROM ponto_reservas WHERE status = 'ativa' AND posicao_fila = 1 AND expira_em <= NOW()"
    );

    if (!expiradas.length) return;

    for (const r of expiradas) {
      await dbp.query("UPDATE ponto_reservas SET status = 'expirada' WHERE id = ?", [r.id]);
      await dbp.query(
        "UPDATE ponto_reservas SET posicao_fila = posicao_fila - 1 WHERE id_ponto = ? AND status = 'ativa'",
        [r.id_ponto]
      );
      const [[proximo]] = await dbp.query(
        "SELECT id FROM ponto_reservas WHERE id_ponto = ? AND status = 'ativa' AND posicao_fila = 1",
        [r.id_ponto]
      );
      if (proximo) {
        await dbp.query(
          "UPDATE ponto_reservas SET expira_em = DATE_ADD(NOW(), INTERVAL 3 DAY) WHERE id = ?",
          [proximo.id]
        );
        console.log(`✅ Reserva expirada. Ponto ${r.id_ponto}: próximo da fila promovido.`);
      } else {
        await dbp.query(
          "UPDATE empreendimento_pontos SET status_ponto = 'disponivel_para_venda' WHERE id = ?",
          [r.id_ponto]
        );
        console.log(`✅ Reserva expirada. Ponto ${r.id_ponto}: voltou a disponível.`);
      }
    }
  } catch (err) {
    console.error("❌ Erro no job de expiração de reservas de ponto:", err.message);
  }
}

/* ==========================================================
   CRONS
========================================================== */
// Registra o runner de sync executivo (singleton compartilhado com as rotas)
registerSyncRunner(runAllExecutiveSyncs);

if (!CRON_FAST_MODE) {
  console.log("🕒 Scheduler iniciado com os seguintes horários oficiais:");
  console.log(
    `   - Executive Dashboard Sync: ${CRON_EXECUTIVE_SYNC} | timezone=${CRON_TIMEZONE} | todo dia às 06:00 (PRIORIDADE)`,
  );
  console.log(
    `   - SAP Sync principal (estoque/reservado): ${CRON_SAP_SYNC_PRINCIPAL} | timezone=${CRON_TIMEZONE} | de hora em hora no minuto 00`,
  );
  console.log(
    `   - SAP committed complementar: ${CRON_SAP_COMMITTED_EXTRA} | timezone=${CRON_TIMEZONE} | de hora em hora no minuto 05`,
  );
  console.log(
    `   - Importações SAP: ${CRON_IMPORTACOES_DAILY} | timezone=${CRON_TIMEZONE} | todo dia às 10:30`,
  );
  console.log(
    `   - Fidelidade SAP: ${CRON_FIDELIDADE_DAILY} | timezone=${CRON_TIMEZONE} | todo dia às 13:00`,
  );
  console.log(
    `   - Expirar negociações: ${CRON_EXPIRE_NEGOCIACOES} | timezone=${CRON_TIMEZONE} | de hora em hora no minuto 12`,
  );
  console.log(
    `   - Wallet Sync: ${CRON_WALLET_SYNC} | timezone=${CRON_TIMEZONE} | todo dia às 07:00`,
  );

  cron.schedule(
    CRON_EXECUTIVE_SYNC,
    () => {
      console.log("⏰ Cron disparado: Executive Dashboard Sync (06:00)");
      enqueueExecutiveSync("cron");
    },
    { timezone: CRON_TIMEZONE },
  );

  cron.schedule(
    CRON_SAP_SYNC_PRINCIPAL,
    () => {
      console.log("⏰ Cron disparado: SAP Sync principal (minuto 00)");
      runSapSyncJobs();
    },
    { timezone: CRON_TIMEZONE },
  );

  cron.schedule(
    CRON_SAP_COMMITTED_EXTRA,
    () => {
      console.log("⏰ Cron disparado: SAP committed complementar (minuto 05)");
      runSapCommittedExtraJob();
    },
    { timezone: CRON_TIMEZONE },
  );

  cron.schedule(
    CRON_IMPORTACOES_DAILY,
    () => {
      console.log("⏰ Cron disparado: Importações SAP (10:30)");
      runSapImportacoesDailySync();
    },
    { timezone: CRON_TIMEZONE },
  );

  cron.schedule(
    CRON_FIDELIDADE_DAILY,
    () => {
      console.log("⏰ Cron disparado: Fidelidade SAP (13:00)");
      runFidelidadeSapDailySync();
    },
    { timezone: CRON_TIMEZONE },
  );

  cron.schedule(
    CRON_EXPIRE_NEGOCIACOES,
    () => {
      console.log("⏰ Cron disparado: Expirar negociações (minuto 12)");
      runExpireNegotiationsJob();
      runExpirePontoReservasJob();
    },
    { timezone: CRON_TIMEZONE },
  );

  cron.schedule(
    CRON_WALLET_SYNC,
    async () => {
      console.log("⏰ Cron disparado: Wallet Sync (07:00)");

      try {
        const result = await callSync("/api/sync/wallet");
        console.log("✅ wallet sync:", result);
      } catch (err) {
        console.error("❌ Erro no wallet sync:", err.message);
      }
    },
    { timezone: CRON_TIMEZONE },
  );

  cron.schedule(
    CRON_ALERTAS_META,
    async () => {
      console.log("⏰ Cron disparado: Alertas de Meta (08:00)");
      try {
        await rodarAlertasMeta();
        console.log("✅ Alertas de meta enviados.");
      } catch (err) {
        console.error("❌ Erro nos alertas de meta:", err.message);
      }
    },
    { timezone: CRON_TIMEZONE },
  );

  cron.schedule(
    "0 18 * * *",
    async () => {
      console.log("⏰ Cron disparado: Spare Parts SAP Sync (18:00)");
      try {
        const result = await sincronizarCustosSparePartsSap();
        console.log(`✅ Spare Parts SAP sync: ${result.atualizadas} atualizadas, ${result.erros} erros`);
      } catch (err) {
        console.error("❌ Erro no Spare Parts SAP sync:", err.message);
      }
    },
    { timezone: CRON_TIMEZONE },
  );
} else {
  console.log("🔥 CRON_FAST_MODE ATIVO — jobs rodando em loop para teste");
  console.log(`   - SAP Sync principal a cada ${CRON_FAST_SAP_INTERVAL_SEC}s`);
  console.log(
    `   - Expirar negociações a cada ${CRON_FAST_EXPIRE_INTERVAL_SEC}s`,
  );
  console.log(
    `   - Importações: ${
      CRON_FAST_RUN_IMPORTACOES
        ? `a cada ${CRON_FAST_IMPORT_INTERVAL_SEC}s`
        : "DESLIGADO"
    }`,
  );
  console.log(
    `   - Fidelidade: ${
      CRON_FAST_RUN_FIDELIDADE
        ? `a cada ${CRON_FAST_FIDELIDADE_INTERVAL_SEC}s`
        : "DESLIGADO"
    }`,
  );

  setInterval(() => {
    runSapSyncJobs();
  }, Math.max(3, CRON_FAST_SAP_INTERVAL_SEC) * 1000);

  setInterval(() => {
    runExpireNegotiationsJob();
  }, Math.max(10, CRON_FAST_EXPIRE_INTERVAL_SEC) * 1000);

  if (CRON_FAST_RUN_IMPORTACOES) {
    setInterval(() => {
      runSapImportacoesDailySync();
    }, Math.max(60, CRON_FAST_IMPORT_INTERVAL_SEC) * 1000);
  }

  if (CRON_FAST_RUN_FIDELIDADE) {
    setInterval(() => {
      runFidelidadeSapDailySync();
    }, Math.max(60, CRON_FAST_FIDELIDADE_INTERVAL_SEC) * 1000);
  }

  runSapSyncJobs();
  runExpireNegotiationsJob();

  if (CRON_FAST_RUN_FIDELIDADE) {
    runFidelidadeSapDailySync();
  }
}

/* ==========================================================
   WEBSOCKET — SOCKET.IO
========================================================== */
const httpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS bloqueado para origin: ${origin}`));
    },
    credentials: true,
  },
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error("Sem autenticação"));
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    socket.user = payload;
    next();
  } catch {
    next(new Error("Token inválido"));
  }
});

io.on("connection", (socket) => {
  const userId = socket.user?.id_user;
  if (userId) socket.join(`user-${userId}`);

  socket.on("join:ticket",  (id) => socket.join(`ticket-${id}`));
  socket.on("leave:ticket", (id) => socket.leave(`ticket-${id}`));
  socket.on("join:kanban",  ()   => socket.join("suporte-kanban"));
  socket.on("leave:kanban", ()   => socket.leave("suporte-kanban"));
});

setIO(io);

/* ==========================================================
   START SERVER
========================================================== */
httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Servidor rodando em:
  ➜ Local: http://localhost:${PORT}`);
});