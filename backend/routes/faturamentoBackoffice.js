// backend/routes/faturamentoBackoffice.js
/**
 * routes/faturamentoBackoffice.js
 * ------------------------------------------------------------
 * Objetivo:
 * - Backoffice (Letícia): listar "pedidos" enviados para faturamento
 * - Retornar payload compatível com:
 *   - FaturamentoBackoffice.tsx (lista)
 *   - FaturamentoBackofficeDetalhe.tsx (detalhe)
 *
 * ✅ NOVO (2026-02):
 * - PN (Parceiro de Negócios) checado no cache local do SAP:
 *   - sap_clientes_cache (BP)
 *   - sap_bp_payment_methods (formas de pagamento do BP)
 * - Rotas:
 *   - POST /api/faturamento/pedidos/:id/reprovar
 *   - POST /api/faturamento/pedidos/:id/enviar-sap  (REAL: cria Orders no SAP)
 *
 * ✅ AJUSTE (2026-03):
 * - GET /pedidos/:id agora devolve:
 *   - endereço_cadastro
 *   - endereço_entrega
 * - Mapeia snap_pagamento para label amigável ao usuário
 * - Não valida PayMethCod no cache local
 * - Envia direto pro SAP e captura erro do Service Layer
 *
 * ✅ CORREÇÃO:
 * - POST /pedidos/:id/enviar-sap agora recebe e repassa docDueDate corretamente
 * - Antes estava sobrescrevendo docDueDate com docDate
 *
 * ✅ NOVO:
 * - Operação triangular:
 *   - verifica PN do comprador e do recebedor
 *   - se ambos existirem, gera 2 pedidos no SAP
 *   - se faltar qualquer PN, bloqueia com mensagem específica
 */

import express from "express";
import db from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import { checkModulePermission } from "../middleware/checkModulePermission.js";
import { createSalesOrderInSAP } from "../services/sapSalesOrder.js";
import { notificar } from "../services/notificar.js";

const router = express.Router();
const dbp = db.promise();

/* ------------------------------------------------------------
   Helpers
------------------------------------------------------------ */

const onlyDigits = (v) => String(v || "").replace(/\D/g, "");

function mapDbStatusToUi(dbStatus) {
  switch (dbStatus) {
    case "enviado":
    case "em_analise":
    case "pendencia":
      return "pendente_validacao";
    case "faturado":
      return "enviado_sap";
    case "cancelado":
      return "reprovado";
    default:
      return "pendente_validacao";
  }
}

function mapUiStatusToDb(uiStatus) {
  switch (uiStatus) {
    case "pendente_validacao":
      return ["enviado", "em_analise", "pendencia"];
    case "enviado_sap":
      return ["faturado"];
    case "reprovado":
      return ["cancelado"];
    case "aprovado":
      return ["em_analise"];
    case "erro_sap":
      return ["pendencia"];
    default:
      return null;
  }
}


function mapEntregaFormaDbToUi(entregaFormaDb) {
  if (!entregaFormaDb) return null;

  if (
    entregaFormaDb === "cliente_retira_escritorio" ||
    entregaFormaDb === "transportadora_retira_escritorio"
  ) {
    return "retira_escritorio";
  }

  if (entregaFormaDb === "cliente_retira_armazem") {
    return "cliente_retira_armazem";
  }

  if (entregaFormaDb === "transportadora_retira_armazem") {
    return "transportadora_retira_armazem";
  }

  return "retira_escritorio";
}

