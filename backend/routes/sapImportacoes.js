/**
 * routes/sapImportacoes.js
 * ------------------------------------------------------------
 * Objetivo:
 * - Capturar PEDIDOS DE COMPRA (PurchaseOrders) do SAP Service Layer
 *   para o fluxo de Importações
 * - Consultar (GET) e Sincronizar/Gravar (POST sync) no MySQL do Hub
 *
 * IMPORTANTE (correção aplicada):
 * - Após sincronizar/importar itens (itens_importacao), recalculamos
 *   estoque_produtos.em_transito de forma IDPOTENTE, usando:
 *     SUM(itens_importacao.quantidade) de importacoes em_andamento
 *     e itens_importacao.deleted = 0
 *
 * NOVO (correção do seu pedido):
 * - Após sincronizar, marcamos como FINALIZADA no Hub qualquer importação
 *   (origem='sap', status='em_andamento') cujo sap_docentry NÃO apareceu
 *   na lista atual de POs ABERTOS retornados pelo SAP.
 *   Assim, quando o PC é fechado no SAP, ele some do Hub no próximo sync.
 */

import express from "express";
import crypto from "crypto";
import db from "../db.js";
import { sapRequest } from "./sapClient.js";

const router = express.Router();
const dbp = db.promise();

/* -------------------------------------------------------------------------- */
/* ENV DEFAULTS                                                                */
/* -------------------------------------------------------------------------- */

const DEFAULT_VENDOR_NAME = (process.env.SAP_IMPORT_PO_VENDOR_NAME || "FIRST S/A")
  .toString()
  .trim();

const FORCED_VENDOR_CARDCODE = (process.env.SAP_IMPORT_PO_CARDCODE || "")
  .toString()
  .trim(); // EX: F00000024

const DEFAULT_PREFIX = (process.env.SAP_IMPORT_PO_PREFIX || "TS")
  .toString()
  .trim()
  .toUpperCase();

const DEFAULT_ONLY_OPEN =
  (process.env.SAP_IMPORT_PO_ONLY_OPEN ?? "true").toString().trim() === "true";

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                     */
/* -------------------------------------------------------------------------- */

function odataStringLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function isDateLike(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function normalizePrefix(prefix) {
  const p = (prefix || "").toString().trim().toUpperCase();
  if (!p) return "";
  if (p === "ALL") return ""; // "ALL" = sem filtro
  return p;
}

function startsWithIgnoreCase(str, prefix) {
  if (!str) return false;
  if (!prefix) return true; // sem filtro
  return String(str).toUpperCase().startsWith(String(prefix).toUpperCase());
}

function toIsoDateOnly(isoOrDate) {
  if (!isoOrDate) return null;
  const s = String(isoOrDate);
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function sha256Hex(str) {
  return crypto.createHash("sha256").update(String(str)).digest("hex");
}

/**
 * ✅ Recalcula estoque_produtos.em_transito a partir de itens_importacao
 * - Fonte da verdade:
 *   - importacoes.status = 'em_andamento'
 *   - itens_importacao.deleted = 0
 *
 * Por que isso é melhor?
 * - Idempotente: roda 1x ou 100x e o resultado fica correto
 * - Não acumula erro (diferente de "somar delta")
 */
async function recomputeEmTransito(conn) {
  // Observação:
  // usamos LEFT JOIN pra zerar em_transito de produtos que não têm mais nada em andamento
  const sql = `
    UPDATE estoque_produtos ep
    LEFT JOIN (
      SELECT
        ii.id_produto,
        SUM(ii.quantidade) AS total_em_transito
      FROM itens_importacao ii
      INNER JOIN importacoes i ON i.id_importacao = ii.id_importacao
      WHERE i.status = 'em_andamento'
        AND IFNULL(ii.deleted, 0) = 0
      GROUP BY ii.id_produto
    ) x ON x.id_produto = ep.id_produto
    SET ep.em_transito = IFNULL(x.total_em_transito, 0),
        ep.atualizado_em = NOW()
  `;

  const [result] = await conn.query(sql);
  return { affectedRows: Number(result?.affectedRows || 0) };
}

/**
 * Resolve fornecedor (vendor) do PC.
 * Regra: aqui é SAP, nome pode repetir. Então:
 * - se tiver SAP_IMPORT_PO_CARDCODE => usa SEM DISCUTIR (recomendado)
 * - senão tenta resolver por nome (fallback)
 */
async function resolveVendor() {
  if (FORCED_VENDOR_CARDCODE) {
    return {
      cardCode: FORCED_VENDOR_CARDCODE,
      cardName: DEFAULT_VENDOR_NAME,
      resolvedBy: "env.SAP_IMPORT_PO_CARDCODE",
    };
  }

  // fallback por nome (não recomendado pra produção, mas serve pra dev)
  const name = DEFAULT_VENDOR_NAME;
  if (!name) {
    const err = new Error("Fornecedor não definido. Configure SAP_IMPORT_PO_CARDCODE no .env.");
    err.statusCode = 500;
    throw err;
  }

  const select = "$select=CardCode,CardName,CardType";
  const filter = `$filter=${encodeURIComponent(
    `CardName eq ${odataStringLiteral(name)} and CardType eq 'cSupplier'`,
  )}`;
  const top = "$top=5";

  const json = await sapRequest(`/BusinessPartners?${select}&${filter}&${top}`);
  const list = Array.isArray(json?.value) ? json.value : [];

  if (!list.length) {
    const err = new Error(`Fornecedor não encontrado no SAP: ${name}`);
    err.statusCode = 404;
    throw err;
  }

  const bp = list[0];

  return {
    cardCode: bp.CardCode,
    cardName: bp.CardName,
    resolvedBy: "BusinessPartners(CardName eq ... and CardType=cSupplier)",
  };
}

/**
 * Busca PurchaseOrders no SAP por CardCode, opcionalmente:
 * - onlyOpen (DocumentStatus bost_Open)
 * - dateFrom/dateTo (DocDate)
 */
async function fetchPurchaseOrdersFromSap({ cardCode, onlyOpen, dateFrom, dateTo }) {
  const filters = [];
  filters.push(`CardCode eq ${odataStringLiteral(cardCode)}`);

  if (onlyOpen === true) {
    filters.push(`DocumentStatus eq 'bost_Open'`);
  }

  if (dateFrom && isDateLike(dateFrom)) {
    filters.push(`DocDate ge ${odataStringLiteral(dateFrom)}`);
  }
  if (dateTo && isDateLike(dateTo)) {
    filters.push(`DocDate le ${odataStringLiteral(dateTo)}`);
  }

  const filterStr = filters.length ? `&$filter=${encodeURIComponent(filters.join(" and "))}` : "";

  const select =
    "$select=DocEntry,DocNum,DocDate,DocDueDate,CardCode,CardName,NumAtCard,DocumentStatus,DocumentLines";

  const top = "$top=200";

  const path = `/PurchaseOrders?${select}&${top}${filterStr}`;
  const json = await sapRequest(path);

  return Array.isArray(json?.value) ? json.value : [];
}

/**
 * Mapeia ItemCode(SAP) -> id_produto(Hub) via produtos.part_number
 * Retorna Map(itemCodeUpper -> id_produto)
 */
async function loadProductMapByItemCodes(itemCodes) {
  const codes = [...new Set(itemCodes.map((c) => String(c || "").trim()).filter(Boolean))];
  if (!codes.length) return new Map();

  const placeholders = codes.map(() => "?").join(",");
  const sql = `
    SELECT id_produto, UPPER(TRIM(part_number)) AS partNumber
    FROM produtos
    WHERE part_number IS NOT NULL
      AND TRIM(part_number) <> ''
      AND UPPER(TRIM(part_number)) IN (${placeholders})
  `;

  const [rows] = await dbp.query(sql, codes.map((c) => c.toUpperCase()));
  const map = new Map();

  for (const r of rows) {
    map.set(String(r.partNumber || "").toUpperCase(), Number(r.id_produto));
  }

  return map;
}

/**
 * Upsert importacao (por sap_docentry) e retorna id_importacao + flags
 */
async function upsertImportacao(conn, payload) {
  const { sap_docentry, sap_docnum, ts_ref, sap_status, hash_itens, nome_processo, data_chegada } =
    payload;

  const [cur] = await conn.query(
    `SELECT id_importacao, hash_itens FROM importacoes WHERE sap_docentry = ? LIMIT 1`,
    [sap_docentry],
  );

  const exists = cur && cur.length > 0;
  const currentId = exists ? Number(cur[0].id_importacao) : null;
  const prevHash = exists ? String(cur[0].hash_itens || "") : "";

  if (!exists) {
    const [ins] = await conn.query(
      `
      INSERT INTO importacoes
        (origem, sap_docentry, sap_docnum, tsjn_ref, sap_status, hash_itens, last_sync_at, nome_processo, data_chegada, status)
      VALUES
        ('sap', ?, ?, ?, ?, ?, NOW(), ?, ?, 'em_andamento')
      `,
      [sap_docentry, sap_docnum, ts_ref, sap_status, hash_itens, nome_processo, data_chegada],
    );

    return { id_importacao: Number(ins.insertId), created: true, changed: true, prevHash };
  }

  const changed = prevHash !== String(hash_itens || "");

  await conn.query(
    `
    UPDATE importacoes
    SET
      sap_docnum = ?,
      tsjn_ref = ?,
      sap_status = ?,
      hash_itens = ?,
      last_sync_at = NOW(),
      nome_processo = ?,
      data_chegada = ?
    WHERE id_importacao = ?
    `,
    [sap_docnum, ts_ref, sap_status, hash_itens, nome_processo, data_chegada, currentId],
  );

  return { id_importacao: currentId, created: false, changed, prevHash };
}

/**
 * Upsert itens_importacao (por id_importacao + sap_linenum)
 * - atualiza quantidade, id_produto, deleted=0
 * - marca deleted=1 para linhas que existiam e não vieram agora
 */
async function upsertItensImportacao(conn, { id_importacao, lines, productMap }) {
  const [existingRows] = await conn.query(
    `SELECT sap_linenum FROM itens_importacao WHERE id_importacao = ?`,
    [id_importacao],
  );

  const existing = new Set(existingRows.map((r) => Number(r.sap_linenum)));
  const incoming = new Set(lines.map((l) => Number(l.sap_linenum)));

  let insertedOrUpdated = 0;
  let skippedNoProduct = 0;

  for (const ln of lines) {
    const itemCode = String(ln.itemCode || "").trim();
    const itemKey = itemCode.toUpperCase();
    const id_produto = productMap.get(itemKey);

    if (!id_produto) {
      skippedNoProduct++;
      continue;
    }

    const sap_linenum = Number(ln.sap_linenum);
    const quantidade = Number(ln.quantity || 0);

    const [result] = await conn.query(
      `
      INSERT INTO itens_importacao
        (id_importacao, sap_linenum, id_produto, quantidade, deleted)
      VALUES
        (?, ?, ?, ?, 0)
      ON DUPLICATE KEY UPDATE
        id_produto = VALUES(id_produto),
        quantidade = VALUES(quantidade),
        deleted = 0
      `,
      [id_importacao, sap_linenum, id_produto, quantidade],
    );

    insertedOrUpdated += Number(result.affectedRows || 0);
  }

  const toDelete = [];
  for (const ln of existing) {
    if (!incoming.has(ln)) toDelete.push(ln);
  }

  let markedDeleted = 0;

  if (toDelete.length) {
    const placeholders = toDelete.map(() => "?").join(",");
    const [upd] = await conn.query(
      `
      UPDATE itens_importacao
      SET deleted = 1
      WHERE id_importacao = ?
        AND sap_linenum IN (${placeholders})
      `,
      [id_importacao, ...toDelete],
    );

    markedDeleted = Number(upd.affectedRows || 0);
  }

  return { insertedOrUpdated, markedDeleted, skippedNoProduct };
}

async function insertLog(conn, { id_importacao, id_user, acao, descricao }) {
  await conn.query(
    `
    INSERT INTO log_importacoes (id_importacao, id_user, acao, descricao, data_acao)
    VALUES (?, ?, ?, ?, NOW())
    `,
    [id_importacao, id_user || null, acao, descricao || null],
  );
}

/* -------------------------------------------------------------------------- */
/* ROUTES                                                                      */
/* -------------------------------------------------------------------------- */

router.get("/health", async (req, res) => {
  try {
    await sapRequest("/$metadata");
    res.json({ ok: true, source: "sap-importacoes" });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_IMPORTACOES_HEALTH_ERROR",
        message: err.message || "Erro no health do SAP Importações",
        details: err.details || null,
      },
    });
  }
});

