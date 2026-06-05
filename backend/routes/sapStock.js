/**
 * routes/sapStock.js
 * ------------------------------------------------------------
 * Objetivo:
 * - Consultas ao SAP Service Layer (payload limpo)
 * - Cache simples
 * - Paginação de Items
 * - Rotas de sincronização SAP -> HUB
 *
 * Depósitos por responsabilidade (.env):
 * - SAP_WAREHOUSE_STOCK    -> InStock -> estoque_produtos.disponivel
 *   ✅ Agora suporta lista separada por vírgula, ex: "04_TERCE,02_TERCE"
 * - SAP_WAREHOUSE_RESERVED -> Committed -> estoque_produtos.reservado
 * - SAP_WAREHOUSE_TRANSIT  -> futuro (em trânsito)
 *
 * Correção aplicada (produção):
 * - NÃO enviar ISO string para MySQL em updated_at
 * - updated_at é definido por NOW() no MySQL (INSERT/UPDATE)
 */

import express from "express";
import db from "../db.js";
import { gerarOrigem } from "../utils/estoqueLogs.js";
import { sapRequest } from "./sapClient.js";

const router = express.Router();
const dbp = db.promise();

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

const DEFAULT_STOCK_CACHE_TTL_SEC = Number(process.env.SAP_CACHE_TTL_STOCK_SEC || 60);
const DEFAULT_ITEMS_CACHE_TTL_SEC = Number(process.env.SAP_CACHE_TTL_ITEMS_SEC || 900);

const DEFAULT_INCLUDE_ZERO =
  (process.env.SAP_INCLUDE_ZERO_DEFAULT ?? "true").toString().trim() === "true";