function mapPagamentoDbToUi(pagamento) {
  const value = String(pagamento || "").trim().toLowerCase();
  if (!value) return "";

  const map = {
    debito_avista: "Débito à vista",
    credito_avista: "Crédito à vista",
    credito_1x: "Crédito 1x",
    credito_2x: "Crédito 2x",
    credito_3x: "Crédito 3x",
    credito_4x: "Crédito 4x",
    credito_5x: "Crédito 5x",
    credito_6x: "Crédito 6x",
    credito_7x: "Crédito 7x",
    credito_8x: "Crédito 8x",
    credito_9x: "Crédito 9x",
    credito_10x: "Crédito 10x",
    credito_11x: "Crédito 11x",
    credito_12x: "Crédito 12x",
    pix: "PIX",
    boleto: "Boleto",
    boleto_avista: "Boleto à vista",
    boleto_15_dias: "Boleto 15 dias",
    boleto_30_dias: "Boleto 30 dias",
    transferencia: "Transferência",
    transferencia_bancaria: "Transferência bancária",
    deposito: "Depósito",
    faturado: "Faturado",
    a_prazo: "A prazo",
    avista: "À vista",
    a_vista: "À vista",
  };

  if (map[value]) return map[value];

  return String(pagamento)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function todayYYYYMMDD() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function firstEnvCode(raw, fallback) {
  const v = String(raw || "").trim();
  if (!v) return fallback;
  return v.split(",")[0].trim() || fallback;
}

function normalizeDateOnly(value) {
  return String(value || "").trim().slice(0, 10);
}

function isValidYYYYMMDD(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "").trim());
}

function boolFromDb(value) {
  return Number(value ?? 0) === 1 || String(value ?? "").toLowerCase() === "true";
}

function buildPnNotFound() {
  return {
    status: "not_found",
    cardCode: "",
    paymentMethods: [],
  };
}

/* ------------------------------------------------------------
   PN helpers (cache local SAP)
------------------------------------------------------------ */

async function getPnFromCacheByCnpjCpf(cnpjCpfRaw) {
  const doc = onlyDigits(cnpjCpfRaw);
  if (![11, 14].includes(doc.length)) return null;

  const [[bp]] = await dbp.query(
    `
    SELECT card_code, card_name
    FROM sap_clientes_cache
    WHERE cpf_cnpj = ?
    LIMIT 1
    `,
    [doc]
  );

  return bp || null;
}

async function getBpPaymentMethods(cardCode) {
  if (!cardCode) return [];

  const [rows] = await dbp.query(
    `
    SELECT
      pay_meth_cod AS code,
      pay_meth_desc AS \`desc\`,
      is_default AS isDefault,
      is_active AS isActive
    FROM sap_bp_payment_methods
    WHERE card_code = ?
    ORDER BY is_default DESC, pay_meth_desc ASC
    `,
    [String(cardCode)]
  );

  return (rows || [])
    .filter((r) => Number(r.isActive) === 1)
    .map((r) => ({
      code: String(r.code),
      desc: String(r.desc || ""),
      isDefault: Number(r.isDefault) === 1,
    }));
}

async function buildPnBlock(cnpjCpfRaw) {
  const bp = await getPnFromCacheByCnpjCpf(cnpjCpfRaw);
  if (!bp) {
    return buildPnNotFound();
  }

  let paymentMethods = [];
  try {
    paymentMethods = await getBpPaymentMethods(bp.card_code);
  } catch (err) {
    console.error("⚠️ buildPnBlock: erro ao buscar formas de pagamento:", err.message);
  }

  return {
    status: "found",
    cardCode: String(bp.card_code),
    paymentMethods,
  };
}

/* ------------------------------------------------------------
   Middlewares
------------------------------------------------------------ */

router.use(authenticate);