router.get("/vendor", async (req, res) => {
  try {
    const vendor = await resolveVendor();
    res.json({
      meta: { source: "sap" },
      data: vendor,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_IMPORTACOES_VENDOR_ERROR",
        message: err.message || "Erro ao resolver fornecedor no SAP",
        details: err.details || null,
      },
    });
  }
});

router.get("/purchase-orders", async (req, res) => {
  try {
    const prefix = normalizePrefix(req.query.prefix || DEFAULT_PREFIX);

    const onlyOpen =
      (req.query.onlyOpen ?? String(DEFAULT_ONLY_OPEN)).toString().trim() === "true";

    const dateFrom = req.query.dateFrom?.toString().trim() || "";
    const dateTo = req.query.dateTo?.toString().trim() || "";

    const vendor = await resolveVendor();

    const pos = await fetchPurchaseOrdersFromSap({
      cardCode: vendor.cardCode,
      onlyOpen,
      dateFrom,
      dateTo,
    });

    const normalized = pos
      .map((o) => {
        const linesRaw = Array.isArray(o?.DocumentLines) ? o.DocumentLines : [];

        const lines = linesRaw
          .map((ln) => ({
            sap_linenum: Number(ln?.LineNum ?? 0),
            itemCode: String(ln?.ItemCode || "").trim(),
            description: String(ln?.ItemDescription || "").trim(),
            quantity: Number(ln?.Quantity || 0),
            price: Number(ln?.Price || 0),
            warehouseCode: String(ln?.WarehouseCode || "").trim(),
          }))
          .filter((ln) => ln.itemCode);

        return {
          docEntry: Number(o?.DocEntry),
          docNum: Number(o?.DocNum),
          docDate: String(o?.DocDate || ""),
          docDueDate: String(o?.DocDueDate || ""),
          cardCode: String(o?.CardCode || ""),
          cardName: String(o?.CardName || ""),
          numAtCard: String(o?.NumAtCard || ""),
          status: String(o?.DocumentStatus || ""),
          lines,
        };
      })
      .filter((o) => startsWithIgnoreCase(o.numAtCard, prefix));

    res.json({
      meta: {
        source: "sap",
        vendorName: vendor.cardName,
        vendorCardCode: vendor.cardCode,
        resolvedBy: vendor.resolvedBy,
        prefix: prefix || "ALL",
        onlyOpen,
        dateFrom: isDateLike(dateFrom) ? dateFrom : null,
        dateTo: isDateLike(dateTo) ? dateTo : null,
        purchaseOrdersFound: pos.length,
        purchaseOrdersReturned: normalized.length,
      },
      data: normalized,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_IMPORTACOES_PO_ERROR",
        message: err.message || "Erro ao buscar pedidos de compra no SAP",
        details: err.details || null,
      },
    });
  }
});