function parseWarehouseCodes(input) {
  return String(input || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

// ✅ Agora é lista (ex: ["04_TERCE", "02_TERCE"])
const WAREHOUSE_STOCKS = parseWarehouseCodes(process.env.SAP_WAREHOUSE_STOCK);

const WAREHOUSE_RESERVED = (process.env.SAP_WAREHOUSE_RESERVED || "")
  .toString()
  .trim()
  .toUpperCase();

const WAREHOUSE_TRANSIT = (process.env.SAP_WAREHOUSE_TRANSIT || "")
  .toString()
  .trim()
  .toUpperCase();

function assertWarehouses() {
  const missing = [];
  if (!WAREHOUSE_STOCKS.length) missing.push("SAP_WAREHOUSE_STOCK");
  if (!WAREHOUSE_RESERVED) missing.push("SAP_WAREHOUSE_RESERVED");

  if (missing.length) {
    const err = new Error(`Variáveis de depósito ausentes: ${missing.join(", ")}`);
    err.statusCode = 500;
    throw err;
  }
}

class MemoryCache {
  constructor() {
    this.store = new Map();
  }

  set(key, value, ttlSeconds) {
    const expiresAt = Date.now() + ttlSeconds * 1000;
    this.store.set(key, { value, expiresAt });
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return { hit: false, value: null };
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return { hit: false, value: null };
    }
    return { hit: true, value: entry.value };
  }
}

const cache = new MemoryCache();

function tinyHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

async function getHubActivePartNumbers() {
  const sql = `
    SELECT DISTINCT part_number AS partNumber
    FROM produtos
    WHERE ativo = 1
      AND part_number IS NOT NULL
      AND TRIM(part_number) <> ''
  `;

  const [rows] = await dbp.query(sql);
  return rows.map((r) => String(r.partNumber || "").trim()).filter(Boolean);
}

function clampInt(n, min, max, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function normalizePartNumbers(listStr) {
  if (!listStr) return [];
  return listStr
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => s.length <= 80);
}

function odataStringLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function buildSearchFilterForItems(q) {
  const s = q?.trim();
  if (!s) return "";
  const esc = s.replace(/'/g, "''");
  return `(contains(ItemCode,'${esc}') or contains(ItemName,'${esc}'))`;
}

function parseSapOdataList(json) {
  const list = Array.isArray(json?.value) ? json.value : [];
  return { list };
}

/**
 * ✅ FIX DEFINITIVO:
 * - NÃO passa r.updatedAt pro MySQL
 * - updated_at = NOW() no INSERT e no UPDATE
 */
async function upsertSapInStock({ rows }) {
  const valid = rows.filter((r) => r.existsInSap !== false);
  if (!valid.length) return { insertedOrUpdated: 0 };

  const values = [];
  const placeholders = valid
    .map((r) => {
      values.push(String(r.partNumber), String(r.warehouse), Number(r.inStock || 0));
      return "(?, ?, ?, NOW())";
    })
    .join(",");

  const sql = `
    INSERT INTO sap_stock (part_number, warehouse_code, in_stock, updated_at)
    VALUES ${placeholders}
    ON DUPLICATE KEY UPDATE
      in_stock = VALUES(in_stock),
      updated_at = NOW()
  `;

  const [result] = await dbp.query(sql, values);
  return { insertedOrUpdated: result.affectedRows };
}

/**
 * ✅ Mesmo fix aqui (pra não estourar na próxima):
 * - updated_at = NOW() no INSERT e no UPDATE
 */
async function upsertSapCommitted({ rows }) {
  const valid = rows.filter((r) => r.existsInSap !== false);
  if (!valid.length) return { insertedOrUpdated: 0 };

  const values = [];
  const placeholders = valid
    .map((r) => {
      values.push(String(r.partNumber), String(r.warehouse), Number(r.committed || 0));
      return "(?, ?, ?, NOW())";
    })
    .join(",");

  const sql = `
    INSERT INTO sap_committed (part_number, warehouse_code, committed, updated_at)
    VALUES ${placeholders}
    ON DUPLICATE KEY UPDATE
      committed = VALUES(committed),
      updated_at = NOW()
  `;

  const [result] = await dbp.query(sql, values);
  return { insertedOrUpdated: result.affectedRows };
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let idx = 0;

  async function runner() {
    while (true) {
      const cur = idx++;
      if (cur >= items.length) return;
      results[cur] = await worker(items[cur], cur);
    }
  }

  const workers = Array.from({ length: Math.max(1, limit) }, () => runner());
  await Promise.all(workers);
  return results;
}

/**
 * ✅ Agora aceita warehouses (array) e soma InStock/Committed/Ordered
 * - Mantém compatibilidade devolvendo "warehouse" como string "A,B"
 */
async function fetchSapStockByPartNumbers({ partNumbers, warehouses, includeZero }) {
  const whs = Array.isArray(warehouses) ? warehouses : parseWarehouseCodes(warehouses);
  const warehousesJoined = whs.join(",");

  const sorted = [...partNumbers].sort();
  const nowIso = new Date().toISOString();
  const CONCURRENCY = 8;

  const results = await runWithConcurrency(sorted, CONCURRENCY, async (itemCode) => {
    const itemCodeTrimmed = String(itemCode || "").trim();

    if (!itemCodeTrimmed) {
      return {
        partNumber: itemCodeTrimmed,
        warehouse: warehousesJoined,
        warehouses: whs,
        inStock: 0,
        committed: 0,
        ordered: 0,
        available: 0,
        updatedAt: nowIso,
        existsInSap: false,
      };
    }

    const filter = `$filter=${encodeURIComponent(
      `ItemCode eq ${odataStringLiteral(itemCodeTrimmed)}`
    )}`;

    const select = "$select=ItemCode,ItemWarehouseInfoCollection";
    const path = `/Items?${select}&${filter}&$top=1`;

    let item = null;

    try {
      const json = await sapRequest(path);
      const { list } = parseSapOdataList(json);
      item = list[0] || null;

      if (!item) {
        return {
          partNumber: itemCodeTrimmed,
          warehouse: warehousesJoined,
          warehouses: whs,
          inStock: 0,
          committed: 0,
          ordered: 0,
          available: 0,
          updatedAt: nowIso,
          existsInSap: false,
        };
      }
    } catch (err) {
      const detailsStr = JSON.stringify(err?.details || err || {});
      const isNotFoundSap =
        detailsStr.includes("-2028") ||
        detailsStr.includes("Entity with the specified value does not exist") ||
        detailsStr.includes("navigation property has no content");

      if (isNotFoundSap) {
        return {
          partNumber: itemCodeTrimmed,
          warehouse: warehousesJoined,
          warehouses: whs,
          inStock: 0,
          committed: 0,
          ordered: 0,
          available: 0,
          updatedAt: nowIso,
          existsInSap: false,
        };
      }

      throw err;
    }

    const whList = Array.isArray(item?.ItemWarehouseInfoCollection)
      ? item.ItemWarehouseInfoCollection
      : [];

    const selected = whList.filter((w) =>
      whs.includes(String(w?.WarehouseCode || "").toUpperCase())
    );

    const inStock = selected.reduce((acc, w) => acc + Number(w?.InStock || 0), 0);
    const committed = selected.reduce((acc, w) => acc + Number(w?.Committed || 0), 0);
    const ordered = selected.reduce((acc, w) => acc + Number(w?.Ordered || 0), 0);
    const available = inStock - committed;

    return {
      partNumber: itemCodeTrimmed,
      warehouse: warehousesJoined,
      warehouses: whs,
      inStock,
      committed,
      ordered,
      available,
      updatedAt: nowIso,
      existsInSap: true,
    };
  });

  let data = results;

  if (!includeZero) {
    data = data.filter((x) => x.inStock !== 0 || x.committed !== 0 || x.ordered !== 0);
  }

  return { data, sorted, warehouses: whs, warehouseLabel: warehousesJoined };
}

/* ==========================================================
   HEALTH
========================================================== */
router.get("/health", async (req, res) => {
  try {
    await sapRequest("/$metadata");
    res.json({ ok: true, source: "sap" });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_HEALTH_ERROR",
        message: err.message || "Erro no health do SAP",
        details: err.details || null,
      },
    });
  }
});