/* ------------------------------------------------------------
   GET /pedidos
------------------------------------------------------------ */
router.get("/pedidos", checkModulePermission("backoffice"), async (req, res) => {
  try {
    const { status } = req.query;
    const dbStatuses = status ? mapUiStatusToDb(String(status)) : null;

    let sql = `
  SELECT
    fe.id_envio AS id,
    fe.id_proposta,
    fe.status AS db_status,

    u.nome AS vendedor_nome,
    u.foto AS vendedor_foto,

    fe.snap_nome_cliente AS cliente,
    fe.snap_cpf_cnpj AS cnpj,
    fe.snap_modalidade AS modalidade,
    fe.snap_valor_total AS total,

    fe.criado_em AS created_at,

    fe.snap_pagamento AS pagamento,
    fe.frete_cliente_forma AS frete_pagador,
    fe.triangular
  FROM faturamento_envios fe
  LEFT JOIN users u ON u.id_user = fe.id_vendedor
  WHERE 1=1
`;

    const params = [];

    if (Array.isArray(dbStatuses) && dbStatuses.length > 0) {
      sql += ` AND fe.status IN (${dbStatuses.map(() => "?").join(",")}) `;
      params.push(...dbStatuses);
    }

    sql += ` ORDER BY fe.criado_em DESC LIMIT 500 `;

    const [rows] = await dbp.query(sql, params);

    const items = (rows || []).map((r) => ({
  id: Number(r.id),
  id_proposta: Number(r.id_proposta),

  vendedor_nome: r.vendedor_nome ?? "—",
  vendedor_foto: r.vendedor_foto ?? null,

  cliente: r.cliente ?? "—",
  cnpj: r.cnpj ?? null,
  modalidade: r.modalidade ?? null,
  total: Number(r.total ?? 0),
  created_at: r.created_at
    ? new Date(r.created_at).toISOString()
    : new Date().toISOString(),
  status: mapDbStatusToUi(r.db_status),

  pagamento: mapPagamentoDbToUi(r.pagamento),
  frete_pagador: r.frete_pagador ?? null,
  triangular: boolFromDb(r.triangular),
}));

    return res.json(items);
  } catch (err) {
    console.error("❌ GET /api/faturamento/pedidos:", err);
    return res
      .status(500)
      .json({ error: "Erro ao listar pedidos do backoffice." });
  }
});