router.post("/sync/purchase-orders", async (req, res) => {
  const userId = Number(req.headers["x-user-id"] || req.body?.id_user || 1);

  const conn = await dbp.getConnection();
  try {
    const prefix = normalizePrefix(req.query.prefix || DEFAULT_PREFIX);

    const onlyOpen =
      (req.query.onlyOpen ?? String(DEFAULT_ONLY_OPEN)).toString().trim() === "true";

    const dateFrom = req.query.dateFrom?.toString().trim() || "";
    const dateTo = req.query.dateTo?.toString().trim() || "";

    const vendor = await resolveVendor();

    const pos = await fetchPurchaseOrdersFromSap({
      cardCode: vendor.cardCode,
      onlyOpen,
      dateFrom,
      dateTo,
    });

    const filtered = pos.filter((o) => startsWithIgnoreCase(String(o?.NumAtCard || ""), prefix));

    const allItemCodes = [];
    for (const o of filtered) {
      const linesRaw = Array.isArray(o?.DocumentLines) ? o.DocumentLines : [];
      for (const ln of linesRaw) {
        const code = String(ln?.ItemCode || "").trim();
        if (code) allItemCodes.push(code);
      }
    }

    const productMap = await loadProductMapByItemCodes(allItemCodes);

    let importsCreated = 0;
    let importsUpdated = 0;
    let itemsSkippedNoProductTotal = 0;

    // ✅ novo: quantos PCs foram “encerrados” no Hub por não existirem mais como ABERTOS no SAP
    let closedInHubAffected = 0;

    await conn.beginTransaction();

    for (const o of filtered) {
      const docEntry = Number(o?.DocEntry);
      const docNum = Number(o?.DocNum);
      const numAtCard = String(o?.NumAtCard || "").trim();
      const status = String(o?.DocumentStatus || "").trim();

      const dueDate =
        toIsoDateOnly(o?.DocDueDate) ||
        toIsoDateOnly(o?.DocDate) ||
        toIsoDateOnly(new Date().toISOString());

      const linesRaw = Array.isArray(o?.DocumentLines) ? o.DocumentLines : [];
      const lines = linesRaw
        .map((ln) => ({
          sap_linenum: Number(ln?.LineNum ?? 0),
          itemCode: String(ln?.ItemCode || "").trim(),
          quantity: Number(ln?.Quantity || 0),
        }))
        .filter((ln) => ln.itemCode);

      const hashPayload = lines
        .slice()
        .sort((a, b) => a.sap_linenum - b.sap_linenum)
        .map((x) => `${x.sap_linenum}|${x.itemCode.toUpperCase()}|${Number(x.quantity)}`)
        .join(";");

      const hashItens = sha256Hex(hashPayload);

      const nomeProcesso = `Importação ${numAtCard || "SAP"} (PC ${docNum})`;

      const up = await upsertImportacao(conn, {
        sap_docentry: docEntry,
        sap_docnum: docNum,
        ts_ref: numAtCard || null,
        sap_status: status || null,
        hash_itens: hashItens,
        nome_processo: nomeProcesso,
        data_chegada: dueDate,
      });

      if (up.created) importsCreated++;
      else if (up.changed) importsUpdated++;

      const itemRes = await upsertItensImportacao(conn, {
        id_importacao: up.id_importacao,
        lines,
        productMap,
      });

      itemsSkippedNoProductTotal += itemRes.skippedNoProduct;

      if (up.created) {
        await insertLog(conn, {
          id_importacao: up.id_importacao,
          id_user: userId,
          acao: "sync_ok",
          descricao: `Criado via sync SAP (PO DocEntry=${docEntry}, Ref=${numAtCard || "-"})`,
        });
      } else if (up.changed) {
        await insertLog(conn, {
          id_importacao: up.id_importacao,
          id_user: userId,
          acao: "sync_update",
          descricao: `Atualizado via sync SAP (PO DocEntry=${docEntry}, Ref=${numAtCard || "-"})`,
        });
      } else {
        await insertLog(conn, {
          id_importacao: up.id_importacao,
          id_user: userId,
          acao: "sync_ok",
          descricao: `Sync OK sem mudanças (PO DocEntry=${docEntry}, Ref=${numAtCard || "-"})`,
        });
      }
    }

    // -----------------------------------------------------------------------
    // ✅ FECHAR NO HUB o que foi FECHADO no SAP
    //
    // Como você roda com onlyOpen=true, o SAP só devolve ABERTOS.
    // Então: tudo que EXISTE no Hub (origem='sap' e status='em_andamento')
    // mas NÃO veio no SAP agora, deve ser marcado como 'finalizada'.
    //
    // PROTEÇÃO IMPORTANTE:
    // - Só executa se o SAP retornou pelo menos 1 DocEntry (seenDocEntries.length > 0).
    //   Isso evita "finalizar tudo" se o SAP cair e retornar lista vazia.
    // -----------------------------------------------------------------------
    const seenDocEntries = filtered
      .map((o) => Number(o?.DocEntry))
      .filter((n) => Number.isFinite(n) && n > 0);

    if (seenDocEntries.length > 0) {
      const placeholders = seenDocEntries.map(() => "?").join(",");

      // Se houver prefixo (TS...), restringe ao mesmo padrão
      const prefixWhere = prefix ? " AND UPPER(TRIM(tsjn_ref)) LIKE ?" : "";
      const params = [...seenDocEntries];
      if (prefix) params.push(`${prefix.toUpperCase()}%`);

      const [upd] = await conn.query(
        `
        UPDATE importacoes
        SET
          status = 'finalizada',
          sap_status = 'bost_Close',
          last_sync_at = NOW()
        WHERE origem = 'sap'
          AND status = 'em_andamento'
          AND sap_docentry NOT IN (${placeholders})
          ${prefixWhere}
        `,
        params,
      );

      closedInHubAffected = Number(upd?.affectedRows || 0);
    }

    const recompute = await recomputeEmTransito(conn);

    await conn.commit();

    return res.json({
      meta: {
        source: "hub",
        vendorName: vendor.cardName,
        vendorCardCode: vendor.cardCode,
        resolvedBy: vendor.resolvedBy,
        prefix: prefix || "ALL",
        onlyOpen,
        dateFrom: isDateLike(dateFrom) ? dateFrom : null,
        dateTo: isDateLike(dateTo) ? dateTo : null,
        purchaseOrdersFound: pos.length,
        purchaseOrdersMatchedPrefix: filtered.length,
        importsCreated,
        importsUpdated,
        itemsSkippedNoProduct: itemsSkippedNoProductTotal,
        closedInHubAffected,
        recomputeEmTransitoAffectedRows: recompute.affectedRows,
      },
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch {}

    return res.status(err.statusCode || 500).json({
      error: {
        code: "SAP_IMPORTACOES_SYNC_PO_ERROR",
        message:
          err.message ||
          "Erro ao sincronizar pedidos de compra do SAP para Importações no Hub",
        details: err.details || null,
      },
    });
  } finally {
    conn.release();
  }
});

export default router;