/* ==========================================================
   ITEMS (lista paginada)
========================================================== */
router.get("/items", async (req, res) => {
  try {
    const page = clampInt(req.query.page, 1, 100000, 1);
    const pageSize = clampInt(req.query.pageSize, 1, MAX_PAGE_SIZE, DEFAULT_PAGE_SIZE);
    const q = (req.query.q || "").toString();
    const onlyActive = (req.query.onlyActive ?? "true").toString() !== "false";

    const cacheKey = `items:${page}:${pageSize}:${onlyActive}:${tinyHash(q.toLowerCase())}`;
    const cached = cache.get(cacheKey);

    if (cached.hit) {
      return res.json({
        meta: {
          page,
          pageSize,
          count: cached.value?.data?.length || 0,
          hasNext: cached.value?.meta?.hasNext || false,
          source: "sap",
          cached: true,
          cacheTtlSeconds: DEFAULT_ITEMS_CACHE_TTL_SEC,
        },
        data: cached.value.data,
      });
    }

    const skip = (page - 1) * pageSize;
    const select = "$select=ItemCode,ItemName,Valid";
    const topSkip = `$top=${pageSize}&$skip=${skip}`;

    const filters = [];
    if (onlyActive) filters.push("Valid eq 'tYES'");
    const searchFilter = buildSearchFilterForItems(q);
    if (searchFilter) filters.push(searchFilter);

    const filterStr = filters.length ? `&$filter=${encodeURIComponent(filters.join(" and "))}` : "";

    const path = `/Items?${select}&${topSkip}${filterStr}`;

    const json = await sapRequest(path);
    const { list } = parseSapOdataList(json);

    const data = list.map((it) => ({
      partNumber: it.ItemCode,
      name: it.ItemName,
      active: it.Valid === "tYES",
    }));

    const hasNext = data.length === pageSize;

    const payload = { meta: { hasNext }, data };
    cache.set(cacheKey, payload, DEFAULT_ITEMS_CACHE_TTL_SEC);

    return res.json({
      meta: {
        page,
        pageSize,
        count: data.length,
        hasNext,
        source: "sap",
        cached: false,
        cacheTtlSeconds: DEFAULT_ITEMS_CACHE_TTL_SEC,
      },
      data,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_ITEMS_ERROR",
        message: err.message || "Erro ao buscar itens no SAP",
        details: err.details || null,
      },
    });
  }
});