/* ------------------------------------------------------------
   GET /pedidos/:id (detalhe)
------------------------------------------------------------ */
router.get("/pedidos/:id", checkModulePermission("backoffice"), async (req, res) => {
  try {

    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "ID inválido." });
    }

    const [envRows] = await dbp.query(
      `
      SELECT
        fe.*,
        u.nome AS vendedor_nome,
        u.foto AS vendedor_foto,
        p.pdf_path AS proposta_pdf_path
      FROM faturamento_envios fe
      JOIN users u ON u.id_user = fe.id_vendedor
      LEFT JOIN propostas p ON p.id_proposta = fe.id_proposta
      WHERE fe.id_envio = ?
      LIMIT 1
      `,
      [id]
    );

    const envio = envRows?.[0];
    if (!envio) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }

    const [itRows] = await dbp.query(
      `
      SELECT
        id_item_envio,
        id_produto,
        part_number,
        nome_produto,
        descricao,
        quantidade,
        preco_base,
        preco_aplicado,
        total_item,
        prazo,
        criado_em
      FROM faturamento_envio_itens
      WHERE id_envio = ?
      ORDER BY id_item_envio ASC
      `,
      [id]
    );

    const triangular = boolFromDb(envio.triangular);

    const pnComprador = await buildPnBlock(envio.snap_cpf_cnpj);
    const pnRecebedor = triangular
      ? await buildPnBlock(envio.rec_cpfCnpj)
      : buildPnNotFound();

    const enderecoCadastro = {
      cep: envio.snap_cep ?? "",
      logradouro: envio.snap_logradouro ?? "",
      numero: envio.snap_numero ?? "",
      complemento: envio.snap_complemento ?? "",
      bairro: envio.snap_bairro ?? "",
      cidade: envio.snap_cidade ?? "",
      uf: envio.snap_uf ?? "",
    };

    const enderecoEntrega =
      triangular
        ? {
            nome: envio.rec_nome ?? "",
            cep: envio.rec_cep ?? "",
            logradouro: envio.rec_logradouro ?? "",
            numero: envio.rec_numero ?? "",
            complemento: envio.rec_complemento ?? "",
            bairro: envio.rec_bairro ?? "",
            cidade: envio.rec_cidade ?? "",
            uf: envio.rec_uf ?? "",
          }
        : {
            nome: envio.snap_nome_cliente ?? "",
            cep: envio.snap_cep ?? "",
            logradouro: envio.snap_logradouro ?? "",
            numero: envio.snap_numero ?? "",
            complemento: envio.snap_complemento ?? "",
            bairro: envio.snap_bairro ?? "",
            cidade: envio.snap_cidade ?? "",
            uf: envio.snap_uf ?? "",
          };

    return res.json({
      id: Number(envio.id_envio),
      id_proposta: Number(envio.id_proposta),
      vendedor_nome: envio.vendedor_nome ?? "—",
      vendedor_foto: envio.vendedor_foto ?? null,
      cliente: envio.snap_nome_cliente ?? "",
      cnpj: envio.snap_cpf_cnpj ?? "",
      modalidade: envio.snap_modalidade ?? "",
      total: Number(envio.snap_valor_total ?? 0),

      created_at: envio.criado_em
        ? new Date(envio.criado_em).toISOString()
        : new Date().toISOString(),

      status: mapDbStatusToUi(envio.status),
      triangular,

      pagamento: mapPagamentoDbToUi(envio.snap_pagamento),
      frete_pagador: envio.frete_cliente_forma ?? "",

      contato: {
        nome: envio.contato_nome ?? "",
        email: envio.contato_email ?? "",
        telefone: envio.contato_telefone ?? "",
      },

      financeiro: {
        email: envio.fin_email ?? "",
        telefone: envio.fin_telefone ?? "",
      },

      observacoes: envio.snap_observacoes ?? "",
      observacoes_editadas: boolFromDb(envio.snap_observacoes_editadas),
      observacoes_alerta_backoffice: String(envio.snap_observacoes_alerta ?? ""),

      comprador: {
        nome: envio.snap_nome_cliente ?? "",
        documento: envio.snap_cpf_cnpj ?? "",
      },

      recebedor: triangular
        ? {
            nome: envio.rec_nome ?? "",
            documento: envio.rec_cpfCnpj ?? "",
          }
        : null,

      entrega: {
        forma: mapEntregaFormaDbToUi(envio.entrega_forma),
        transportadora_nome: envio.entrega_transp_nome ?? "",
        transportadora_cnpj: envio.entrega_transp_cnpj ?? "",
      },

      endereco_cadastro: enderecoCadastro,
      endereco_entrega: enderecoEntrega,

      itens: (itRows || []).map((it) => ({
        partNumber: it.part_number ?? "",
        nome: it.nome_produto ?? "",
        descricao: it.descricao ?? "",
        qtd: Number(it.quantidade ?? 0),
        unit: Number(it.preco_aplicado ?? 0),
        total: Number(it.total_item ?? 0),
      })),

      // compat legado do front atual
      pn: {
        status: pnComprador.status,
        cardCode: pnComprador.cardCode,
        paymentMethods: pnComprador.paymentMethods,
        triangular,
        comprador: pnComprador,
        recebedor: triangular ? pnRecebedor : null,
      },

      proposta_pdf_path: envio.proposta_pdf_path ?? null,

      sap: {
        docEntry: envio.sap_docentry ? String(envio.sap_docentry) : "",
        mensagem: envio.sap_mensagem ? String(envio.sap_mensagem) : "",
        last_try_at: envio.sap_last_try_at
          ? new Date(envio.sap_last_try_at).toISOString()
          : "",
      },
    });
  } catch (err) {
    console.error("❌ GET /api/faturamento/pedidos/:id:", err);
    return res
      .status(500)
      .json({ error: "Erro ao carregar detalhe do pedido." });
  }
});

