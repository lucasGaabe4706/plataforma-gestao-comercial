// backend/routes/sapClientes.js
/**
 * routes/sapClientes.js
 * ------------------------------------------------------------
 * Cache de clientes do SAP (Business Partners) + formas de pagamento
 *
 * Endpoints:
 * - POST /api/sap/sync/clientes                      (sem JWT)  -> Postman/cron
 * - GET  /api/sap/clientes                           (JWT)
 * - GET  /api/sap/clientes/:cardCode/payment-methods (JWT)
 *
 * Diag (sem JWT, pra debug):
 * - GET /api/sap/diag/bp/:cardCode/payment-methods
 *
 * Observações:
 * - Seu sapRequest usa assinatura: sapRequest(path)
 * - Alguns tenants NÃO suportam expand e/ou query options no subresource.
 * - Campo "PeymentMethodCode" existe mesmo com typo (é do SAP B1).
 * - Neste tenant, o SAP pode “capar” o retorno (ex.: sempre 20), ignorando $top.
 *   Por isso, a paginação avança com skip += list.length (NÃO pageSize).
 */

import express from "express";
import db from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import { sapRequest } from "./sapClient.js";

const router = express.Router();
const dbp = db.promise();

/* -------------------------------------------------------------------------- */
/* Debug (opcional)                                                           */
/* -------------------------------------------------------------------------- */
// Se setar env SAP_CLIENTES_DEBUG_CARD_CODE=C00000057, loga RAW do subresource só pra esse BP
const DEBUG_CARD_CODE = (process.env.SAP_CLIENTES_DEBUG_CARD_CODE || "").trim();