/* ==========================================================
   ITEM (unitário)
========================================================== */
router.get("/items/:partNumber", async (req, res) => {
  try {
    const partNumber = (req.params.partNumber || "").trim();
    if (!partNumber) {
      return res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "partNumber é obrigatório." },
      });
    }

    const cacheKey = `item:${partNumber}`;
    const cached = cache.get(cacheKey);

    if (cached.hit) {
      return res.json({
        meta: { source: "sap", cached: true, cacheTtlSeconds: DEFAULT_ITEMS_CACHE_TTL_SEC },
        data: cached.value,
      });
    }

    const select = "$select=ItemCode,ItemName,Valid";
    const filter = `$filter=${encodeURIComponent(`ItemCode eq ${odataStringLiteral(partNumber)}`)}`;
    const path = `/Items?${select}&${filter}&$top=1`;

    const json = await sapRequest(path);
    const { list } = parseSapOdataList(json);

    if (!list.length) {
      return res.status(404).json({
        error: { code: "NOT_FOUND", message: `Item não encontrado no SAP: ${partNumber}` },
      });
    }

    const it = list[0];
    const data = { partNumber: it.ItemCode, name: it.ItemName, active: it.Valid === "tYES" };

    cache.set(cacheKey, data, DEFAULT_ITEMS_CACHE_TTL_SEC);

    return res.json({
      meta: { source: "sap", cached: false, cacheTtlSeconds: DEFAULT_ITEMS_CACHE_TTL_SEC },
      data,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_ITEM_ERROR",
        message: err.message || "Erro ao buscar item no SAP",
        details: err.details || null,
      },
    });
  }
});

/* ==========================================================
   STOCK por partNumbers
========================================================== */
router.get("/stock", async (req, res) => {
  try {
    assertWarehouses();

    const partNumbers = normalizePartNumbers(req.query.partNumbers?.toString());
    if (!partNumbers.length) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Informe partNumbers (ex: ?partNumbers=ITEM001,ITEM002).",
        },
      });
    }

    const whFromQuery = parseWarehouseCodes(req.query.warehouse?.toString() || "");
    const whs = whFromQuery.length ? whFromQuery : WAREHOUSE_STOCKS;
    const warehouseLabel = whs.join(",");

    const includeZero =
      (req.query.includeZero ?? String(DEFAULT_INCLUDE_ZERO)).toString() === "true";

    const sorted = [...partNumbers].sort();
    const hash = tinyHash(sorted.join("|"));
    const cacheKey = `stock:${warehouseLabel}:${includeZero}:${hash}`;

    const cached = cache.get(cacheKey);
    if (cached.hit) {
      return res.json({
        meta: {
          warehouse: warehouseLabel,
          warehouses: whs,
          count: cached.value.data.length,
          source: "sap",
          cached: true,
          cacheTtlSeconds: DEFAULT_STOCK_CACHE_TTL_SEC,
        },
        data: cached.value.data,
      });
    }

    const { data } = await fetchSapStockByPartNumbers({
      partNumbers,
      warehouses: whs,
      includeZero,
    });

    cache.set(cacheKey, { data }, DEFAULT_STOCK_CACHE_TTL_SEC);

    return res.json({
      meta: {
        warehouse: warehouseLabel,
        warehouses: whs,
        count: data.length,
        source: "sap",
        cached: false,
        cacheTtlSeconds: DEFAULT_STOCK_CACHE_TTL_SEC,
      },
      data,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_STOCK_ERROR",
        message: err.message || "Erro ao buscar estoque no SAP",
        details: err.details || null,
      },
    });
  }
});