/* ------------------------------------------------------------
   POST /pedidos/:id/reprovar
------------------------------------------------------------ */
router.post("/pedidos/:id/reprovar", checkModulePermission("backoffice"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "ID inválido." });
    }

    const motivo = String(req.body?.motivo || "").trim();
    if (motivo.length < 5) {
      return res
        .status(400)
        .json({ error: "Informe um motivo (mín. 5 caracteres)." });
    }

    const conn = await dbp.getConnection();

    try {
      await conn.beginTransaction();

      const [[envio]] = await conn.query(
        `SELECT id_proposta FROM faturamento_envios WHERE id_envio = ? LIMIT 1`,
        [id]
      );

      if (!envio) {
        await conn.rollback();
        conn.release();
        return res.status(404).json({ error: "Pedido não encontrado." });
      }

      await conn.query(
        `UPDATE faturamento_envios SET status='cancelado', atualizado_em=NOW() WHERE id_envio = ?`,
        [id]
      );

      await conn.query(
        `
        INSERT INTO workflow_faturamento
          (id_proposta, etapa, acao, observacao, id_responsavel, data_acao)
        VALUES
          (?, 'analise_backoffice', 'reprovado', ?, ?, NOW())
        `,
        [Number(envio.id_proposta), motivo, Number(req.user.id_user)]
      );

      await conn.commit();
      conn.release();

      return res.json({ ok: true });
    } catch (e) {
      try {
        await conn.rollback();
      } catch (_) {}
      conn.release();
      throw e;
    }
  } catch (err) {
    console.error("❌ POST /api/faturamento/pedidos/:id/reprovar:", err);
    return res.status(500).json({ error: "Erro ao reprovar pedido." });
  }
});