/* -------------------------------------------------------------------------- */
/* SAP helper                                                                  */
/* -------------------------------------------------------------------------- */
async function sapGet(path) {
  try {
    return await sapRequest(path);
  } catch (e) {
    console.error("❌ [sapClientes] ERRO SAP:", {
      path,
      message: e?.message,
      statusCode: e?.statusCode,
      details: typeof e?.details === "string" ? e.details.slice(0, 400) : e?.details,
    });
    throw e;
  }
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

const onlyDigits = (v) => String(v || "").replace(/\D/g, "");

function normalizeYesNoToInt(v) {
  if (v === true) return 1;
  if (v === false) return 0;
  if (String(v).toUpperCase() === "TYES") return 1;
  return 0;
}

function odataStringLiteral(value) {
  // OData string literal: 'C00000057' com escape de aspas simples
  return `'${String(value).replace(/'/g, "''")}'`;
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

/* -------------------------------------------------------------------------- */
/* SAP: Mapa global de formas de pagamento (WizardPaymentMethods)              */
/* -------------------------------------------------------------------------- */
async function loadWizardPaymentMethodsMap() {
  const data = await sapGet(
    `/WizardPaymentMethods?$select=PaymentMethodCode,Description,Active`
  );

  const list = Array.isArray(data?.value) ? data.value : [];

  const map = new Map();
  for (const m of list) {
    map.set(String(m.PaymentMethodCode), {
      description: m.Description ?? "",
      isActive: normalizeYesNoToInt(m.Active),
    });
  }
  return map;
}

/* -------------------------------------------------------------------------- */
/* DB: UPSERT clientes cache                                                   */
/* -------------------------------------------------------------------------- */
async function upsertClientesCache(clientes) {
  if (!clientes.length) return;

  const sql = `
    INSERT INTO sap_clientes_cache
      (card_code, card_name, card_fname, cpf_cnpj, phone1, phone2, email, group_code, currency, updated_at)
    VALUES
      ${clientes.map(() => "(?,?,?,?,?,?,?,?,?,NOW())").join(",")}
    ON DUPLICATE KEY UPDATE
      card_name  = VALUES(card_name),
      card_fname = VALUES(card_fname),
      cpf_cnpj   = VALUES(cpf_cnpj),
      phone1     = VALUES(phone1),
      phone2     = VALUES(phone2),
      email      = VALUES(email),
      group_code = VALUES(group_code),
      currency   = VALUES(currency),
      updated_at = NOW()
  `;

  const params = clientes.flatMap((c) => [
    c.card_code,
    c.card_name,
    c.card_fname, // null
    c.cpf_cnpj,
    c.phone1,
    c.phone2,
    c.email,
    c.group_code,
    c.currency,
  ]);

  await dbp.query(sql, params);
}

/* -------------------------------------------------------------------------- */
/* DB: replace idempotente payment methods por cardCodes                       */
/* -------------------------------------------------------------------------- */
async function replacePaymentMethodsForCardCodes(cardCodes, pmRows) {
  if (!cardCodes.length) return;

  const inSql = cardCodes.map(() => "?").join(",");
  await dbp.query(
    `DELETE FROM sap_bp_payment_methods WHERE card_code IN (${inSql})`,
    cardCodes
  );

  if (!pmRows.length) return;

  const sql = `
    INSERT INTO sap_bp_payment_methods
      (card_code, pay_meth_cod, pay_meth_desc, is_default, is_active, updated_at)
    VALUES
      ${pmRows.map(() => "(?,?,?,?,?,NOW())").join(",")}
    ON DUPLICATE KEY UPDATE
      pay_meth_desc = VALUES(pay_meth_desc),
      is_default    = VALUES(is_default),
      is_active     = VALUES(is_active),
      updated_at    = NOW()
  `;

  const params = pmRows.flatMap((r) => [
    r.card_code,
    r.pay_meth_cod,
    r.pay_meth_desc,
    r.is_default,
    r.is_active,
  ]);

  await dbp.query(sql, params);
}

/* -------------------------------------------------------------------------- */
/* SAP: Busca métodos por sub-recurso (quando suportado)                        */
/* - tenta SEM query options primeiro                                           */
/* - fallback com $top (alguns tenants aceitam $top e rejeitam $select)         */
/* - retorna:                                                                   */
/*   - array (pode ser vazio) => chamada OK                                    */
/*   - null => subresource falhou mesmo (não suportado/bloqueado)              */
/* -------------------------------------------------------------------------- */
async function tryFetchBpPaymentMethodsBySubresource(cardCode) {
  const key = odataStringLiteral(cardCode);
  const basePath = `/BusinessPartners(${encodeURIComponent(key)})/BPPaymentMethods`;

  const extractCodes = (data) => {
    const list = Array.isArray(data?.value)
      ? data.value
      : Array.isArray(data)
        ? data
        : [];

    if (!list.length) return [];

    let codes = list
      .map((x) => x?.PaymentMethodCode ?? x?.paymentMethodCode ?? x?.Code ?? null)
      .filter(Boolean)
      .map((x) => String(x));

    if (!codes.length && list[0] && typeof list[0] === "object") {
      const keys = Object.keys(list[0]);
      const possibleKey = keys.find((k) => k.toLowerCase().includes("method"));
      if (possibleKey) {
        codes = list
          .map((x) => x?.[possibleKey])
          .filter(Boolean)
          .map((x) => String(x));
      }
    }

    return codes;
  };

  try {
    const data = await sapGet(basePath);
    return extractCodes(data);
  } catch (err1) {
    try {
      const data2 = await sapGet(`${basePath}?$top=100`);
      return extractCodes(data2);
    } catch (err2) {
      return null;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* DIAG: retorno bruto do subresource (sem JWT)                                 */
/* -------------------------------------------------------------------------- */
router.get("/diag/bp/:cardCode/payment-methods", async (req, res) => {
  try {
    const cardCode = String(req.params.cardCode || "").trim();
    if (!cardCode) return res.status(400).json({ error: "cardCode inválido." });

    const key = odataStringLiteral(cardCode);
    const basePath = `/BusinessPartners(${encodeURIComponent(key)})/BPPaymentMethods`;

    const data = await sapGet(basePath); // sem query
    return res.json(data);
  } catch (err) {
    return res.status(err?.statusCode || 500).json({
      error: "Erro no diag do subresource BPPaymentMethods.",
      details: err?.details || err?.message || null,
    });
  }
});

/* -------------------------------------------------------------------------- */
/* POST /api/sap/sync/clientes (SEM JWT)                                        */
/* - Agora paginação é robusta contra “cap de 20”: skip += list.length          */
/* - CPF/CNPJ vem do campo Password (custom do seu SAP)                         */
/* -------------------------------------------------------------------------- */
router.post("/sync/clientes", async (req, res) => {
  try {
    const pageSize = Math.min(Number(req.body?.pageSize ?? 200) || 200, 500);
    const concurrency = Math.min(Number(req.body?.concurrency ?? 8) || 8, 20);

    const paymentMap = await loadWizardPaymentMethodsMap();

    let skip = 0;
    let fetched = 0;
    let clientesSynced = 0;
    let paymentMethodsSynced = 0;

    let subresourceSupported = true;

    while (true) {
      // ATENÇÃO:
      // - "PeymentMethodCode" é typo histórico do SAP B1 no Service Layer.
      // - CPF/CNPJ vem do campo Password (custom do seu SAP / OCRD.Password).
      const select = [
        "CardCode",
        "CardName",
        "Password",      // campo customizado com CPF/CNPJ neste SAP
        "FederalTaxID",  // campo padrão SAP B1 — fallback quando Password vazio
        "Phone1",
        "Phone2",
        "EmailAddress",
        "GroupCode",
        "Currency",
        "CardType",
        "PeymentMethodCode",
      ].join(",");

      const filter = encodeURIComponent("CardType eq 'C'");

      const endpoint =
        `/BusinessPartners?$select=${select}` +
        `&$filter=${filter}` +
        `&$top=${pageSize}&$skip=${skip}`;

      const data = await sapGet(endpoint);
      const list = Array.isArray(data?.value) ? data.value : [];

      if (!list.length) break;

      fetched += list.length;

      const clientes = list
        .map((bp) => {
          const doc = onlyDigits(bp.Password) || onlyDigits(bp.FederalTaxID);

          return {
            card_code: String(bp.CardCode || "").trim(),
            card_name: bp.CardName ?? "",
            card_fname: null,
            cpf_cnpj: doc || null,
            phone1: bp.Phone1 ?? null,
            phone2: bp.Phone2 ?? null,
            email: bp.EmailAddress ?? null,
            group_code: bp.GroupCode ?? null,
            currency: bp.Currency ?? null,

            // "Peyment..." com typo mesmo
            default_pay: bp.PeymentMethodCode ? String(bp.PeymentMethodCode) : null,
          };
        })
        .filter((c) => c.card_code && c.card_name);

      await upsertClientesCache(clientes);
      clientesSynced += clientes.length;

      const cardCodes = clientes.map((c) => c.card_code);

      // tentativa subresource (quando suportado)
      const methodsByCardCode = new Map();
      const subStats = { okCount: 0, nullCount: 0, nonEmptyCount: 0, emptyCount: 0 };

      if (subresourceSupported) {
        const results = await runWithConcurrency(cardCodes, concurrency, async (cc) => {
          const codes = await tryFetchBpPaymentMethodsBySubresource(cc);
          return { cardCode: cc, codes };
        });

        subStats.okCount = results.filter((r) => Array.isArray(r.codes)).length;
        subStats.nullCount = results.filter((r) => r.codes === null).length;
        subStats.nonEmptyCount = results.filter(
          (r) => Array.isArray(r.codes) && r.codes.length > 0
        ).length;
        subStats.emptyCount = results.filter(
          (r) => Array.isArray(r.codes) && r.codes.length === 0
        ).length;

        if (subStats.okCount === 0 && subStats.nullCount > 0) {
          subresourceSupported = false;
        } else {
          for (const r of results) {
            if (Array.isArray(r.codes) && r.codes.length) {
              methodsByCardCode.set(r.cardCode, r.codes);
            }
          }
        }
      }

      // monta pmRows com fallback
      const pmRows = [];

      for (const c of clientes) {
        let methodCodes = [];

        const fromSub = methodsByCardCode.get(c.card_code);
        if (Array.isArray(fromSub) && fromSub.length) {
          methodCodes = fromSub;
        } else {
          // fallback: só o default do BP (PeymentMethodCode)
          if (c.default_pay) methodCodes = [c.default_pay];
        }

        const defaultCode =
          c.default_pay && methodCodes.includes(c.default_pay)
            ? c.default_pay
            : methodCodes.length === 1
              ? methodCodes[0]
              : null;

        for (const code of methodCodes) {
          const info = paymentMap.get(code);

          pmRows.push({
            card_code: c.card_code,
            pay_meth_cod: code,
            pay_meth_desc: info?.description ?? "",
            is_default: defaultCode && code === defaultCode ? 1 : 0,
            is_active: info ? (info.isActive ?? 0) : 1, // se não achou no WizardPaymentMethods, assume ativo
          });
        }
      }

      await replacePaymentMethodsForCardCodes(cardCodes, pmRows);
      paymentMethodsSynced += pmRows.length;

      // ✅ PAGINAÇÃO ROBUSTA:
      // se o SAP “capar” em 20, a gente avança 20, não 200.
      skip += list.length;
    }

    console.log("✅ [sapClientes] sync end:", {
      fetched,
      clientesSynced,
      paymentMethodsSynced,
      subresourceSupported,
    });

    return res.json({
      ok: true,
      fetched,
      clientes_synced: clientesSynced,
      payment_methods_synced: paymentMethodsSynced,
      subresourceSupported,
      doc_source: "Password",
      note: subresourceSupported
        ? "Buscou payment methods via subresource quando disponível."
        : "Fallback: usando apenas PeymentMethodCode como forma permitida.",
    });
  } catch (err) {
    console.error("❌ POST /api/sap/sync/clientes:", err);
    return res.status(500).json({
      error: "Erro ao sincronizar clientes do SAP.",
      details: err?.details || err?.message || null,
    });
  }
});

/* -------------------------------------------------------------------------- */
/* GET /api/sap/clientes (JWT)                                                 */
/* -------------------------------------------------------------------------- */
router.get("/clientes", authenticate, async (req, res) => {
  try {
    const search = String(req.query.search ?? "").trim();
    const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
    const offset = Number(req.query.offset ?? 0) || 0;

    const where = [];
    const params = [];

    if (search) {
      const doc = onlyDigits(search);
      where.push(`(card_code LIKE ? OR card_name LIKE ? OR cpf_cnpj LIKE ?)`);
      params.push(`%${search}%`, `%${search}%`, `%${doc}%`);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await dbp.query(
      `
      SELECT
        card_code,
        card_name,
        card_fname,
        cpf_cnpj,
        phone1,
        email,
        updated_at
      FROM sap_clientes_cache
      ${whereSql}
      ORDER BY card_name ASC
      LIMIT ? OFFSET ?
      `,
      [...params, limit, offset]
    );

    return res.json({ limit, offset, rows: rows || [] });
  } catch (err) {
    console.error("❌ GET /api/sap/clientes:", err);
    return res.status(500).json({ error: "Erro ao consultar clientes no cache." });
  }
});

/* -------------------------------------------------------------------------- */
/* GET /api/sap/clientes/:cardCode/payment-methods (JWT)                       */
/* -------------------------------------------------------------------------- */
router.get("/clientes/:cardCode/payment-methods", authenticate, async (req, res) => {
  try {
    const cardCode = String(req.params.cardCode || "").trim();
    if (!cardCode) return res.status(400).json({ error: "cardCode inválido." });

    const [rows] = await dbp.query(
      `
      SELECT
        pay_meth_cod AS code,
        pay_meth_desc AS description,
        is_default
      FROM sap_bp_payment_methods
      WHERE card_code = ?
        AND is_active = 1
      ORDER BY is_default DESC, pay_meth_desc ASC
      `,
      [cardCode]
    );

    return res.json(rows || []);
  } catch (err) {
    console.error("❌ GET /api/sap/clientes/:cardCode/payment-methods:", err);
    return res.status(500).json({ error: "Erro ao buscar formas de pagamento do PN." });
  }
});

export default router;