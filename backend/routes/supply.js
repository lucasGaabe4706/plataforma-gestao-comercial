import express from "express";
import multer from "multer";
import XLSX from "xlsx";
import db from "../db.js";
import { verifyToken } from "./auth.js";
import { checkModulePermission } from "../middleware/checkModulePermission.js";
import { sincronizarEstoqueSupply } from "../services/supplyEstoqueService.js";

const router = express.Router();

const requireSupply = [verifyToken, checkModulePermission("supply_chain")];

/* ====================================================
   HELPERS
==================================================== */
function queryAsync(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, results) => {
      if (err) return reject(err);
      resolve(results);
    });
  });
}

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function fmtDate(d) {
  if (!d) return null;
  const dt = d instanceof Date ? d : new Date(d);
  return dt.toISOString().slice(0, 10);
}

/* ====================================================
   PRODUCT CONFIGS
==================================================== */

// GET /api/supply/product-configs
router.get("/product-configs", requireSupply, async (req, res) => {
  try {
    const rows = await queryAsync(`
      SELECT spc.*, COALESCE(p.descricao, p.nome) AS descricao_latam, p.id_produto
      FROM supply_product_configs spc
      LEFT JOIN produtos p ON p.part_number = spc.part_number
      WHERE spc.ativo = 1
      ORDER BY COALESCE(p.nome, spc.descricao_apac, spc.part_number)
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supply/product-configs/all (incluindo inativos)
router.get("/product-configs/all", requireSupply, async (req, res) => {
  try {
    const rows = await queryAsync(`
      SELECT spc.*, COALESCE(p.descricao, p.nome) AS descricao_latam, p.id_produto
      FROM supply_product_configs spc
      LEFT JOIN produtos p ON p.part_number = spc.part_number
      ORDER BY spc.part_number
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supply/product-configs/from-produtos
// Retorna TODOS os produtos do catálogo AR70OS + config supply (ou null se ainda não configurado)
// + configs orphans que existem no supply mas não no catálogo
router.get("/product-configs/from-produtos", requireSupply, async (req, res) => {
  try {
    const rows = await queryAsync(`
      SELECT
        p.id_produto,
        p.part_number,
        COALESCE(p.descricao, p.nome) AS descricao_latam,
        spc.id        AS config_id,
        spc.descricao_apac,
        spc.preco_venda_base,
        spc.custo_fob_usd,
        spc.custo_frete_usd,
        spc.custo_nacionalizacao_usd,
        spc.taxa_cambio,
        spc.custo_total_brl,
        spc.percentual_pagamento_entrada,
        spc.percentual_pagamento_saldo,
        spc.prazo_pagamento_entrada_dias,
        spc.prazo_pagamento_saldo_dias,
        spc.prazo_pagamento_nacionalizacao_dias,
        spc.prazo_embarque_dias,
        spc.prazo_transito_dias,
        spc.lead_time_total_dias,
        spc.usar_override_manual,
        spc.estoque_seguranca,
        COALESCE(spc.ativo, 0) AS ativo
      FROM (
        SELECT MIN(id_produto) AS id_produto, part_number
        FROM produtos WHERE ativo = 1
        GROUP BY part_number
      ) AS dedup
      JOIN produtos p ON p.id_produto = dedup.id_produto
      LEFT JOIN supply_product_configs spc
        ON spc.part_number = p.part_number

      UNION ALL

      SELECT
        NULL          AS id_produto,
        spc.part_number,
        NULL          AS descricao_latam,
        spc.id        AS config_id,
        spc.descricao_apac,
        spc.preco_venda_base,
        spc.custo_fob_usd,
        spc.custo_frete_usd,
        spc.custo_nacionalizacao_usd,
        spc.taxa_cambio,
        spc.custo_total_brl,
        spc.percentual_pagamento_entrada,
        spc.percentual_pagamento_saldo,
        spc.prazo_pagamento_entrada_dias,
        spc.prazo_pagamento_saldo_dias,
        spc.prazo_pagamento_nacionalizacao_dias,
        spc.prazo_embarque_dias,
        spc.prazo_transito_dias,
        spc.lead_time_total_dias,
        spc.usar_override_manual,
        spc.estoque_seguranca,
        spc.ativo
      FROM supply_product_configs spc
      WHERE NOT EXISTS (
          SELECT 1 FROM produtos p WHERE p.part_number = spc.part_number AND p.ativo = 1
        )

      ORDER BY descricao_latam IS NULL, descricao_latam, part_number
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/supply/product-configs — salva apenas os campos que pertencem ao produto
router.post("/product-configs", requireSupply, async (req, res) => {
  try {
    const { part_number, descricao_apac, preco_venda_base, ativo, estoque_seguranca } = req.body;
    if (!part_number) return res.status(400).json({ error: "part_number obrigatório" });

    const existing = await queryAsync(
      "SELECT id FROM supply_product_configs WHERE part_number = ?",
      [part_number]
    );

    if (existing.length > 0) {
      await queryAsync(
        `UPDATE supply_product_configs SET
           descricao_apac = ?, preco_venda_base = ?, ativo = ?, estoque_seguranca = ?, updated_at = NOW()
         WHERE part_number = ?`,
        [descricao_apac ?? null, preco_venda_base !== "" ? (preco_venda_base ?? null) : null,
         ativo ?? 1, estoque_seguranca ?? 0, part_number]
      );
      const updated = await queryAsync("SELECT * FROM supply_product_configs WHERE part_number = ?", [part_number]);
      return res.json(updated[0]);
    }

    const result = await queryAsync(
      `INSERT INTO supply_product_configs (part_number, descricao_apac, preco_venda_base, ativo, estoque_seguranca)
       VALUES (?, ?, ?, ?, ?)`,
      [part_number, descricao_apac ?? null, preco_venda_base !== "" ? (preco_venda_base ?? null) : null,
       ativo ?? 1, estoque_seguranca ?? 0]
    );
    const created = await queryAsync("SELECT * FROM supply_product_configs WHERE id = ?", [result.insertId]);
    res.status(201).json(created[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/supply/product-configs/:id
router.put("/product-configs/:id", requireSupply, async (req, res) => {
  try {
    const { id } = req.params;
    const { descricao_apac, preco_venda_base, ativo, estoque_seguranca } = req.body;

    await queryAsync(
      `UPDATE supply_product_configs SET
         descricao_apac = ?, preco_venda_base = ?, ativo = ?, estoque_seguranca = ?, updated_at = NOW()
       WHERE id = ?`,
      [descricao_apac ?? null, preco_venda_base !== "" ? (preco_venda_base ?? null) : null,
       ativo ?? 1, estoque_seguranca ?? 0, id]
    );
    const row = await queryAsync("SELECT * FROM supply_product_configs WHERE id = ?", [id]);
    res.json(row[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/supply/product-configs/:id (soft)
router.delete("/product-configs/:id", requireSupply, async (req, res) => {
  try {
    await queryAsync("UPDATE supply_product_configs SET ativo = 0 WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/product-configs/:id/ativo", requireSupply, async (req, res) => {
  try {
    const ativo = req.body.ativo ? 1 : 0;
    await queryAsync("UPDATE supply_product_configs SET ativo = ? WHERE id = ?", [ativo, req.params.id]);
    res.json({ ok: true, ativo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ====================================================
   FORECAST HEADERS
==================================================== */

router.get("/forecast", requireSupply, async (req, res) => {
  try {
    const rows = await queryAsync(`
      SELECT h.*,
             COUNT(i.id) AS total_itens,
             COALESCE(SUM(i.faturamento_previsto), 0) AS faturamento_total
      FROM supply_forecast_headers h
      LEFT JOIN supply_forecast_items i ON i.forecast_id = h.id
      GROUP BY h.id
      ORDER BY h.ano DESC, h.created_at DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/forecast", requireSupply, async (req, res) => {
  try {
    const { nome, ano, descricao, status } = req.body;
    if (!nome || !ano) return res.status(400).json({ error: "nome e ano obrigatórios" });
    const result = await queryAsync(
      "INSERT INTO supply_forecast_headers (nome, ano, descricao, status, created_by) VALUES (?,?,?,?,?)",
      [nome, ano, descricao ?? null, status ?? "rascunho", req.user?.id_user ?? null]
    );
    const row = await queryAsync("SELECT * FROM supply_forecast_headers WHERE id = ?", [result.insertId]);
    res.status(201).json(row[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/forecast/:id", requireSupply, async (req, res) => {
  try {
    const [header] = await queryAsync("SELECT * FROM supply_forecast_headers WHERE id = ?", [req.params.id]);
    if (!header) return res.status(404).json({ error: "Forecast não encontrado" });

    const items = await queryAsync(`
      SELECT fi.*, spc.descricao AS descricao_produto, spc.preco_venda_base
      FROM supply_forecast_items fi
      LEFT JOIN supply_product_configs spc ON spc.part_number = fi.part_number
      WHERE fi.forecast_id = ?
      ORDER BY fi.part_number, fi.mes
    `, [req.params.id]);

    res.json({ ...header, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/forecast/:id", requireSupply, async (req, res) => {
  try {
    const { nome, ano, descricao, status } = req.body;
    await queryAsync(
      "UPDATE supply_forecast_headers SET nome=?, ano=?, descricao=?, status=?, updated_at=NOW() WHERE id=?",
      [nome, ano, descricao ?? null, status ?? "rascunho", req.params.id]
    );
    const row = await queryAsync("SELECT * FROM supply_forecast_headers WHERE id = ?", [req.params.id]);
    res.json(row[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/forecast/:id", requireSupply, async (req, res) => {
  try {
    await queryAsync("DELETE FROM supply_forecast_headers WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ====================================================
   FORECAST ITEMS (batch upsert)
==================================================== */

// POST /api/supply/forecast/:id/items — batch upsert
// Body: { items: [{ part_number, mes, ano, quantidade_prevista, preco_venda_unitario }] }
router.post("/forecast/:id/items", requireSupply, async (req, res) => {
  try {
    const forecastId = Number(req.params.id);
    const { items } = req.body;
    if (!Array.isArray(items)) return res.status(400).json({ error: "items deve ser array" });

    for (const item of items) {
      const { part_number, mes, ano, quantidade_prevista, preco_venda_unitario } = item;
      if (!part_number || !mes || !ano) continue;

      await queryAsync(`
        INSERT INTO supply_forecast_items
          (forecast_id, part_number, mes, ano, quantidade_prevista, preco_venda_unitario)
        VALUES (?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE
          quantidade_prevista = VALUES(quantidade_prevista),
          preco_venda_unitario = VALUES(preco_venda_unitario),
          updated_at = NOW()
      `, [forecastId, part_number, mes, ano, quantidade_prevista ?? 0, preco_venda_unitario ?? null]);
    }

    const updated = await queryAsync(
      "SELECT * FROM supply_forecast_items WHERE forecast_id = ? ORDER BY part_number, mes",
      [forecastId]
    );
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ====================================================
   PURCHASE PLANS
==================================================== */

router.get("/purchase-plans", requireSupply, async (req, res) => {
  try {
    const plans = await queryAsync(`
      SELECT p.*,
             COUNT(pi.id) AS total_itens,
             COALESCE(SUM(pi.quantidade), 0) AS total_unidades
      FROM supply_purchase_plans p
      LEFT JOIN supply_purchase_plan_items pi ON pi.purchase_plan_id = p.id
      WHERE p.status != 'cancelado'
      GROUP BY p.id
      ORDER BY p.data_eta_prevista ASC, p.data_pedido DESC
    `);
    res.json(plans);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/purchase-plans/:id", requireSupply, async (req, res) => {
  try {
    const [plan] = await queryAsync("SELECT * FROM supply_purchase_plans WHERE id = ?", [req.params.id]);
    if (!plan) return res.status(404).json({ error: "Plano não encontrado" });

    const items = await queryAsync(`
      SELECT pi.*, spc.descricao AS descricao_produto
      FROM supply_purchase_plan_items pi
      LEFT JOIN supply_product_configs spc ON spc.part_number = pi.part_number
      WHERE pi.purchase_plan_id = ?
      ORDER BY pi.part_number
    `, [req.params.id]);

    const cashflow = await queryAsync(
      "SELECT * FROM supply_cashflow_events WHERE purchase_plan_id = ? ORDER BY data_prevista",
      [req.params.id]
    );

    res.json({ ...plan, items, cashflow });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/purchase-plans", requireSupply, async (req, res) => {
  try {
    const {
      referencia, descricao,
      data_pedido, data_prontidao_prevista, data_etd_prevista, data_eta_prevista, data_armazem_prevista,
      valor_fob_usd, valor_invoice_brl,
      status, observacao,
      percentual_pagamento_entrada, percentual_pagamento_saldo,
      prazo_pagamento_entrada_dias, prazo_pagamento_saldo_dias, prazo_pagamento_nacionalizacao_dias,
      items = [],
    } = req.body;

    const result = await queryAsync(`
      INSERT INTO supply_purchase_plans
        (referencia, descricao, data_pedido, data_prontidao_prevista,
         data_etd_prevista, data_eta_prevista, data_armazem_prevista,
         valor_fob_usd, valor_invoice_brl, status, observacao,
         percentual_pagamento_entrada, percentual_pagamento_saldo,
         prazo_pagamento_entrada_dias, prazo_pagamento_saldo_dias, prazo_pagamento_nacionalizacao_dias,
         created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `, [
      referencia ?? null, descricao ?? null,
      data_pedido ?? null, data_prontidao_prevista ?? null,
      data_etd_prevista ?? null, data_eta_prevista ?? null, data_armazem_prevista ?? null,
      valor_fob_usd ?? 0, valor_invoice_brl ?? 0,
      status ?? "planejado", observacao ?? null,
      percentual_pagamento_entrada ?? 30, percentual_pagamento_saldo ?? 70,
      prazo_pagamento_entrada_dias ?? 30, prazo_pagamento_saldo_dias ?? 150,
      prazo_pagamento_nacionalizacao_dias ?? 90,
      req.user?.id_user ?? null,
    ]);

    const planId = result.insertId;

    // Insert items
    for (const item of items) {
      if (!item.part_number || !item.quantidade) continue;
      await queryAsync(`
        INSERT INTO supply_purchase_plan_items
          (purchase_plan_id, part_number, quantidade,
           custo_unitario_usd, custo_frete_usd, custo_nacionalizacao_usd, taxa_cambio, custo_total_usd)
        VALUES (?,?,?,?,?,?,?,?)
      `, [planId, item.part_number, item.quantidade,
          item.custo_unitario_usd ?? 0, item.custo_frete_usd ?? 0,
          item.custo_nacionalizacao_usd ?? 0, item.taxa_cambio ?? 5.50,
          (item.quantidade * (item.custo_unitario_usd ?? 0))]);
    }

    // Generate cashflow events
    await gerarCashflowEvents(planId);

    const [plan] = await queryAsync("SELECT * FROM supply_purchase_plans WHERE id = ?", [planId]);
    const planItems = await queryAsync("SELECT * FROM supply_purchase_plan_items WHERE purchase_plan_id = ?", [planId]);
    const cashflow = await queryAsync("SELECT * FROM supply_cashflow_events WHERE purchase_plan_id = ?", [planId]);

    res.status(201).json({ ...plan, items: planItems, cashflow });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/purchase-plans/:id", requireSupply, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      referencia, descricao,
      data_pedido, data_prontidao_prevista, data_etd_prevista, data_eta_prevista, data_armazem_prevista,
      valor_fob_usd, valor_invoice_brl,
      status, observacao,
      percentual_pagamento_entrada, percentual_pagamento_saldo,
      prazo_pagamento_entrada_dias, prazo_pagamento_saldo_dias, prazo_pagamento_nacionalizacao_dias,
      items,
    } = req.body;

    await queryAsync(`
      UPDATE supply_purchase_plans SET
        referencia=?, descricao=?,
        data_pedido=?, data_prontidao_prevista=?,
        data_etd_prevista=?, data_eta_prevista=?, data_armazem_prevista=?,
        valor_fob_usd=?, valor_invoice_brl=?,
        status=?, observacao=?,
        percentual_pagamento_entrada=?, percentual_pagamento_saldo=?,
        prazo_pagamento_entrada_dias=?, prazo_pagamento_saldo_dias=?, prazo_pagamento_nacionalizacao_dias=?,
        updated_at=NOW()
      WHERE id=?
    `, [
      referencia ?? null, descricao ?? null,
      data_pedido ?? null, data_prontidao_prevista ?? null,
      data_etd_prevista ?? null, data_eta_prevista ?? null, data_armazem_prevista ?? null,
      valor_fob_usd ?? 0, valor_invoice_brl ?? 0,
      status ?? "planejado", observacao ?? null,
      percentual_pagamento_entrada ?? 30, percentual_pagamento_saldo ?? 70,
      prazo_pagamento_entrada_dias ?? 30, prazo_pagamento_saldo_dias ?? 150,
      prazo_pagamento_nacionalizacao_dias ?? 90,
      id,
    ]);

    if (Array.isArray(items)) {
      await queryAsync("DELETE FROM supply_purchase_plan_items WHERE purchase_plan_id = ?", [id]);
      for (const item of items) {
        if (!item.part_number || !item.quantidade) continue;
        await queryAsync(`
          INSERT INTO supply_purchase_plan_items
            (purchase_plan_id, part_number, quantidade,
             custo_unitario_usd, custo_frete_usd, custo_nacionalizacao_usd, taxa_cambio, custo_total_usd)
          VALUES (?,?,?,?,?,?,?,?)
        `, [id, item.part_number, item.quantidade,
            item.custo_unitario_usd ?? 0, item.custo_frete_usd ?? 0,
            item.custo_nacionalizacao_usd ?? 0, item.taxa_cambio ?? 5.50,
            (item.quantidade * (item.custo_unitario_usd ?? 0))]);
      }
    }

    // Regenerate cashflow
    await queryAsync("DELETE FROM supply_cashflow_events WHERE purchase_plan_id = ?", [id]);
    await gerarCashflowEvents(Number(id));

    const [plan] = await queryAsync("SELECT * FROM supply_purchase_plans WHERE id = ?", [id]);
    const planItems = await queryAsync("SELECT * FROM supply_purchase_plan_items WHERE purchase_plan_id = ?", [id]);
    const cashflow = await queryAsync("SELECT * FROM supply_cashflow_events WHERE purchase_plan_id = ?", [id]);
    res.json({ ...plan, items: planItems, cashflow });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/purchase-plans/:id", requireSupply, async (req, res) => {
  try {
    await queryAsync("UPDATE supply_purchase_plans SET status='cancelado' WHERE id=?", [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/supply/purchase-plans/:id/items
// Upsert livre de itens num PO existente.
// Body: { items: [{part_number, quantidade, custo_unitario_usd}] }
// quantidade = 0 → remove o item do PO
router.patch("/purchase-plans/:id/items", requireSupply, async (req, res) => {
  try {
    const planId = parseInt(req.params.id, 10);
    const { items } = req.body;
    if (!Array.isArray(items)) return res.status(400).json({ error: "items deve ser array" });

    for (const item of items) {
      const { part_number, quantidade, custo_unitario_usd } = item;
      if (!part_number) continue;
      const qtd   = parseInt(quantidade, 10) || 0;
      const custo = Number(custo_unitario_usd ?? 0);
      const total = qtd * custo;

      const [[existing]] = await db.promise().query(
        "SELECT id FROM supply_purchase_plan_items WHERE purchase_plan_id = ? AND part_number = ?",
        [planId, part_number]
      );

      if (qtd <= 0) {
        if (existing) {
          await db.promise().query("DELETE FROM supply_purchase_plan_items WHERE id = ?", [existing.id]);
        }
      } else if (existing) {
        await db.promise().query(
          "UPDATE supply_purchase_plan_items SET quantidade = ?, custo_unitario_usd = ?, custo_total_usd = ? WHERE id = ?",
          [qtd, custo, total, existing.id]
        );
      } else {
        await db.promise().query(
          "INSERT INTO supply_purchase_plan_items (purchase_plan_id, part_number, quantidade, custo_unitario_usd, custo_total_usd) VALUES (?, ?, ?, ?, ?)",
          [planId, part_number, qtd, custo, total]
        );
      }
    }

    // Recalcula valor_fob_usd do PO
    const [[totals]] = await db.promise().query(
      "SELECT COALESCE(SUM(custo_total_usd), 0) AS fob FROM supply_purchase_plan_items WHERE purchase_plan_id = ?",
      [planId]
    );
    await db.promise().query(
      "UPDATE supply_purchase_plans SET valor_fob_usd = ? WHERE id = ?",
      [totals.fob, planId]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /purchase-plans/:id/items error:", err);
    res.status(500).json({ error: err.message });
  }
});

/* ====================================================
   CASHFLOW GENERATION
==================================================== */

async function gerarCashflowEvents(planId) {
  const [plan] = await queryAsync("SELECT * FROM supply_purchase_plans WHERE id = ?", [planId]);
  if (!plan || !plan.valor_invoice_brl || plan.valor_invoice_brl <= 0) return;

  // Usar condições de pagamento da própria PO
  const prazoEntrada = plan.prazo_pagamento_entrada_dias ?? 30;
  const prazoSaldo   = plan.prazo_pagamento_saldo_dias   ?? 150;
  const prazoNacional = plan.prazo_pagamento_nacionalizacao_dias ?? 90;
  const pctEntrada   = plan.percentual_pagamento_entrada ?? 30;
  const pctSaldo     = plan.percentual_pagamento_saldo   ?? 70;

  const baseDate = plan.data_pedido ? new Date(plan.data_pedido) : new Date();
  const arrivalDate = plan.data_armazem_prevista ? new Date(plan.data_armazem_prevista) : addDays(baseDate, 113);

  const valorTotal = Number(plan.valor_invoice_brl);
  const valorEntrada = valorTotal * (pctEntrada / 100);
  const valorSaldo = valorTotal * (pctSaldo / 100);

  // Custo de nacionalização = soma dos custo_nacionalizacao de todos os itens
  let valorNacional = 0;
  for (const item of items) {
    if (item.custo_nacionalizacao_usd && item.taxa_cambio && item.quantidade) {
      valorNacional += Number(item.custo_nacionalizacao_usd) * Number(item.taxa_cambio) * Number(item.quantidade);
    }
  }

  const events = [
    {
      tipo: "entrada_fornecedor",
      descricao: `Entrada fornecedor (${pctEntrada}%)`,
      percentual: pctEntrada,
      valor: valorEntrada,
      data: fmtDate(addDays(baseDate, prazoEntrada)),
    },
    {
      tipo: "saldo_fornecedor",
      descricao: `Saldo fornecedor (${pctSaldo}%)`,
      percentual: pctSaldo,
      valor: valorSaldo,
      data: fmtDate(addDays(baseDate, prazoSaldo)),
    },
  ];

  if (valorNacional > 0) {
    events.push({
      tipo: "nacionalizacao",
      descricao: "Nacionalização + frete",
      percentual: null,
      valor: valorNacional,
      data: fmtDate(addDays(arrivalDate, prazoNacional - 113)),
    });
  }

  for (const ev of events) {
    await queryAsync(`
      INSERT INTO supply_cashflow_events
        (purchase_plan_id, tipo_evento, descricao, percentual, valor_brl, data_prevista, status)
      VALUES (?,?,?,?,?,?,?)
    `, [planId, ev.tipo, ev.descricao, ev.percentual, ev.valor, ev.data, "pendente"]);
  }
}

/* ====================================================
   PROJEÇÃO MENSAL (ENGINE)
==================================================== */

// GET /api/supply/projecao?ano=2026&forecast_id=1
router.get("/projecao", requireSupply, async (req, res) => {
  try {
    const ano = Number(req.query.ano ?? new Date().getFullYear());
    const forecastId = req.query.forecast_id ? Number(req.query.forecast_id) : null;

    // 1. Busca todos os produtos com config
    const produtos = await queryAsync(`
      SELECT spc.*, p.nome AS nome_catalogo
      FROM supply_product_configs spc
      LEFT JOIN produtos p ON p.part_number = spc.part_number
      WHERE spc.ativo = 1
      ORDER BY spc.part_number
    `);

    // 2. Busca forecast items do ano
    let forecastItems = [];
    if (forecastId) {
      forecastItems = await queryAsync(
        "SELECT * FROM supply_forecast_items WHERE forecast_id = ? AND ano = ?",
        [forecastId, ano]
      );
    } else {
      // Usa o forecast ativo mais recente do ano
      const [activeForecast] = await queryAsync(
        "SELECT id FROM supply_forecast_headers WHERE status = 'ativo' AND ano = ? ORDER BY updated_at DESC LIMIT 1",
        [ano]
      );
      if (activeForecast) {
        forecastItems = await queryAsync(
          "SELECT * FROM supply_forecast_items WHERE forecast_id = ? AND ano = ?",
          [activeForecast.id, ano]
        );
      }
    }

    // 3. Busca planos de compra com itens (excluindo cancelados)
    const planItems = await queryAsync(`
      SELECT pi.*, pp.data_armazem_prevista, pp.data_eta_prevista, pp.status AS plan_status,
             pp.referencia AS plan_referencia
      FROM supply_purchase_plan_items pi
      JOIN supply_purchase_plans pp ON pp.id = pi.purchase_plan_id
      WHERE pp.status != 'cancelado'
        AND (YEAR(pp.data_armazem_prevista) = ? OR YEAR(pp.data_eta_prevista) = ?)
    `, [ano, ano]);

    // 4. Busca estoque atual do hub (tabela existente — apenas leitura)
    const estoqueAtual = await queryAsync(`
      SELECT p.part_number, ep.disponivel, ep.em_negociacao, ep.reservado
      FROM estoque_produtos ep
      JOIN produtos p ON p.id_produto = ep.id_produto
      WHERE ep.disponivel > 0 OR ep.em_negociacao > 0
    `);

    const estoqueMap = {};
    for (const e of estoqueAtual) {
      if (e.part_number) estoqueMap[e.part_number] = e;
    }

    // 5. Monta matriz mês x produto
    const meses = [1,2,3,4,5,6,7,8,9,10,11,12];
    const result = [];

    for (const produto of produtos) {
      const pn = produto.part_number;
      const estAtual = estoqueMap[pn];
      const estoqueInicial = Number(estAtual?.disponivel ?? 0);

      const linha = {
        part_number: pn,
        descricao: produto.descricao || produto.nome_catalogo,
        preco_venda_base: produto.preco_venda_base,
        custo_total_brl: produto.custo_total_brl,
        estoque_atual: estoqueInicial,
        em_negociacao: Number(estAtual?.em_negociacao ?? 0),
        meses: {},
      };

      let saldoAcumulado = estoqueInicial;
      let temDados = false;

      for (const mes of meses) {
        // Demanda do forecast
        const fi = forecastItems.find(f => f.part_number === pn && f.mes === mes);
        const demanda = fi ? Number(fi.quantidade_prevista) : 0;
        const precoVenda = fi?.preco_venda_unitario ?? produto.preco_venda_base ?? 0;

        // Entradas do mês (pelo armazém ou ETA)
        const entradas = planItems
          .filter(pi => {
            if (pi.part_number !== pn) return false;
            const dataRef = pi.data_armazem_prevista || pi.data_eta_prevista;
            if (!dataRef) return false;
            const d = new Date(dataRef);
            return d.getFullYear() === ano && (d.getMonth() + 1) === mes;
          })
          .reduce((sum, pi) => sum + Number(pi.quantidade), 0);

        const planosMes = planItems
          .filter(pi => {
            if (pi.part_number !== pn) return false;
            const dataRef = pi.data_armazem_prevista || pi.data_eta_prevista;
            if (!dataRef) return false;
            const d = new Date(dataRef);
            return d.getFullYear() === ano && (d.getMonth() + 1) === mes;
          })
          .map(pi => ({ referencia: pi.plan_referencia, quantidade: pi.quantidade, status: pi.plan_status }));

        saldoAcumulado = saldoAcumulado + entradas - demanda;

        const faturamentoPrevisto = demanda * Number(precoVenda);

        if (demanda > 0 || entradas > 0) temDados = true;

        linha.meses[mes] = {
          demanda,
          entradas,
          saldo: saldoAcumulado,
          ruptura: saldoAcumulado < 0,
          necessidade_compra: saldoAcumulado < 0 ? Math.abs(saldoAcumulado) : 0,
          faturamento_previsto: faturamentoPrevisto,
          planos: planosMes,
          preco_venda: precoVenda,
        };
      }

      // Inclui produto se tiver dados no forecast ou estoque
      if (temDados || estoqueInicial > 0) {
        result.push(linha);
      }
    }

    // 6. KPIs do ano
    const kpis = {
      faturamento_previsto_total: 0,
      produtos_com_ruptura: 0,
      meses_com_ruptura: new Set(),
      total_entradas_previstas: 0,
      total_demanda_prevista: 0,
    };

    for (const linha of result) {
      for (const mes of meses) {
        const m = linha.meses[mes];
        kpis.faturamento_previsto_total += m.faturamento_previsto;
        kpis.total_entradas_previstas += m.entradas;
        kpis.total_demanda_prevista += m.demanda;
        if (m.ruptura) {
          kpis.meses_com_ruptura.add(mes);
        }
      }
      const temRuptura = Object.values(linha.meses).some(m => m.ruptura);
      if (temRuptura) kpis.produtos_com_ruptura++;
    }

    kpis.meses_com_ruptura = [...kpis.meses_com_ruptura];

    res.json({ ano, forecast_id: forecastId, produtos: result, kpis });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ====================================================
   CASHFLOW VIEW
==================================================== */

// GET /api/supply/cashflow?ano=2026
router.get("/cashflow", requireSupply, async (req, res) => {
  try {
    const ano = Number(req.query.ano ?? new Date().getFullYear());

    const events = await queryAsync(`
      SELECT ce.*, pp.referencia, pp.descricao AS plano_descricao,
             pp.data_pedido, pp.data_eta_prevista, pp.status AS plano_status
      FROM supply_cashflow_events ce
      JOIN supply_purchase_plans pp ON pp.id = ce.purchase_plan_id
      WHERE YEAR(ce.data_prevista) = ?
        AND ce.status != 'cancelado'
        AND pp.status != 'cancelado'
      ORDER BY ce.data_prevista
    `, [ano]);

    // Agrupa por mês
    const porMes = {};
    for (let m = 1; m <= 12; m++) porMes[m] = { mes: m, total: 0, eventos: [] };

    for (const ev of events) {
      const m = new Date(ev.data_prevista).getMonth() + 1;
      if (porMes[m]) {
        porMes[m].total += Number(ev.valor_brl ?? 0);
        porMes[m].eventos.push(ev);
      }
    }

    const total_ano = events.reduce((s, e) => s + Number(e.valor_brl ?? 0), 0);
    res.json({ ano, meses: Object.values(porMes), total_ano, eventos: events });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ====================================================
   DASHBOARD (KPIs)
==================================================== */

router.get("/dashboard", requireSupply, async (req, res) => {
  try {
    const ano = Number(req.query.ano ?? new Date().getFullYear());

    // Produtos configurados
    const [{ total_produtos }] = await queryAsync(
      "SELECT COUNT(*) AS total_produtos FROM supply_product_configs WHERE ativo = 1"
    );

    // Forecasts ativos
    const [{ total_forecasts }] = await queryAsync(
      "SELECT COUNT(*) AS total_forecasts FROM supply_forecast_headers WHERE status = 'ativo' AND ano = ?",
      [ano]
    );

    // Planos de compra do ano (não cancelados)
    const planos = await queryAsync(`
      SELECT id, referencia, status, valor_invoice_brl, data_eta_prevista
      FROM supply_purchase_plans
      WHERE status != 'cancelado'
        AND (YEAR(data_eta_prevista) = ? OR YEAR(data_pedido) = ?)
      ORDER BY data_eta_prevista
    `, [ano, ano]);

    const totalInvoice = planos.reduce((s, p) => s + Number(p.valor_invoice_brl ?? 0), 0);

    // Cashflow do ano
    const cashflowAno = await queryAsync(`
      SELECT SUM(ce.valor_brl) AS total_saida
      FROM supply_cashflow_events ce
      JOIN supply_purchase_plans pp ON pp.id = ce.purchase_plan_id
      WHERE YEAR(ce.data_prevista) = ?
        AND ce.status = 'pendente'
        AND pp.status != 'cancelado'
    `, [ano]);

    const totalSaida = Number(cashflowAno[0]?.total_saida ?? 0);

    // Forecast faturamento
    const [activeForecast] = await queryAsync(
      "SELECT id FROM supply_forecast_headers WHERE status = 'ativo' AND ano = ? ORDER BY updated_at DESC LIMIT 1",
      [ano]
    );
    let faturamentoPrevisto = 0;
    if (activeForecast) {
      const [{ fat }] = await queryAsync(
        "SELECT COALESCE(SUM(faturamento_previsto), 0) AS fat FROM supply_forecast_items WHERE forecast_id = ? AND ano = ?",
        [activeForecast.id, ano]
      );
      faturamentoPrevisto = Number(fat);
    }

    // Timeline dos próximos planos
    const proximosPlanos = planos
      .filter(p => p.data_eta_prevista && new Date(p.data_eta_prevista) >= new Date())
      .slice(0, 6);

    res.json({
      ano,
      kpis: {
        total_produtos,
        total_forecasts,
        total_planos: planos.length,
        valor_total_invoice: totalInvoice,
        total_saida_caixa_prevista: totalSaida,
        faturamento_previsto: faturamentoPrevisto,
      },
      planos_ativos: planos,
      proximos_chegadas: proximosPlanos,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ====================================================
   INVENTORY SOURCES (leitura + manual)
==================================================== */

router.get("/inventory-sources", requireSupply, async (req, res) => {
  try {
    const { part_number } = req.query;
    let sql = `
      SELECT s.*, COUNT(a.id) AS total_alocacoes,
             COALESCE(SUM(a.quantidade_alocada), 0) AS quantidade_alocada_total
      FROM supply_inventory_sources s
      LEFT JOIN supply_inventory_allocations a ON a.source_id = s.id AND a.status = 'ativo'
      WHERE s.status_fisico != 'cancelado'
    `;
    const params = [];
    if (part_number) { sql += " AND s.part_number = ?"; params.push(part_number); }
    sql += " GROUP BY s.id ORDER BY s.data_prevista_disponibilidade, s.source_type";
    const rows = await queryAsync(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/inventory-sources", requireSupply, async (req, res) => {
  try {
    const {
      part_number, descricao, source_type, source_reference_id, source_reference_label,
      purchase_plan_id, quantidade_total, quantidade_disponivel,
      data_prevista_disponibilidade, status_fisico, origem_dado, observacao,
    } = req.body;

    if (!part_number || !source_type) return res.status(400).json({ error: "part_number e source_type obrigatórios" });

    const result = await queryAsync(`
      INSERT INTO supply_inventory_sources
        (part_number, descricao, source_type, source_reference_id, source_reference_label,
         purchase_plan_id, quantidade_total, quantidade_disponivel,
         data_prevista_disponibilidade, status_fisico, origem_dado, observacao)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    `, [
      part_number, descricao ?? null, source_type,
      source_reference_id ?? null, source_reference_label ?? null,
      purchase_plan_id ?? null, quantidade_total ?? 0, quantidade_disponivel ?? 0,
      data_prevista_disponibilidade ?? null, status_fisico ?? "planejado",
      origem_dado ?? "manual", observacao ?? null,
    ]);

    const row = await queryAsync("SELECT * FROM supply_inventory_sources WHERE id = ?", [result.insertId]);
    res.status(201).json(row[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ====================================================
   IMPORT PLANILHA SUPPLY
==================================================== */

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

const STATUS_IMPORT_MAP = {
  "DELIVERED":   "recebido",
  "SHIPPED":     "embarcado",
  "FIRM ORDER":  "firme",
  "FORECAST":    "planejado",
  "STAND BY":    "planejado",
};

const MONTH_NAME_MAP = {
  JANUARY: 1, FEBRUARY: 2, MARCH: 3, APRIL: 4, MAY: 5, JUNE: 6,
  JULY: 7, AUGUST: 8, SEPTEMBER: 9, OCTOBER: 10, NOVEMBER: 11, DECEMBER: 12,
};

function xlDateToStr(n) {
  if (!n || typeof n !== "number") return null;
  return new Date((n - 25569) * 86400 * 1000).toISOString().slice(0, 10);
}

function parseMesFromRef(monthRef) {
  const word = String(monthRef || "").trim().split(/\s+/)[0].toUpperCase();
  return MONTH_NAME_MAP[word] || null;
}

router.post("/import", requireSupply, upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Arquivo não enviado" });

  const summary = { produtos: 0, planos: 0, itens_plano: 0, forecast_itens: 0, cashflow_eventos: 0, avisos: [] };

  try {
    const wb = XLSX.read(req.file.buffer, { type: "buffer" });

    // ── 1. Parse aba "Forecast 2026" ──────────────────────────────────────────
    const wsForecast = wb.Sheets["Forecast 2026"];
    if (!wsForecast) return res.status(400).json({ error: 'Aba "Forecast 2026" não encontrada na planilha' });

    const rowsForecast = XLSX.utils.sheet_to_json(wsForecast, { header: 1, defval: "" });
    // header: 0=PART NUMBER, 1=DESCRIPTION, 2=MONTH REF, 3=QUARTER, 4=STATUS,
    //         5=DOC REFERENCE, 6=SCHEDULED QTY, 7=ORDER DATE, 8=LEAD TIME,
    //         9=READY TO COLLECT, 10=ETD, 11=ETA, 12=WAREHOUSE
    const dataRows = rowsForecast.slice(1).filter(r => r[0] && r[5]);

    // ── 1a. Upsert produtos ───────────────────────────────────────────────────
    const produtosSeen = new Map();
    for (const r of dataRows) {
      const pn = String(r[0]).trim();
      if (!produtosSeen.has(pn)) produtosSeen.set(pn, String(r[1]).trim());
    }
    for (const [pn, desc] of produtosSeen) {
      await queryAsync(
        `INSERT INTO supply_product_configs (part_number, descricao_apac)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE descricao_apac = IF(descricao_apac IS NULL OR descricao_apac = '', VALUES(descricao_apac), descricao_apac)`,
        [pn, desc]
      );
      summary.produtos++;
    }

    // ── 1b. Cria planos de compra ─────────────────────────────────────────────
    const planosMeta = new Map(); // referencia → { meta, itens[] }
    for (const r of dataRows) {
      const ref = String(r[5]).trim();
      if (!planosMeta.has(ref)) {
        planosMeta.set(ref, {
          referencia: ref,
          status: STATUS_IMPORT_MAP[String(r[4]).trim()] || "planejado",
          data_pedido:            xlDateToStr(r[7]),
          data_prontidao_prevista: xlDateToStr(r[9]),
          data_etd_prevista:      xlDateToStr(r[10]),
          data_eta_prevista:      xlDateToStr(r[11]),
          data_armazem_prevista:  xlDateToStr(r[12]),
          itens: [],
        });
      }
      planosMeta.get(ref).itens.push({
        part_number: String(r[0]).trim(),
        quantidade: Number(r[6]) || 0,
      });
    }

    const planoIdMap = new Map(); // referencia → id
    for (const [ref, meta] of planosMeta) {
      const existing = await queryAsync(
        "SELECT id FROM supply_purchase_plans WHERE referencia = ?", [ref]
      );
      let planId;
      if (existing.length > 0) {
        planId = existing[0].id;
        summary.avisos.push(`Plano ${ref} já existe — ignorado`);
      } else {
        const result = await queryAsync(
          `INSERT INTO supply_purchase_plans
             (referencia, status, data_pedido, data_prontidao_prevista,
              data_etd_prevista, data_eta_prevista, data_armazem_prevista, created_by)
           VALUES (?,?,?,?,?,?,?,?)`,
          [ref, meta.status, meta.data_pedido, meta.data_prontidao_prevista,
           meta.data_etd_prevista, meta.data_eta_prevista, meta.data_armazem_prevista,
           req.user?.id_user || null]
        );
        planId = result.insertId;
        summary.planos++;

        for (const item of meta.itens) {
          await queryAsync(
            `INSERT IGNORE INTO supply_purchase_plan_items (purchase_plan_id, part_number, quantidade) VALUES (?,?,?)`,
            [planId, item.part_number, item.quantidade]
          );
          summary.itens_plano++;
        }
      }
      planoIdMap.set(ref, planId);
    }

    // ── 1c. Forecast header + items ───────────────────────────────────────────
    const ANO = 2026;
    let forecastId;
    const existingFH = await queryAsync(
      "SELECT id FROM supply_forecast_headers WHERE ano = ? AND nome LIKE 'Forecast 2026%' LIMIT 1",
      [ANO]
    );
    if (existingFH.length > 0) {
      forecastId = existingFH[0].id;
    } else {
      const fhRes = await queryAsync(
        `INSERT INTO supply_forecast_headers (nome, ano, status, created_by) VALUES (?,?,'rascunho',?)`,
        ["Forecast 2026", ANO, req.user?.id_user || null]
      );
      forecastId = fhRes.insertId;
    }

    // Agrega quantidades por part_number + mês
    const forecastAgg = new Map();
    for (const r of dataRows) {
      const pn = String(r[0]).trim();
      const mes = parseMesFromRef(r[2]);
      if (!mes) continue;
      const key = `${pn}_${mes}`;
      if (!forecastAgg.has(key)) forecastAgg.set(key, { part_number: pn, mes, quantidade: 0 });
      forecastAgg.get(key).quantidade += Number(r[6]) || 0;
    }

    for (const { part_number, mes, quantidade } of forecastAgg.values()) {
      await queryAsync(
        `INSERT INTO supply_forecast_items (forecast_id, part_number, mes, ano, quantidade_prevista)
         VALUES (?,?,?,?,?)
         ON DUPLICATE KEY UPDATE quantidade_prevista = VALUES(quantidade_prevista)`,
        [forecastId, part_number, mes, ANO, quantidade]
      );
      summary.forecast_itens++;
    }

    // ── 2. Parse aba "Forecast 2026 (Custos)" → cashflow ─────────────────────
    const wsCustos = wb.Sheets["Forecast 2026 (Custos)"];
    if (wsCustos) {
      const rowsCustos = XLSX.utils.sheet_to_json(wsCustos, { header: 1, defval: "" });
      // header: 0=MONTH REF, 1=STATUS, 2=DOC REF, 3=DATE ORDER,
      //         4=REPASSE 28%, 5=FOB USD, 6=FOB BRL,
      //         7=PAYMENT 30%, 8=DATE 30%, 9=PAYMENT 70%, 10=DATE 70%,
      //         11=CUSTOMS, 12=DATE CUSTOMS

      for (const r of rowsCustos.slice(1)) {
        const ref = String(r[2] || "").trim();
        const planId = planoIdMap.get(ref);
        if (!planId) continue;

        const fobUsd = Number(r[5]) || 0;
        const fobBrl = Number(r[6]) || 0;
        const p30    = Number(r[7]) || 0;
        const d30    = xlDateToStr(r[8]);
        const p70    = Number(r[9]) || 0;
        const d70    = xlDateToStr(r[10]);
        const pNac   = Number(r[11]) || 0;
        const dNac   = xlDateToStr(r[12]);
        const mesRef = String(r[0]).trim();

        // Acumula FOB no plano (pode ter múltiplas parcelas por plano)
        if (fobUsd > 0 || fobBrl > 0) {
          await queryAsync(
            `UPDATE supply_purchase_plans
             SET valor_fob_usd     = COALESCE(valor_fob_usd, 0) + ?,
                 valor_invoice_brl = COALESCE(valor_invoice_brl, 0) + ?
             WHERE id = ?`,
            [fobUsd, fobBrl, planId]
          );
        }

        const baseDesc = mesRef ? ` (${mesRef})` : "";
        const eventos = [
          p30 > 0 && d30 ? { tipo: "entrada_fornecedor", valor: p30, data: d30, desc: `Entrada 30%${baseDesc}` } : null,
          p70 > 0 && d70 ? { tipo: "saldo_fornecedor",   valor: p70, data: d70, desc: `Saldo 70%${baseDesc}` }   : null,
          pNac > 0 && dNac ? { tipo: "nacionalizacao",   valor: pNac, data: dNac, desc: `Nacionalização${baseDesc}` } : null,
        ].filter(Boolean);

        for (const ev of eventos) {
          await queryAsync(
            `INSERT INTO supply_cashflow_events
               (purchase_plan_id, tipo_evento, descricao, valor_brl, data_prevista, status)
             VALUES (?,?,?,?,?,'pendente')`,
            [planId, ev.tipo, ev.desc, ev.valor, ev.data]
          );
          summary.cashflow_eventos++;
        }
      }
    }

    res.json({ ok: true, summary });
  } catch (err) {
    console.error("Supply import error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function ultimoDiaMes(ano, mes) {
  return new Date(ano, mes, 0).toISOString().split("T")[0]; // mes é 1-based → new Date(ano, mes, 0) = último dia
}

// ── Metas de Vendas ───────────────────────────────────────────────────────────

// GET /api/supply/metas/:ano
router.get("/metas/:ano", async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);

    const [[meta]] = await db.promise().query(
      "SELECT * FROM supply_metas WHERE ano = ?",
      [ano]
    );

    const [mensais] = await db.promise().query(
      `SELECT smm.mes, smm.meta_mes
       FROM supply_metas_mensais smm
       JOIN supply_metas sm ON sm.id = smm.meta_id
       WHERE sm.ano = ?`,
      [ano]
    );

    const [[faturadoRow]] = await db.promise().query(
      `SELECT COALESCE(SUM(receita_bruta), 0) AS faturado
       FROM executive_faturamento_linhas
       WHERE ambiente = 'PRD'
         AND filial = 'Teison Brasil Ltda - SC'
         AND YEAR(data_emissao) = ?`,
      [ano]
    );

    const [faturadoPorMes] = await db.promise().query(
      `SELECT MONTH(data_emissao) AS mes, COALESCE(SUM(receita_bruta), 0) AS faturado
       FROM executive_faturamento_linhas
       WHERE ambiente = 'PRD'
         AND filial = 'Teison Brasil Ltda - SC'
         AND YEAR(data_emissao) = ?
       GROUP BY MONTH(data_emissao)`,
      [ano]
    );

    const metaAnual = meta ? Number(meta.meta_anual) : 0;
    const faturado = Number(faturadoRow?.faturado ?? 0);

    const mesesMap = {};
    for (const m of mensais) mesesMap[m.mes] = Number(m.meta_mes);

    const faturadoMesMap = {};
    for (const r of faturadoPorMes) faturadoMesMap[r.mes] = Number(r.faturado);

    const meses = Array.from({ length: 12 }, (_, i) => ({
      mes: i + 1,
      meta_mes: mesesMap[i + 1] ?? 0,
      faturado_mes: faturadoMesMap[i + 1] ?? 0,
    }));

    res.json({
      ano,
      meta_anual: metaAnual,
      faturado_real: faturado,
      falta: Math.max(0, metaAnual - faturado),
      meses,
    });
  } catch (err) {
    console.error("GET /metas/:ano error:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/supply/metas/:ano  { meta_anual }
router.post("/metas/:ano", async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    const { meta_anual } = req.body;
    if (meta_anual == null) return res.status(400).json({ error: "meta_anual obrigatório" });

    await db.promise().query(
      `INSERT INTO supply_metas (ano, meta_anual, criado_por)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE meta_anual = VALUES(meta_anual), atualizado_em = NOW()`,
      [ano, Number(meta_anual), req.user?.email ?? null]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error("POST /metas/:ano error:", err);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/supply/metas/:ano/mensais  { meses: [{mes, meta_mes}, ...] }
router.put("/metas/:ano/mensais", async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    const { meses } = req.body;
    if (!Array.isArray(meses)) return res.status(400).json({ error: "meses deve ser array" });

    const [[meta]] = await db.promise().query(
      "SELECT id FROM supply_metas WHERE ano = ?",
      [ano]
    );
    if (!meta) return res.status(404).json({ error: "Meta anual não encontrada para este ano" });

    const values = meses.map((m) => [meta.id, parseInt(m.mes, 10), Number(m.meta_mes ?? 0)]);
    await db.promise().query(
      `INSERT INTO supply_metas_mensais (meta_id, mes, meta_mes)
       VALUES ?
       ON DUPLICATE KEY UPDATE meta_mes = VALUES(meta_mes)`,
      [values]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error("PUT /metas/:ano/mensais error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── Plano de Vendas (quebra-cabeça de produtos por mês) ───────────────────────

// GET /api/supply/plano-vendas/:ano/:mes/disponiveis
// Retorna TODOS os produtos parametrizados com estoque, colchão, porto seco e qtd planejada do mês.
// Regras de disponibilidade:
//   em_estoque  → disponível = qtd - estoque_seguranca (mínimo 0)
//   porto_seco  → só conta se restam >= 10 dias para fim do mês
//   sem estoque → só pode alocar se o 1º dia do mês está a >= 90 dias de hoje
router.get("/plano-vendas/:ano/:mes/disponiveis", async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    const mes = parseInt(req.params.mes, 10);

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const limite = ultimoDiaMes(ano, mes);
    const diasRestantesMes = Math.ceil((new Date(limite) - hoje) / (1000 * 60 * 60 * 24));
    const portoSecoPermitido = diasRestantesMes >= 10;
    const semEstoquePermitido = new Date(ano, mes - 1, 1) >= addDays(hoje, 90);

    const [rows] = await db.promise().query(
      `SELECT
         spc.part_number,
         COALESCE(p.descricao, p.nome)                     AS descricao_latam,
         spc.descricao_apac,
         spc.preco_venda_base                              AS preco_unitario,
         spc.lead_time_total_dias                          AS lead_time_dias,
         COALESCE(spc.estoque_seguranca, 0)                AS estoque_seguranca,
         1                                                 AS tem_config,
         -- Armazem: override manual ou soma SAP
         COALESCE(
           ov.qtd_armazem,
           SUM(CASE WHEN se.status_fisico = 'em_estoque' THEN se.quantidade ELSE 0 END)
         )                                                 AS qtd_armazem,
         COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco'          THEN se.quantidade ELSE 0 END), 0) AS qtd_porto_nacional,
         COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco_pendente' THEN se.quantidade ELSE 0 END), 0) AS qtd_porto_pendente,
         COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco'          THEN se.quantidade ELSE 0 END), 0) +
         COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco_pendente' THEN se.quantidade ELSE 0 END), 0) AS qtd_porto_seco,
         COALESCE(MAX(spi.quantidade), 0)                  AS quantidade_planejada,
         COALESCE((
           SELECT SUM(spi2.quantidade)
           FROM supply_plano_itens spi2
           WHERE spi2.part_number = spc.part_number
             AND spi2.ano = ?
             AND spi2.mes != ?
         ), 0)                                             AS planejado_outros_meses
       FROM supply_product_configs spc
       LEFT JOIN produtos p ON p.part_number = spc.part_number AND p.ativo = 1
       LEFT JOIN supply_estoque se           ON se.part_number = spc.part_number
       LEFT JOIN supply_estoque_override ov  ON ov.part_number = spc.part_number
       LEFT JOIN supply_plano_itens spi
         ON spi.part_number = spc.part_number AND spi.ano = ? AND spi.mes = ?
       WHERE spc.ativo = 1
       GROUP BY spc.part_number, p.descricao, p.nome, spc.id, spc.descricao_apac,
                spc.preco_venda_base, spc.lead_time_total_dias, spc.estoque_seguranca,
                ov.qtd_armazem
       ORDER BY COALESCE(p.descricao, p.nome, spc.descricao_apac, spc.part_number)`,
      [ano, mes, ano, mes]
    );

    const result = rows.map((r) => {
      const qtdArmazem = Number(r.qtd_armazem);
      const qtdPortoSeco = Number(r.qtd_porto_seco);
      const estoqueSeguranca = Number(r.estoque_seguranca ?? 0);
      const temEstoqueFisico = qtdArmazem > 0 || qtdPortoSeco > 0;

      const dispArmazem = Math.max(0, qtdArmazem - estoqueSeguranca);
      const dispPortoSeco = portoSecoPermitido ? qtdPortoSeco : 0;
      const quantidade_disponivel = dispArmazem + dispPortoSeco;

      let motivo_bloqueio = null;
      if (!temEstoqueFisico && !semEstoquePermitido) {
        motivo_bloqueio = "sem_estoque";
      } else if (qtdPortoSeco > 0 && !portoSecoPermitido && dispArmazem === 0) {
        motivo_bloqueio = "porto_seco_sem_tempo";
      }

      return {
        part_number: r.part_number,
        descricao_latam: r.descricao_latam,
        descricao_apac: r.descricao_apac,
        preco_unitario: Number(r.preco_unitario ?? 0),
        lead_time_dias: Number(r.lead_time_dias ?? 0),
        estoque_seguranca: estoqueSeguranca,
        tem_config: !!r.tem_config,
        qtd_armazem: qtdArmazem,
        planejado_outros_meses: Number(r.planejado_outros_meses ?? 0),
        qtd_porto_nacional: Number(r.qtd_porto_nacional),
        qtd_porto_pendente: Number(r.qtd_porto_pendente),
        qtd_porto_seco: qtdPortoSeco,
        porto_seco_bloqueado: qtdPortoSeco > 0 && !portoSecoPermitido,
        sem_estoque: !temEstoqueFisico,
        sem_estoque_bloqueado: !temEstoqueFisico && !semEstoquePermitido,
        quantidade_disponivel,
        motivo_bloqueio,
        dias_restantes_mes: diasRestantesMes,
        quantidade_planejada: Number(r.quantidade_planejada ?? 0),
      };
    });

    res.json(result);
  } catch (err) {
    console.error("GET /plano-vendas/disponiveis error:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supply/plano-vendas/:ano/:mes
router.get("/plano-vendas/:ano/:mes", async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    const mes = parseInt(req.params.mes, 10);

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const limite = ultimoDiaMes(ano, mes);
    const diasRestantesMes = Math.ceil((new Date(limite) - hoje) / (1000 * 60 * 60 * 24));
    const portoSecoPermitido = diasRestantesMes >= 10;
    const semEstoquePermitido = new Date(ano, mes - 1, 1) >= addDays(hoje, 90);

    const [itens] = await db.promise().query(
      `SELECT spi.part_number, spi.quantidade, pc.descricao, pc.descricao_apac,
              pc.preco_venda_base     AS preco_unitario,
              pc.lead_time_total_dias AS lead_time_dias,
              pc.estoque_seguranca,
              COALESCE(SUM(CASE WHEN se.status_fisico = 'em_estoque' THEN se.quantidade ELSE 0 END), 0) AS qtd_armazem,
              COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco' THEN se.quantidade ELSE 0 END), 0) AS qtd_porto_seco
       FROM supply_plano_itens spi
       LEFT JOIN supply_product_configs pc ON pc.part_number = spi.part_number
       LEFT JOIN supply_estoque se ON se.part_number = spi.part_number
       WHERE spi.ano = ? AND spi.mes = ?
       GROUP BY spi.part_number, spi.quantidade, pc.descricao, pc.descricao_apac, pc.preco_venda_base, pc.lead_time_total_dias, pc.estoque_seguranca`,
      [ano, mes]
    );

    const itensComDisp = itens.map((item) => {
      const qtdArmazem = Number(item.qtd_armazem);
      const qtdPortoSeco = Number(item.qtd_porto_seco);
      const estoqueSeguranca = Number(item.estoque_seguranca ?? 0);
      const temEstoqueFisico = qtdArmazem > 0 || qtdPortoSeco > 0;
      const dispArmazem = Math.max(0, qtdArmazem - estoqueSeguranca);
      const dispPortoSeco = portoSecoPermitido ? qtdPortoSeco : 0;
      const quantidade_disponivel = dispArmazem + dispPortoSeco;

      let motivo_bloqueio = null;
      if (!temEstoqueFisico && !semEstoquePermitido) {
        motivo_bloqueio = "sem_estoque";
      } else if (qtdPortoSeco > 0 && !portoSecoPermitido && dispArmazem === 0) {
        motivo_bloqueio = "porto_seco_sem_tempo";
      }

      return {
        ...item,
        qtd_armazem: qtdArmazem,
        qtd_porto_seco: qtdPortoSeco,
        estoque_seguranca: estoqueSeguranca,
        sem_estoque: !temEstoqueFisico,
        porto_seco_bloqueado: qtdPortoSeco > 0 && !portoSecoPermitido,
        quantidade_disponivel,
        motivo_bloqueio,
      };
    });

    const total_valor = itensComDisp.reduce(
      (s, i) => s + Number(i.quantidade) * Number(i.preco_unitario ?? 0),
      0
    );

    res.json({ ano, mes, itens: itensComDisp, total_valor });
  } catch (err) {
    console.error("GET /plano-vendas/:ano/:mes error:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/supply/plano-vendas/:ano/:mes  { part_number, quantidade }
router.post("/plano-vendas/:ano/:mes", async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    const mes = parseInt(req.params.mes, 10);
    const { part_number, quantidade } = req.body;
    if (!part_number || quantidade == null) return res.status(400).json({ error: "part_number e quantidade obrigatórios" });

    await db.promise().query(
      `INSERT INTO supply_plano_itens (ano, mes, part_number, quantidade)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE quantidade = VALUES(quantidade), atualizado_em = NOW()`,
      [ano, mes, part_number, parseInt(quantidade, 10)]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error("POST /plano-vendas/:ano/:mes error:", err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/supply/plano-vendas/:ano/:mes/:part_number
router.delete("/plano-vendas/:ano/:mes/:part_number", async (req, res) => {
  try {
    const { ano, mes, part_number } = req.params;
    await db.promise().query(
      "DELETE FROM supply_plano_itens WHERE ano = ? AND mes = ? AND part_number = ?",
      [parseInt(ano, 10), parseInt(mes, 10), part_number]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("DELETE /plano-vendas error:", err);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/supply/plano-vendas/:ano/:mes/bulk  { itens: [{part_number, quantidade}, ...] }
// Substitui todo o mix do mês de uma vez (deleta e reinserere)
router.put("/plano-vendas/:ano/:mes/bulk", async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    const mes = parseInt(req.params.mes, 10);
    const { itens } = req.body;
    if (!Array.isArray(itens)) return res.status(400).json({ error: "itens deve ser array" });

    const conn = db.promise();
    await conn.query(
      "DELETE FROM supply_plano_itens WHERE ano = ? AND mes = ?",
      [ano, mes]
    );

    const toInsert = itens.filter((i) => parseInt(i.quantidade, 10) > 0);
    if (toInsert.length > 0) {
      await conn.query(
        "INSERT INTO supply_plano_itens (ano, mes, part_number, quantidade) VALUES ?",
        [toInsert.map((i) => [ano, mes, i.part_number, parseInt(i.quantidade, 10)])]
      );
    }

    res.json({ ok: true });
  } catch (err) {
    console.error("PUT /plano-vendas/bulk error:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supply/plano-vendas/:ano/compras-necessarias
// Retorna itens onde planejado > disponível por mês, com prazo_limite_pedido
router.get("/plano-vendas/:ano/compras-necessarias", async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);

    const [plano] = await db.promise().query(
      `SELECT spi.mes, spi.part_number, spi.quantidade AS planejado,
              pc.descricao,
              pc.preco_venda_base     AS preco_unitario,
              pc.lead_time_total_dias AS lead_time_dias
       FROM supply_plano_itens spi
       LEFT JOIN supply_product_configs pc ON pc.part_number = spi.part_number
       WHERE spi.ano = ?
       ORDER BY spi.mes, spi.part_number`,
      [ano]
    );

    if (plano.length === 0) return res.json([]);

    // Para cada mês distinto, buscar disponibilidade
    const mesesDistintos = [...new Set(plano.map((r) => r.mes))];
    const dispPorMes = {};

    await Promise.all(
      mesesDistintos.map(async (mes) => {
        const [rows] = await db.promise().query(
          `SELECT se.part_number,
                  COALESCE(SUM(se.quantidade), 0) AS disponivel
           FROM supply_estoque se
           GROUP BY se.part_number`
        );
        dispPorMes[mes] = Object.fromEntries(rows.map((r) => [r.part_number, Number(r.disponivel)]));
      })
    );

    const necessidades = plano
      .map((item) => {
        const disponivel = dispPorMes[item.mes]?.[item.part_number] ?? 0;
        const deficit = Number(item.planejado) - disponivel;
        if (deficit <= 0) return null;

        // prazo_limite_pedido = 1º dia do mês - lead_time_dias
        const primeiroDia = new Date(ano, item.mes - 1, 1);
        primeiroDia.setDate(primeiroDia.getDate() - Number(item.lead_time_dias ?? 0));
        const prazo_limite_pedido = primeiroDia.toISOString().split("T")[0];

        return {
          mes: item.mes,
          part_number: item.part_number,
          descricao: item.descricao,
          planejado: Number(item.planejado),
          disponivel,
          deficit,
          preco_unitario: Number(item.preco_unitario ?? 0),
          valor_compra: deficit * Number(item.preco_unitario ?? 0),
          lead_time_dias: Number(item.lead_time_dias ?? 0),
          prazo_limite_pedido,
        };
      })
      .filter(Boolean);

    res.json(necessidades);
  } catch (err) {
    console.error("GET /plano-vendas/compras-necessarias error:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supply/total-planejado/:ano
// Soma do mix de todos os meses do ano (path separado para evitar conflito com /:ano/:mes)
router.get("/total-planejado/:ano", requireSupply, async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    const [[row]] = await db.promise().query(
      `SELECT COALESCE(SUM(spi.quantidade * COALESCE(spc.preco_venda_base, 0)), 0) AS total
       FROM supply_plano_itens spi
       LEFT JOIN supply_product_configs spc ON spc.part_number = spi.part_number
       WHERE spi.ano = ?`, [ano]
    );
    res.json({ ano, total_planejado: Number(row.total) });
  } catch (err) {
    console.error("GET /total-planejado/:ano error:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supply/plano-vendas/:ano/:mes/realizado
// Produtos efetivamente vendidos num mês passado (fonte: executive_faturamento_linhas)
router.get("/plano-vendas/:ano/:mes/realizado", requireSupply, async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    const mes = parseInt(req.params.mes, 10);

    const [rows] = await db.promise().query(
      `SELECT
         efl.part_number,
         COALESCE(p.descricao, p.nome, spc.descricao_apac, efl.part_number) AS descricao_latam,
         COALESCE(spc.descricao_apac, efl.descricao)                        AS descricao_apac,
         SUM(efl.quantidade)                                                 AS quantidade_vendida,
         COALESCE(spc.preco_venda_base, AVG(efl.valor_unitario))            AS preco_unitario,
         SUM(efl.receita_bruta)                                             AS receita_total
       FROM executive_faturamento_linhas efl
       LEFT JOIN supply_product_configs spc ON spc.part_number = efl.part_number AND spc.ativo = 1
       LEFT JOIN produtos p ON p.part_number = efl.part_number AND p.ativo = 1
       WHERE efl.ambiente = 'PRD'
         AND efl.filial = 'Teison Brasil Ltda - SC'
         AND YEAR(efl.data_emissao)  = ?
         AND MONTH(efl.data_emissao) = ?
         AND efl.part_number IS NOT NULL
         AND efl.part_number != ''
         AND efl.quantidade > 0
       GROUP BY efl.part_number, p.descricao, p.nome, spc.descricao_apac, efl.descricao, spc.preco_venda_base
       ORDER BY SUM(efl.receita_bruta) DESC`,
      [ano, mes]
    );

    const itens = rows.map((r) => ({
      part_number:       r.part_number,
      descricao_latam:   r.descricao_latam,
      descricao_apac:    r.descricao_apac,
      quantidade_vendida: Number(r.quantidade_vendida),
      preco_unitario:    Number(r.preco_unitario ?? 0),
      receita_total:     Number(r.receita_total ?? 0),
    }));

    res.json({
      ano,
      mes,
      itens,
      total_valor: itens.reduce((s, i) => s + i.receita_total, 0),
    });
  } catch (err) {
    console.error("GET /plano-vendas/:ano/:mes/realizado error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── Pack Nacionalizar ─────────────────────────────────────────────────────────
// Itens do plano que excedem (armazém disponível + nacional).
// Esse excesso precisa de nacionalização para ser entregue no mês.

function buildPackNacionalQuery(anoParam, mesParam) {
  const whereMes = mesParam ? "AND spi.mes = ?" : "";
  const params   = mesParam ? [anoParam, mesParam] : [anoParam];
  return {
    sql: `
      SELECT
        spi.mes,
        spi.part_number,
        COALESCE(p.descricao, p.nome, spc.descricao_apac, spi.part_number) AS descricao,
        spi.quantidade                                                      AS planejado,
        COALESCE(SUM(CASE WHEN se.status_fisico = 'em_estoque'          THEN se.quantidade ELSE 0 END), 0) AS qtd_armazem_sap,
        ov.qtd_armazem                                                      AS qtd_armazem_manual,
        COALESCE(spc.estoque_seguranca, 0)                                  AS estoque_seguranca,
        COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco'          THEN se.quantidade ELSE 0 END), 0) AS qtd_nacional,
        COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco_pendente' THEN se.quantidade ELSE 0 END), 0) AS qtd_p_nac,
        spc.preco_venda_base AS preco_unitario
      FROM supply_plano_itens spi
      LEFT JOIN supply_product_configs spc ON spc.part_number = spi.part_number AND spc.ativo = 1
      LEFT JOIN produtos p                 ON p.part_number   = spi.part_number AND p.ativo  = 1
      LEFT JOIN supply_estoque se          ON se.part_number  = spi.part_number
      LEFT JOIN supply_estoque_override ov ON ov.part_number  = spi.part_number
      WHERE spi.ano = ? ${whereMes}
      GROUP BY spi.mes, spi.part_number, spi.quantidade, p.descricao, p.nome,
               spc.descricao_apac, ov.qtd_armazem, spc.estoque_seguranca, spc.preco_venda_base
      ORDER BY spi.mes, COALESCE(p.descricao, p.nome, spi.part_number)
    `,
    params,
  };
}

function mapPackNacional(rows) {
  return rows
    .map((r) => {
      const planejado      = Number(r.planejado);
      const qtdArmazemSap  = Number(r.qtd_armazem_sap ?? 0);
      const qtdArmazem     = r.qtd_armazem_manual != null ? Number(r.qtd_armazem_manual) : qtdArmazemSap;
      const estoqueSeguranca = Number(r.estoque_seguranca ?? 0);
      const qtdArmazemDisp = Math.max(0, qtdArmazem - estoqueSeguranca);
      const qtdNacional    = Number(r.qtd_nacional ?? 0);
      const qtdPNac        = Number(r.qtd_p_nac ?? 0);
      const livreTotal     = qtdArmazemDisp + qtdNacional;
      const precisaNac     = Math.max(0, planejado - livreTotal);
      if (precisaNac <= 0) return null;
      return {
        mes:                   r.mes,
        part_number:           r.part_number,
        descricao:             r.descricao,
        planejado,
        disponivel_livre:      livreTotal,
        qtd_p_nac:             qtdPNac,
        precisa_nacionalizar:  precisaNac,
        coberto_p_nac:         Math.min(precisaNac, qtdPNac),
        deficit_sem_cobertura: Math.max(0, precisaNac - qtdPNac),
        preco_unitario:        Number(r.preco_unitario ?? 0),
        valor_total:           precisaNac * Number(r.preco_unitario ?? 0),
        tag:                   "Nacionalizar",
      };
    })
    .filter(Boolean);
}

// GET /api/supply/pack-comprar/:ano/:mes  e  /pack-comprar/:ano
// Itens do plano sem cobertura nenhuma (armazem + nacional + p/nac < planejado)
// → precisa ser comprado
router.get("/pack-comprar/:ano/:mes", requireSupply, async (req, res) => {
  try {
    const { sql, params } = buildPackNacionalQuery(
      parseInt(req.params.ano, 10),
      parseInt(req.params.mes, 10)
    );
    const [rows] = await db.promise().query(sql, params);
    res.json(mapPackComprar(rows));
  } catch (err) {
    console.error("GET /pack-comprar/:ano/:mes error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/pack-comprar/:ano", requireSupply, async (req, res) => {
  try {
    const { sql, params } = buildPackNacionalQuery(parseInt(req.params.ano, 10), null);
    const [rows] = await db.promise().query(sql, params);
    res.json(mapPackComprar(rows));
  } catch (err) {
    console.error("GET /pack-comprar/:ano error:", err);
    res.status(500).json({ error: err.message });
  }
});

function mapPackComprar(rows) {
  return rows
    .map((r) => {
      const planejado       = Number(r.planejado);
      const qtdArmazem      = r.qtd_armazem_manual != null ? Number(r.qtd_armazem_manual) : Number(r.qtd_armazem_sap ?? 0);
      const qtdArmazemDisp  = Math.max(0, qtdArmazem - Number(r.estoque_seguranca ?? 0));
      const qtdNacional     = Number(r.qtd_nacional ?? 0);
      const qtdPNac         = Number(r.qtd_p_nac ?? 0);
      const totalDisponivel = qtdArmazemDisp + qtdNacional + qtdPNac;
      const precisaComprar  = Math.max(0, planejado - totalDisponivel);
      if (precisaComprar <= 0) return null;
      return {
        mes:              r.mes,
        part_number:      r.part_number,
        descricao:        r.descricao,
        planejado,
        total_disponivel: totalDisponivel,
        precisa_comprar:  precisaComprar,
        preco_unitario:   Number(r.preco_unitario ?? 0),
        valor_total:      precisaComprar * Number(r.preco_unitario ?? 0),
        tag:              "Comprar",
      };
    })
    .filter(Boolean);
}

// GET /api/supply/pack-nacional/:ano/:mes  (mês específico)
// GET /api/supply/pack-nacional/:ano         (todos os meses do ano)
// Rotas separadas de /plano-vendas/:ano/:mes para evitar conflito de matching
router.get("/pack-nacional/:ano/:mes", requireSupply, async (req, res) => {
  try {
    const { sql, params } = buildPackNacionalQuery(
      parseInt(req.params.ano, 10),
      parseInt(req.params.mes, 10)
    );
    const [rows] = await db.promise().query(sql, params);
    res.json(mapPackNacional(rows));
  } catch (err) {
    console.error("GET /pack-nacional/:ano/:mes error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/pack-nacional/:ano", requireSupply, async (req, res) => {
  try {
    const { sql, params } = buildPackNacionalQuery(parseInt(req.params.ano, 10), null);
    const [rows] = await db.promise().query(sql, params);
    res.json(mapPackNacional(rows));
  } catch (err) {
    console.error("GET /pack-nacional/:ano error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── Estoque (visão + overrides manuais) ──────────────────────────────────────

// GET /api/supply/estoque
// Lista todos os produtos com qtd SAP e overrides manuais lado a lado
router.get("/estoque", requireSupply, async (req, res) => {
  try {
    const [rows] = await db.promise().query(`
      SELECT
        base.part_number,
        base.descricao_latam,
        spc.descricao_apac,
        COALESCE(SUM(CASE WHEN se.status_fisico = 'em_estoque'          THEN se.quantidade ELSE 0 END), 0) AS qtd_armazem_sap,
        COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco'           THEN se.quantidade ELSE 0 END), 0) AS qtd_porto_seco_sap,
        COALESCE(SUM(CASE WHEN se.status_fisico = 'porto_seco_pendente'  THEN se.quantidade ELSE 0 END), 0) AS qtd_porto_pendente_sap,
        MAX(se.sincronizado_em)  AS ultimo_sync_sap,
        ov.qtd_armazem           AS qtd_armazem_manual,
        ov.alterado_por,
        ov.alterado_em
      FROM (
        SELECT p.part_number, COALESCE(p.descricao, p.nome) AS descricao_latam
        FROM produtos p WHERE p.ativo = 1
        UNION
        SELECT spc2.part_number, NULL AS descricao_latam
        FROM supply_product_configs spc2
        WHERE spc2.ativo = 1
          AND NOT EXISTS (SELECT 1 FROM produtos p2 WHERE p2.part_number = spc2.part_number AND p2.ativo = 1)
      ) base
      LEFT JOIN supply_product_configs spc ON spc.part_number = base.part_number AND spc.ativo = 1
      LEFT JOIN supply_estoque se           ON se.part_number  = base.part_number
      LEFT JOIN supply_estoque_override ov  ON ov.part_number  = base.part_number
      GROUP BY base.part_number, base.descricao_latam, spc.descricao_apac,
               ov.qtd_armazem, ov.alterado_por, ov.alterado_em
      ORDER BY COALESCE(base.descricao_latam, spc.descricao_apac, base.part_number)
    `);

    res.json(rows.map((r) => {
      const sapArmazem = Number(r.qtd_armazem_sap);
      const manualArmazem = r.qtd_armazem_manual != null ? Number(r.qtd_armazem_manual) : null;
      return {
        part_number:            r.part_number,
        descricao_latam:        r.descricao_latam,
        descricao_apac:         r.descricao_apac,
        qtd_armazem_sap:        sapArmazem,
        qtd_porto_seco_sap:     Number(r.qtd_porto_seco_sap),
        qtd_porto_pendente_sap: Number(r.qtd_porto_pendente_sap),
        qtd_armazem_manual:     manualArmazem,
        qtd_armazem:            manualArmazem ?? sapArmazem,
        tem_override_armazem:   manualArmazem != null,
        alterado_por:           r.alterado_por ?? null,
        alterado_em:            r.alterado_em ?? null,
        ultimo_sync_sap:        r.ultimo_sync_sap ?? null,
      };
    }));
  } catch (err) {
    console.error("GET /supply/estoque error:", err);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/supply/estoque/:part_number
// { qtd_armazem: number|null }  — null = voltar ao SAP
router.put("/estoque/:part_number", requireSupply, async (req, res) => {
  try {
    const { part_number } = req.params;
    const { qtd_armazem } = req.body;
    const alterado_por = req.user?.email ?? req.user?.nome ?? null;
    const alterado_em  = new Date().toISOString().slice(0, 19).replace("T", " ");

    await db.promise().query(
      `INSERT INTO supply_estoque_override (part_number, qtd_armazem, alterado_por, alterado_em)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         qtd_armazem  = VALUES(qtd_armazem),
         alterado_por = VALUES(alterado_por),
         alterado_em  = VALUES(alterado_em)`,
      [part_number, qtd_armazem != null ? Number(qtd_armazem) : null, alterado_por, alterado_em]
    );

    res.json({ ok: true });
  } catch (err) {
    console.error("PUT /supply/estoque/:part_number error:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supply/acesso
// Retorna quais roles do supply o usuário atual tem.
// Flags: allowed=Vendas, can_comment=Comex, can_approve=Financeiro, can_edit=Comitê.
// TI e sem permissão configurada → acesso total (comportamento padrão aberto).
router.get("/acesso", verifyToken, async (req, res) => {
  try {
    // Apenas desenvolvedor tem bypass total
    if (req.user?.cargo === "desenvolvedor") {
      return res.json({ vendas: true, comex: true, financeiro: true, comite: true });
    }

    const userId = req.user?.id_user;
    const [[row]] = await db.promise().query(`
      SELECT
        COALESCE((SELECT allowed     FROM user_module_permissions WHERE id_user = ? AND module_key = 'supply_chain' LIMIT 1),
                 (SELECT cmp.allowed     FROM cargo_module_permissions cmp JOIN users u ON u.id_cargo = cmp.id_cargo WHERE u.id_user = ? AND cmp.module_key = 'supply_chain' LIMIT 1),
                 NULL) AS allowed,
        COALESCE((SELECT can_comment FROM user_module_permissions WHERE id_user = ? AND module_key = 'supply_chain' LIMIT 1),
                 (SELECT cmp.can_comment FROM cargo_module_permissions cmp JOIN users u ON u.id_cargo = cmp.id_cargo WHERE u.id_user = ? AND cmp.module_key = 'supply_chain' LIMIT 1),
                 0) AS can_comment,
        COALESCE((SELECT can_approve FROM user_module_permissions WHERE id_user = ? AND module_key = 'supply_chain' LIMIT 1),
                 (SELECT cmp.can_approve FROM cargo_module_permissions cmp JOIN users u ON u.id_cargo = cmp.id_cargo WHERE u.id_user = ? AND cmp.module_key = 'supply_chain' LIMIT 1),
                 0) AS can_approve,
        COALESCE((SELECT can_edit    FROM user_module_permissions WHERE id_user = ? AND module_key = 'supply_chain' LIMIT 1),
                 (SELECT cmp.can_edit    FROM cargo_module_permissions cmp JOIN users u ON u.id_cargo = cmp.id_cargo WHERE u.id_user = ? AND cmp.module_key = 'supply_chain' LIMIT 1),
                 0) AS can_edit
    `, [userId, userId, userId, userId, userId, userId, userId, userId]);

    // Sem regra configurada → sem acesso
    const semRegra = row?.allowed == null;
    if (semRegra) return res.json({ vendas: false, comex: false, financeiro: false, comite: false });

    // Acesso departamental: cada role acessa apenas o seu escopo.
    // Comitê (can_edit) é o único que acessa tudo.
    const ehComite = !!row.can_edit;
    res.json({
      vendas:     ehComite || !!row.allowed,
      comex:      ehComite || !!row.can_comment,
      financeiro: ehComite || !!row.can_approve,
      comite:     ehComite,
    });
  } catch (err) {
    console.error("GET /supply/acesso error:", err);
    // Em caso de erro, permite tudo para não bloquear acesso
    res.json({ vendas: true, comex: true, financeiro: true, comite: true });
  }
});

// ── Visão Financeiro ─────────────────────────────────────────────────────────

// GET /api/supply/financeiro/:ano
// Cashflow de pagamentos das POs confirmadas (firme em diante).
// Cruza com executive_contas_pagar via numero_nf LIKE 'TSJNXXXXX%' para
// mostrar o status real de pagamento do SAP.
router.get("/financeiro/:ano", requireSupply, async (req, res) => {
  try {
    const ano = parseInt(req.params.ano, 10);
    // 1. Buscar eventos de cashflow das POs confirmadas
    const [eventos] = await db.promise().query(
      `SELECT ce.id, ce.purchase_plan_id, ce.tipo_evento, ce.descricao,
              ce.percentual, ce.valor_brl, ce.data_prevista, ce.status,
              pp.referencia AS po_referencia, pp.descricao AS po_descricao, pp.status AS po_status
       FROM supply_cashflow_events ce
       JOIN supply_purchase_plans pp ON pp.id = ce.purchase_plan_id
       WHERE YEAR(ce.data_prevista) = ?
         AND ce.status != 'cancelado'
         AND pp.status IN ('firme','embarcado','em_transito','porto_seco','recebido')
       ORDER BY ce.data_prevista ASC`,
      [ano]
    );

    // 2. Agregar SAP por referência de PO (uma PO pode ter várias NFs)
    const refs = [...new Set(eventos.map(e => e.po_referencia).filter(Boolean))];
    const sapByRef = {};
    if (refs.length > 0) {
      const [sapRows] = await db.promise().query(
        `SELECT numero_nf, valor_documento, valor_pago, saldo_em_aberto
         FROM executive_contas_pagar
         WHERE ambiente = 'PRD'
           AND (${refs.map(() => "numero_nf COLLATE utf8mb4_general_ci LIKE ?").join(" OR ")})`,
        refs.map(r => `${r}%`)
      );
      // Acumular por referência
      for (const row of sapRows) {
        const ref = refs.find(r => row.numero_nf && row.numero_nf.startsWith(r));
        if (!ref) continue;
        if (!sapByRef[ref]) sapByRef[ref] = { total_pago: 0, total_saldo: 0 };
        sapByRef[ref].total_pago  += Number(row.valor_pago  ?? 0);
        sapByRef[ref].total_saldo += Number(row.saldo_em_aberto ?? 0);
      }
    }

    // 3. Lógica de pagamento por ordem cronológica dentro de cada PC.
    //    O SAP entrega o valor bruto pago (valor_pago da NF); nós aplicamos
    //    a inteligência: os eventos são cobertos na ordem em que vencem.
    //    Ex: pago R$ 500k → cobre entrada (R$ 200k) e parte do saldo.

    // Agrupar eventos por PC e ordenar por data_prevista
    const eventosByRef = {};
    for (const e of eventos) {
      if (!e.po_referencia) continue;
      if (!eventosByRef[e.po_referencia]) eventosByRef[e.po_referencia] = [];
      eventosByRef[e.po_referencia].push(e);
    }
    for (const ref of Object.keys(eventosByRef)) {
      eventosByRef[ref].sort(
        (a, b) => new Date(a.data_prevista) - new Date(b.data_prevista)
      );
    }

    // Verificar cumulativamente quais eventos estão cobertos pelo valor_pago SAP
    const pagosIds = new Set();
    for (const ref of Object.keys(eventosByRef)) {
      const sap = sapByRef[ref];
      if (!sap || sap.total_pago <= 0) continue;

      let acumulado = 0;
      for (const e of eventosByRef[ref]) {
        acumulado += Number(e.valor_brl ?? 0);
        // Tolerância de 3% para arredondamentos de câmbio
        if (sap.total_pago >= acumulado * 0.97) {
          pagosIds.add(e.id);
        } else {
          break; // A partir daqui não há cobertura
        }
      }
    }

    const result = eventos.map(e => ({
      ...e,
      sap_status: pagosIds.has(e.id) ? "pago_sap" : null,
    }));

    res.json(result);
  } catch (err) {
    console.error("GET /supply/financeiro/:ano error:", err);
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/supply/cashflow-events/:id/status  { status: 'pago' | 'pendente' }
router.patch("/cashflow-events/:id/status", requireSupply, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!["pago", "pendente"].includes(status)) {
      return res.status(400).json({ error: "status deve ser 'pago' ou 'pendente'" });
    }
    await db.promise().query(
      "UPDATE supply_cashflow_events SET status = ? WHERE id = ?",
      [status, id]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("PATCH /cashflow-events/:id/status error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── Visão Comitê ──────────────────────────────────────────────────────────────

// GET /api/supply/comite/:ano
// Receita / CMV / Margem por mês.
// Passado → SAP (executive_faturamento_linhas)
// Presente/Futuro → plano de vendas + custo médio das POs
router.get("/comite/:ano", requireSupply, async (req, res) => {
  try {
    const ano     = parseInt(req.params.ano, 10);
    const hoje    = new Date();
    const anoAtual = hoje.getFullYear();
    const mesAtual = hoje.getMonth() + 1;

    // Dados reais do SAP para o ano
    const [sapRows] = await db.promise().query(
      `SELECT MONTH(data_emissao) AS mes,
              COALESCE(SUM(receita_bruta),       0) AS receita,
              COALESCE(SUM(custo_total),          0) AS cmv,
              COALESCE(SUM(margem_contribuicao),  0) AS margem
       FROM executive_faturamento_linhas
       WHERE ambiente = 'PRD'
         AND filial   = 'Teison Brasil Ltda - SC'
         AND YEAR(data_emissao) = ?
       GROUP BY MONTH(data_emissao)`,
      [ano]
    );
    const sapMap = Object.fromEntries(sapRows.map(r => [r.mes, r]));

    // Custo médio por produto calculado das POs não canceladas
    const [custos] = await db.promise().query(
      `SELECT pi.part_number,
              SUM(pi.quantidade * (pi.custo_unitario_usd + pi.custo_frete_usd + pi.custo_nacionalizacao_usd) * pi.taxa_cambio)
              / NULLIF(SUM(pi.quantidade), 0) AS custo_medio_brl
       FROM supply_purchase_plan_items pi
       JOIN supply_purchase_plans pp ON pp.id = pi.purchase_plan_id
       WHERE pp.status != 'cancelado'
       GROUP BY pi.part_number`
    );
    const custoMap = Object.fromEntries(custos.map(r => [r.part_number, Number(r.custo_medio_brl ?? 0)]));

    // Meta anual (definida pelo comitê)
    const [[metaRow]] = await db.promise().query(
      `SELECT meta_anual FROM supply_metas WHERE ano = ?`, [ano]
    );
    const metaAnualComite = metaRow ? Number(metaRow.meta_anual) : 0;

    // Plano de produtos — mix × preço de venda + CMV estimado pelas POs
    const [plano] = await db.promise().query(
      `SELECT spi.mes, spi.part_number, spi.quantidade,
              COALESCE(spc.preco_venda_base, 0) AS preco_venda_base
       FROM supply_plano_itens spi
       LEFT JOIN supply_product_configs spc ON spc.part_number = spi.part_number
       WHERE spi.ano = ?`, [ano]
    );

    // Retorna AMBOS: planejado (mix do diretor) e realizado (SAP)
    const meses = Array.from({ length: 12 }, (_, i) => {
      const mes = i + 1;

      // Realizado: SAP
      const s = sapMap[mes];
      const recReal  = s ? Number(s.receita) : 0;
      const cmvReal  = s ? Number(s.cmv)     : 0;
      const margReal = s ? Number(s.margem)  : 0;

      // Planejado: mix de produtos × preço de venda + CMV estimado pelas POs
      const itensMes = plano.filter(p => p.mes === mes);
      const recPlan  = itensMes.reduce((acc, p) => acc + Number(p.quantidade) * Number(p.preco_venda_base), 0);
      const cmvPlan  = itensMes.reduce((acc, p) => acc + Number(p.quantidade) * (custoMap[p.part_number] ?? 0), 0);
      const margPlan = recPlan - cmvPlan;

      return {
        mes,
        realizado: { receita: recReal, cmv: cmvReal,  margem: margReal,
          margem_pct: recReal > 0 ? (margReal / recReal) * 100 : 0 },
        planejado: { receita: recPlan, cmv: cmvPlan,  margem: margPlan,
          margem_pct: recPlan > 0 ? (margPlan / recPlan) * 100 : 0 },
      };
    });

    function somarTotais(campo) {
      const t = meses.reduce((acc, m) => ({
        receita: acc.receita + m[campo].receita,
        cmv:     acc.cmv     + m[campo].cmv,
        margem:  acc.margem  + m[campo].margem,
      }), { receita: 0, cmv: 0, margem: 0 });
      return { ...t, margem_pct: t.receita > 0 ? (t.margem / t.receita) * 100 : 0 };
    }

    const totalRealizado = somarTotais("realizado");
    const totalPlanejado = somarTotais("planejado");

    // Receita planejada total = meta_anual (target do comitê, não a soma do mix)
    if (metaAnualComite > 0) {
      totalPlanejado.receita    = metaAnualComite;
      totalPlanejado.margem     = metaAnualComite - totalPlanejado.cmv;
      totalPlanejado.margem_pct = metaAnualComite > 0 ? (totalPlanejado.margem / metaAnualComite) * 100 : 0;
    }

    res.json({
      ano,
      meta_anual: metaAnualComite,
      meses,
      totais: {
        realizado: totalRealizado,
        planejado: totalPlanejado,
      },
    });
  } catch (err) {
    console.error("GET /supply/comite/:ano error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── Sync de Estoque SAP → supply_estoque ─────────────────────────────────────

// POST /api/supply/estoque/sync  — aciona sincronização manual com SAP PRD
router.post("/estoque/sync", requireSupply, async (req, res) => {
  try {
    const result = await sincronizarEstoqueSupply();
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error("POST /supply/estoque/sync error:", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/supply/estoque/status  — retorna totais e horário do último sync
router.get("/estoque/status", requireSupply, async (req, res) => {
  try {
    const [[stats]] = await db.promise().query(`
      SELECT
        COUNT(*)                                                              AS total_registros,
        COALESCE(SUM(CASE WHEN status_fisico = 'em_estoque' THEN quantidade ELSE 0 END), 0) AS total_armazem,
        COALESCE(SUM(CASE WHEN status_fisico = 'porto_seco' THEN quantidade ELSE 0 END), 0) AS total_porto_seco,
        MAX(sincronizado_em)                                                  AS ultimo_sync
      FROM supply_estoque
    `);
    res.json({
      total_registros:  Number(stats.total_registros),
      total_armazem:    Number(stats.total_armazem),
      total_porto_seco: Number(stats.total_porto_seco),
      ultimo_sync:      stats.ultimo_sync ?? null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