/* ==========================================================
   STOCK usando partNumbers do HUB (ativo=1)
========================================================== */
router.get("/stock-from-hub", async (req, res) => {
  try {
    assertWarehouses();

    const whFromQuery = parseWarehouseCodes(req.query.warehouse?.toString() || "");
    const whs = whFromQuery.length ? whFromQuery : WAREHOUSE_STOCKS;
    const warehouseLabel = whs.join(",");

    const includeZero =
      (req.query.includeZero ?? String(DEFAULT_INCLUDE_ZERO)).toString() === "true";

    const hubPartNumbers = await getHubActivePartNumbers();
    if (!hubPartNumbers.length) {
      return res.json({
        meta: {
          warehouse: warehouseLabel,
          warehouses: whs,
          hubCount: 0,
          count: 0,
          source: "sap",
          cached: false,
          cacheTtlSeconds: DEFAULT_STOCK_CACHE_TTL_SEC,
        },
        data: [],
      });
    }

    const sortedHub = [...hubPartNumbers].sort();
    const hash = tinyHash(sortedHub.join("|"));
    const cacheKey = `stockFromHub:${warehouseLabel}:${includeZero}:${hash}`;

    const cached = cache.get(cacheKey);
    if (cached.hit) {
      return res.json({
        meta: {
          warehouse: warehouseLabel,
          warehouses: whs,
          hubCount: hubPartNumbers.length,
          count: cached.value.data.length,
          source: "sap",
          cached: true,
          cacheTtlSeconds: DEFAULT_STOCK_CACHE_TTL_SEC,
        },
        data: cached.value.data,
      });
    }

    const { data } = await fetchSapStockByPartNumbers({
      partNumbers: hubPartNumbers,
      warehouses: whs,
      includeZero,
    });

    cache.set(cacheKey, { data }, DEFAULT_STOCK_CACHE_TTL_SEC);

    return res.json({
      meta: {
        warehouse: warehouseLabel,
        warehouses: whs,
        hubCount: hubPartNumbers.length,
        count: data.length,
        source: "sap",
        cached: false,
        cacheTtlSeconds: DEFAULT_STOCK_CACHE_TTL_SEC,
      },
      data,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_STOCK_FROM_HUB_ERROR",
        message:
          err.message ||
          "Erro ao buscar estoque do SAP usando partNumbers do Hub (ativo=1)",
        details: err.details || null,
      },
    });
  }
});

/* ==========================================================
   SYNC: SAP -> AUDITORIA (sap_stock)
========================================================== */
router.post("/sync/instock-from-hub", async (req, res) => {
  try {
    assertWarehouses();

    const whFromQuery = parseWarehouseCodes(req.query.warehouse?.toString() || "");
    const whs = whFromQuery.length ? whFromQuery : WAREHOUSE_STOCKS;
    const warehouseLabel = whs.join(",");

    const includeZero = (req.query.includeZero ?? "true").toString() === "true";

    const hubPartNumbers = await getHubActivePartNumbers();

    if (!hubPartNumbers.length) {
      return res.json({
        meta: {
          warehouse: warehouseLabel,
          warehouses: whs,
          hubCount: 0,
          receivedFromSap: 0,
          persisted: 0,
          insertedOrUpdated: 0,
          notFoundInSap: 0,
        },
        notFoundPartNumbers: [],
      });
    }

    const { data } = await fetchSapStockByPartNumbers({
      partNumbers: hubPartNumbers,
      warehouses: whs,
      includeZero: true,
    });

    const toPersist = includeZero ? data : data.filter((x) => Number(x.inStock || 0) !== 0);

    const notFound = data.filter((x) => x.existsInSap === false).map((x) => x.partNumber);

    const { insertedOrUpdated } = await upsertSapInStock({ rows: toPersist });

    return res.json({
      meta: {
        warehouse: warehouseLabel,
        warehouses: whs,
        hubCount: hubPartNumbers.length,
        receivedFromSap: data.length,
        persisted: toPersist.filter((x) => x.existsInSap !== false).length,
        insertedOrUpdated,
        notFoundInSap: notFound.length,
      },
      notFoundPartNumbers: notFound,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_SYNC_INSTOCK_ERROR",
        message:
          err.message || "Erro ao sincronizar InStock do SAP para auditoria (sap_stock)",
        details: err.details || null,
      },
    });
  }
});