/* ------------------------------------------------------------
   POST /pedidos/:id/enviar-sap
   Body: {
     groupNum: number,
     docDueDate: "YYYY-MM-DD",
     salesPersonCode?: number
   }
------------------------------------------------------------ */
router.post("/pedidos/:id/enviar-sap", checkModulePermission("backoffice"), async (req, res) => {
  try {
    const isSapPrd = String(process.env.SAP_COMPANY_DB || "").includes("_PRD");
const allowSapPrd = String(process.env.ALLOW_SAP_PRD || "").trim() === "true";

if (isSapPrd && !allowSapPrd) {
  return res.status(400).json({
    error: "Bloqueado: envio para SAP em PRD desativado. Troque para HML.",
  });
}

    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "ID inválido." });
    }

    const groupNum = Number(req.body?.groupNum);
    const docDueDate = normalizeDateOnly(req.body?.docDueDate);
    const salesPersonCodeRaw = req.body?.salesPersonCode;
    const salesPersonCode =
      salesPersonCodeRaw === null ||
      salesPersonCodeRaw === undefined ||
      String(salesPersonCodeRaw).trim() === ""
        ? null
        : Number(salesPersonCodeRaw);

    if (!Number.isFinite(groupNum)) {
      return res.status(400).json({
        error: "Selecione a condição de pagamento.",
      });
    }

    if (!docDueDate) {
      return res.status(400).json({
        error: "Informe a data de entrega.",
      });
    }

    if (!isValidYYYYMMDD(docDueDate)) {
      return res.status(400).json({
        error: "Data de entrega inválida. Use o formato YYYY-MM-DD.",
      });
    }

    if (
      salesPersonCode !== null &&
      (!Number.isFinite(salesPersonCode) || salesPersonCode < 0)
    ) {
      return res.status(400).json({
        error: "Vendedor SAP inválido.",
      });
    }

    const [[envio]] = await dbp.query(
      `
      SELECT *
      FROM faturamento_envios
      WHERE id_envio = ?
      LIMIT 1
      `,
      [id]
    );

    if (!envio) {
      return res.status(404).json({ error: "Pedido não encontrado." });
    }

    if (envio.sap_docentry) {
      return res.json({
        ok: true,
        docEntry: String(envio.sap_docentry),
        docNum: envio.sap_docnum ? String(envio.sap_docnum) : "",
        mensagem: "Pedido já estava enviado ao SAP.",
        alreadySent: true,
      });
    }

    const triangular = boolFromDb(envio.triangular);

    const pnComprador = await buildPnBlock(envio.snap_cpf_cnpj);
    const pnRecebedor = triangular
      ? await buildPnBlock(envio.rec_cpfCnpj)
      : null;

    if (!triangular) {
      if (pnComprador.status !== "found" || !pnComprador.cardCode) {
        return res.status(400).json({
          error:
            "PN do comprador não encontrado no cache do SAP. Clique em 'Atualizar do SAP' e tente novamente.",
          code: "PN_COMPRADOR_NOT_FOUND_CACHE",
        });
      }
    } else {
      const compradorOk = pnComprador.status === "found" && !!pnComprador.cardCode;
      const recebedorOk =
        pnRecebedor &&
        pnRecebedor.status === "found" &&
        !!pnRecebedor.cardCode;

      if (!compradorOk && !recebedorOk) {
        return res.status(400).json({
          error:
            "PN do comprador e do recebedor não encontrados no cache do SAP. Atualize do SAP e tente novamente.",
          code: "PN_COMPRADOR_E_RECEBEDOR_NOT_FOUND_CACHE",
        });
      }

      if (!compradorOk) {
        return res.status(400).json({
          error:
            "PN do comprador não encontrado no cache do SAP. Atualize do SAP e tente novamente.",
          code: "PN_COMPRADOR_NOT_FOUND_CACHE",
        });
      }

      if (!recebedorOk) {
        return res.status(400).json({
          error:
            "PN do recebedor não encontrado no cache do SAP. Atualize do SAP e tente novamente.",
          code: "PN_RECEBEDOR_NOT_FOUND_CACHE",
        });
      }
    }

    const [itRows] = await dbp.query(
      `
      SELECT
        part_number,
        quantidade,
        preco_aplicado,
        preco_base
      FROM faturamento_envio_itens
      WHERE id_envio = ?
      ORDER BY id_item_envio ASC
      `,
      [id]
    );

    if (!itRows?.length) {
      return res.status(400).json({ error: "Pedido sem itens para envio." });
    }

    const warehouseCode = firstEnvCode(
      process.env.SAP_WAREHOUSE_RESERVED,
      "04_VENDA"
    );

    const lines = itRows.map((it, idx) => {
      const itemCode = String(it.part_number || "").trim();
      const quantity = Number(it.quantidade || 0);
      const unitPrice = Number(it.preco_aplicado ?? it.preco_base ?? 0);

      if (!itemCode) {
        const e = new Error(`Item ${idx + 1} sem part_number (ItemCode SAP).`);
        e.httpStatus = 400;
        throw e;
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        const e = new Error(`Item ${idx + 1} com quantidade inválida.`);
        e.httpStatus = 400;
        throw e;
      }

      return {
        itemCode,
        quantity,
        unitPrice,
        warehouseCode,
      };
    });

    const docDate = todayYYYYMMDD();

    await dbp.query(
      `UPDATE faturamento_envios SET sap_last_try_at = NOW() WHERE id_envio = ?`,
      [id]
    );

    let sapRespComprador = null;
    let sapRespRecebedor = null;

    try {
      sapRespComprador = await createSalesOrderInSAP({
        cardCode: pnComprador.cardCode,
        docDate,
        docDueDate,
        comments: triangular
          ? `Hub: faturamento_envios#${id} proposta#${envio.id_proposta} | Pedido comprador`
          : `Hub: faturamento_envios#${id} proposta#${envio.id_proposta}`,
        groupNum,
        salesPersonCode,
        lines,
      });

      if (triangular) {
        sapRespRecebedor = await createSalesOrderInSAP({
          cardCode: pnRecebedor.cardCode,
          docDate,
          docDueDate,
          comments: `Hub: faturamento_envios#${id} proposta#${envio.id_proposta} | Pedido recebedor triangular`,
          groupNum,
          salesPersonCode,
          lines,
        });
      }
    } catch (err) {
      const msgBase =
        err?.details?.error?.message?.value ||
        err?.message ||
        "Erro ao criar pedido no SAP.";

      const extraContext = triangular && sapRespComprador && !sapRespRecebedor
        ? ` | ATENÇÃO: pedido do comprador já foi criado no SAP. DocEntry=${sapRespComprador?.DocEntry ?? ""} DocNum=${sapRespComprador?.DocNum ?? ""}. O pedido do recebedor falhou e exige ação manual.`
        : "";

      const msg = `${String(msgBase)}${extraContext}`;

      await dbp.query(
        `
        UPDATE faturamento_envios
        SET
          sap_status='erro_sap',
          sap_mensagem=?,
          sap_last_try_at=NOW(),
          atualizado_em=NOW()
        WHERE id_envio=?
        `,
        [String(msg).slice(0, 5000), id]
      );

      return res.status(400).json({
        error: "SAP rejeitou o pedido.",
        detail: msg,
        code: "SAP_REJECTED",
      });
    }

    const docEntryComprador = sapRespComprador?.DocEntry ?? null;
    const docNumComprador = sapRespComprador?.DocNum ?? null;

    const docEntryRecebedor = sapRespRecebedor?.DocEntry ?? null;
    const docNumRecebedor = sapRespRecebedor?.DocNum ?? null;

    const mensagemSucesso = triangular
      ? `Criado no SAP com sucesso. Comprador: DocEntry=${docEntryComprador || ""} DocNum=${docNumComprador || ""}. Recebedor: DocEntry=${docEntryRecebedor || ""} DocNum=${docNumRecebedor || ""}.`
      : "Criado no SAP com sucesso.";

    await dbp.query(
      `
      UPDATE faturamento_envios
      SET
        status='faturado',
        sap_docentry=?,
        sap_docnum=?,
        sap_status='enviado_sap',
        sap_mensagem=?,
        sap_last_try_at=NOW(),
        atualizado_em=NOW()
      WHERE id_envio=?
      `,
      [docEntryComprador, docNumComprador, mensagemSucesso, id]
    );

    await dbp.query(
      `
      INSERT INTO workflow_faturamento
        (id_proposta, etapa, acao, observacao, id_responsavel, data_acao)
      VALUES
        (?, 'analise_backoffice', 'enviado_sap', ?, ?, NOW())
      `,
      [
        Number(envio.id_proposta),
        triangular
          ? `SAP Orders criados. Comprador: DocEntry=${docEntryComprador || ""} DocNum=${docNumComprador || ""}. Recebedor: DocEntry=${docEntryRecebedor || ""} DocNum=${docNumRecebedor || ""}. GroupNum=${groupNum} DocDueDate=${docDueDate}`
          : `SAP Orders criado. DocEntry=${docEntryComprador || ""} DocNum=${docNumComprador || ""} GroupNum=${groupNum} DocDueDate=${docDueDate}`,
        Number(req.user.id_user),
      ]
    );

    // Notificar o vendedor que o pedido foi enviado ao SAP
    if (envio.id_vendedor) {
      try {
        const [[prop]] = await dbp.query(
          `SELECT numero_proposta FROM propostas WHERE id_proposta = ? LIMIT 1`,
          [envio.id_proposta]
        );
        const numeroProposta = prop?.numero_proposta || `#${envio.id_proposta}`;
        await notificar(envio.id_vendedor, {
          titulo: "Pedido enviado ao SAP",
          mensagem: `Seu pedido referente à proposta ${numeroProposta} foi enviado ao SAP com sucesso pelo backoffice.`,
        });
      } catch (notifErr) {
        console.error("Falha ao notificar vendedor (envio SAP):", notifErr);
      }
    }

    return res.json({
      ok: true,
      triangular,
      docEntry: docEntryComprador ? String(docEntryComprador) : "",
      docNum: docNumComprador ? String(docNumComprador) : "",
      docEntryComprador: docEntryComprador ? String(docEntryComprador) : "",
      docNumComprador: docNumComprador ? String(docNumComprador) : "",
      docEntryRecebedor: docEntryRecebedor ? String(docEntryRecebedor) : "",
      docNumRecebedor: docNumRecebedor ? String(docNumRecebedor) : "",
      mensagem: mensagemSucesso,
    });
  } catch (err) {
    console.error("❌ POST /api/faturamento/pedidos/:id/enviar-sap:", err);

    const status =
      err?.httpStatus && Number(err.httpStatus)
        ? Number(err.httpStatus)
        : 500;

    return res
      .status(status)
      .json({ error: err?.message || "Erro ao enviar para o SAP." });
  }
});

export default router;