/* ==========================================================
   SYNC: SAP -> HUB (disponivel)
   - disponivel = InStock(SAP) - reservado(HUB) - em_negociacao(HUB)
========================================================== */
router.post("/sync/instock-to-hub", async (req, res) => {
  const userId = Number(req.body?.id_user || 1);

  try {
    assertWarehouses();

    const whFromQuery = parseWarehouseCodes(req.query.warehouse?.toString() || "");
    const whs = whFromQuery.length ? whFromQuery : WAREHOUSE_STOCKS;
    const warehouseLabel = whs.join(",");

    const [products] = await dbp.query(`
      SELECT id_produto, TRIM(part_number) AS partNumber
      FROM produtos
      WHERE ativo = 1
        AND part_number IS NOT NULL
        AND TRIM(part_number) <> ''
    `);

    if (!products.length) {
      return res.json({
        meta: {
          warehouse: warehouseLabel,
          warehouses: whs,
          hubCount: 0,
          updated: 0,
          unchanged: 0,
          notFoundInSap: 0,
        },
      });
    }

    const partNumbers = products.map((p) => p.partNumber);

    const { data: sapRows } = await fetchSapStockByPartNumbers({
      partNumbers,
      warehouses: whs,
      includeZero: true,
    });

    const sapMap = new Map(sapRows.map((r) => [String(r.partNumber), r]));

    const conn = await dbp.getConnection();
    try {
      await conn.beginTransaction();

      let updated = 0;
      let unchanged = 0;
      let notFoundInSap = 0;

      const origemBase =
        gerarOrigem("sync_sap") + ` (InStock SAP → disponivel | WH=${warehouseLabel})`;

      for (const p of products) {
        const row = sapMap.get(String(p.partNumber));

        if (!row || row.existsInSap === false) {
          notFoundInSap++;
          continue;
        }

        await conn.query(
          `
          INSERT INTO estoque_produtos (id_produto, disponivel, reservado, em_transito, atualizado_em)
          VALUES (?, 0, 0, 0, NOW())
          ON DUPLICATE KEY UPDATE id_produto = id_produto
          `,
          [p.id_produto],
        );

        const [cur] = await conn.query(
          `
          SELECT 
            disponivel,
            reservado,
            em_negociacao
          FROM estoque_produtos
          WHERE id_produto = ?
          `,
          [p.id_produto],
        );

        const fisicoSAP = Number(row.inStock || 0);
        const reservadoHUB = Number(cur?.[0]?.reservado ?? 0);
        const emNegociacaoHUB = Number(cur?.[0]?.em_negociacao ?? 0);

        const novoDisponivel = Math.max(fisicoSAP - reservadoHUB - emNegociacaoHUB, 0);

        const atualDisponivel = Number(cur?.[0]?.disponivel ?? 0);

        if (atualDisponivel === novoDisponivel) {
          unchanged++;
          continue;
        }

        await conn.query(
          `
          UPDATE estoque_produtos
          SET disponivel = ?, atualizado_em = NOW()
          WHERE id_produto = ?
          `,
          [novoDisponivel, p.id_produto],
        );

        const diferenca = novoDisponivel - atualDisponivel;
        const tipo = diferenca > 0 ? "entrada" : "saida";
        const quantidade = Math.abs(diferenca);

        await conn.query(
          `
          INSERT INTO alteracao_estoque_produtos
            (id_produto, id_user, tipo, quantidade, origem, data_movimento)
          VALUES (?, ?, ?, ?, ?, ?)
          `,
          [p.id_produto, userId, tipo, quantidade, origemBase, new Date()],
        );

        updated++;
      }

      await conn.commit();

      return res.json({
        meta: {
          warehouse: warehouseLabel,
          warehouses: whs,
          hubCount: products.length,
          updated,
          unchanged,
          notFoundInSap,
        },
      });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_SYNC_INSTOCK_TO_HUB_ERROR",
        message:
          err.message ||
          "Erro ao sincronizar InStock do SAP para estoque_produtos.disponivel",
        details: err.details || null,
      },
    });
  }
});

/* ==========================================================
   SYNC: SAP -> HUB (reservado/committed)
========================================================== */
router.post("/sync/committed-to-hub", async (req, res) => {
  const userId = Number(req.body?.id_user || 1);

  try {
    assertWarehouses();

    const warehouse = (req.query.warehouse?.toString().trim() || WAREHOUSE_RESERVED).toUpperCase();

    const [products] = await dbp.query(`
      SELECT id_produto, TRIM(part_number) AS partNumber
      FROM produtos
      WHERE ativo = 1
        AND part_number IS NOT NULL
        AND TRIM(part_number) <> ''
    `);

    if (!products.length) {
      return res.json({
        meta: {
          warehouse,
          hubCount: 0,
          updated: 0,
          unchanged: 0,
          notFoundInSap: 0,
        },
      });
    }

    const partNumbers = products.map((p) => p.partNumber);

    const { data: sapRows } = await fetchSapStockByPartNumbers({
      partNumbers,
      warehouses: [warehouse],
      includeZero: true,
    });

    const sapMap = new Map(sapRows.map((r) => [String(r.partNumber), r]));

    const conn = await dbp.getConnection();
    try {
      await conn.beginTransaction();

      let updated = 0;
      let unchanged = 0;
      let notFoundInSap = 0;

      const origemBase =
        gerarOrigem("sync_sap") + ` (Committed SAP → reservado | WH=${warehouse})`;

      for (const p of products) {
        const row = sapMap.get(String(p.partNumber));

        if (!row || row.existsInSap === false) {
          notFoundInSap++;
          continue;
        }

        const novoReservado = Number(row.committed || 0);

        await conn.query(
          `
          INSERT INTO estoque_produtos (id_produto, disponivel, reservado, em_transito, atualizado_em)
          VALUES (?, 0, 0, 0, NOW())
          ON DUPLICATE KEY UPDATE id_produto = id_produto
          `,
          [p.id_produto],
        );

        const [cur] = await conn.query(
          `SELECT reservado FROM estoque_produtos WHERE id_produto = ?`,
          [p.id_produto],
        );

        const atualReservado = Number(cur?.[0]?.reservado ?? 0);

        if (atualReservado === novoReservado) {
          unchanged++;
          continue;
        }

        await conn.query(
          `
          UPDATE estoque_produtos
          SET reservado = ?, atualizado_em = NOW()
          WHERE id_produto = ?
          `,
          [novoReservado, p.id_produto],
        );

        const diferenca = novoReservado - atualReservado;
        const tipo = diferenca > 0 ? "entrada" : "saida";
        const quantidade = Math.abs(diferenca);

        await conn.query(
          `
          INSERT INTO alteracao_estoque_produtos
            (id_produto, id_user, tipo, quantidade, origem, data_movimento)
          VALUES (?, ?, ?, ?, ?, ?)
          `,
          [p.id_produto, userId, tipo, quantidade, origemBase, new Date()],
        );

        updated++;
      }

      await conn.commit();

      return res.json({
        meta: {
          warehouse,
          hubCount: products.length,
          updated,
          unchanged,
          notFoundInSap,
        },
      });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_SYNC_COMMITTED_TO_HUB_ERROR",
        message:
          err.message ||
          "Erro ao sincronizar Committed do SAP para estoque_produtos.reservado",
        details: err.details || null,
      },
    });
  }
});

/* ==========================================================
   SYNC: SAP -> AUDITORIA (sap_committed)
========================================================== */
router.post("/sync/committed-from-hub", async (req, res) => {
  try {
    assertWarehouses();

    const warehouse = (req.query.warehouse?.toString().trim() || WAREHOUSE_RESERVED).toUpperCase();

    const includeZero = (req.query.includeZero ?? "true").toString() === "true";

    const hubPartNumbers = await getHubActivePartNumbers();

    if (!hubPartNumbers.length) {
      return res.json({
        meta: {
          warehouse,
          hubCount: 0,
          receivedFromSap: 0,
          persisted: 0,
          insertedOrUpdated: 0,
          notFoundInSap: 0,
        },
        notFoundPartNumbers: [],
      });
    }

    const { data } = await fetchSapStockByPartNumbers({
      partNumbers: hubPartNumbers,
      warehouses: [warehouse],
      includeZero: true,
    });

    const toPersist = includeZero ? data : data.filter((x) => Number(x.committed || 0) !== 0);

    const notFound = data.filter((x) => x.existsInSap === false).map((x) => x.partNumber);

    const { insertedOrUpdated } = await upsertSapCommitted({ rows: toPersist });

    return res.json({
      meta: {
        warehouse,
        hubCount: hubPartNumbers.length,
        receivedFromSap: data.length,
        persisted: toPersist.filter((x) => x.existsInSap !== false).length,
        insertedOrUpdated,
        notFoundInSap: notFound.length,
      },
      notFoundPartNumbers: notFound,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_SYNC_COMMITTED_FROM_HUB_ERROR",
        message:
          err.message || "Erro ao sincronizar Committed do SAP para auditoria (sap_committed)",
        details: err.details || null,
      },
    });
  }
});

export default router;