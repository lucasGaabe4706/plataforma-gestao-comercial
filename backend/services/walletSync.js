import db from "../db.js";
import { sapRequest } from "../routes/sapClient.js";

/**
 * walletSync.js
 * ------------------------------------------------------------
 * Objetivo:
 * - Sincronizar o wallet oficial do SAP para a tabela local sap_wallet_orders
 *
 * Regra validada contra o SAP:
 * - Pedido não cancelado
 * - BPL = "Teison Brasil Ltda - SC"
 * - Linha com LineStatus = "bost_Open"
 * - Usage permitido = 10, 14, 24
 * - Valor aberto da linha:
 *      (LineTotal / Quantity) * RemainingOpenQuantity
 *   fallback para OpenAmount quando necessário
 *
 * Estratégia:
 * - Busca DocEntry paginado no SAP
 * - Lê cada pedido individualmente
 * - Calcula o total válido do pedido
 * - Faz UPSERT em sap_wallet_orders
 * - Remove da tabela local os pedidos que não fazem mais parte do wallet
 */

const BPL_ALVO = "Teison Brasil Ltda - SC";
const USAGES_VALIDOS = ["10", "14", "24"];
const PAGE_SIZE = 20;

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function calcularValorAbertoLinha(linha) {
  const quantity = toNumber(linha?.Quantity);
  const remainingOpenQuantity = toNumber(linha?.RemainingOpenQuantity);
  const lineTotal = toNumber(linha?.LineTotal);
  const openAmount = toNumber(linha?.OpenAmount);

  // Regra principal validada com o SAP
  if (quantity > 0 && remainingOpenQuantity >= 0) {
    const valorUnitario = lineTotal / quantity;
    return Number((valorUnitario * remainingOpenQuantity).toFixed(2));
  }

  // Fallback
  return Number(openAmount.toFixed(2));
}

async function buscarDocEntriesWallet() {
  let skip = 0;
  let allOrders = [];

  while (true) {
    const response = await sapRequest(
      `/Orders?$select=DocEntry&$filter=Cancelled eq 'tNO'&$top=${PAGE_SIZE}&$skip=${skip}`
    );

    const data = Array.isArray(response?.value) ? response.value : [];
    allOrders = allOrders.concat(data);

    if (data.length < PAGE_SIZE) break;
    skip += PAGE_SIZE;
  }

  return allOrders;
}

function extrairPedidoValido(doc) {
  if (String(doc?.BPLName || "").trim() !== BPL_ALVO) {
    return null;
  }

  const linhas = Array.isArray(doc?.DocumentLines) ? doc.DocumentLines : [];

  const linhasValidas = [];

  for (const linha of linhas) {
    if (String(linha?.LineStatus || "") !== "bost_Open") continue;

    const usage = String(linha?.Usage || "");
    if (!USAGES_VALIDOS.includes(usage)) continue;

    const valorAbertoLinha = calcularValorAbertoLinha(linha);

    linhasValidas.push({
      lineNum: linha?.LineNum ?? null,
      itemCode: linha?.ItemCode || null,
      itemDescription: linha?.ItemDescription || null,
      usage,
      projectCode: linha?.ProjectCode || null,
      quantity: toNumber(linha?.Quantity),
      remainingOpenQuantity: toNumber(linha?.RemainingOpenQuantity),
      lineTotal: toNumber(linha?.LineTotal),
      openAmountSap: toNumber(linha?.OpenAmount),
      valorAbertoCalculado: valorAbertoLinha,
    });
  }

  if (!linhasValidas.length) {
    return null;
  }

  const totalOpenAmount = Number(
    linhasValidas
      .reduce((acc, linha) => acc + toNumber(linha.valorAbertoCalculado), 0)
      .toFixed(2)
  );

  return {
    sap_docentry: Number(doc.DocEntry),
    sap_docnum: Number(doc.DocNum),
    card_code: String(doc.CardCode || ""),
    card_name: String(doc.CardName || ""),
    bpl_name: String(doc.BPLName || ""),
    doc_date: doc.DocDate ? String(doc.DocDate).slice(0, 10) : null,
    doc_due_date: doc.DocDueDate ? String(doc.DocDueDate).slice(0, 10) : null,
    total_open_amount: totalOpenAmount,
    line_count: linhasValidas.length,
    payload_json: JSON.stringify({
      docEntry: doc.DocEntry,
      docNum: doc.DocNum,
      cardCode: doc.CardCode,
      cardName: doc.CardName,
      bplName: doc.BPLName,
      paymentMethod: doc.PaymentMethod || null,
      comments: doc.Comments || null,
      observacoes: doc.U_Observacoes || null,
      openingRemarks: doc.OpeningRemarks || null,
      linhas: linhasValidas,
    }),
  };
}

export async function syncWallet() {
  const dbp = db.promise();

  const docEntries = await buscarDocEntriesWallet();

  const pedidosValidos = [];
  const sapDocEntriesValidos = [];

  for (const order of docEntries) {
    const docEntry = Number(order?.DocEntry || 0);
    if (!docEntry) continue;

    const doc = await sapRequest(`/Orders(${docEntry})`);
    const pedido = extrairPedidoValido(doc);

    if (!pedido) continue;

    pedidosValidos.push(pedido);
    sapDocEntriesValidos.push(pedido.sap_docentry);
  }

  const conn = await dbp.getConnection();

  try {
    await conn.beginTransaction();

    // 1) UPSERT dos pedidos válidos
    for (const pedido of pedidosValidos) {
      await conn.query(
        `
        INSERT INTO sap_wallet_orders (
          sap_docentry,
          sap_docnum,
          card_code,
          card_name,
          bpl_name,
          doc_date,
          doc_due_date,
          total_open_amount,
          line_count,
          payload_json,
          synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE
          sap_docnum = VALUES(sap_docnum),
          card_code = VALUES(card_code),
          card_name = VALUES(card_name),
          bpl_name = VALUES(bpl_name),
          doc_date = VALUES(doc_date),
          doc_due_date = VALUES(doc_due_date),
          total_open_amount = VALUES(total_open_amount),
          line_count = VALUES(line_count),
          payload_json = VALUES(payload_json),
          synced_at = NOW(),
          updated_at = NOW()
        `,
        [
          pedido.sap_docentry,
          pedido.sap_docnum,
          pedido.card_code,
          pedido.card_name,
          pedido.bpl_name,
          pedido.doc_date,
          pedido.doc_due_date,
          pedido.total_open_amount,
          pedido.line_count,
          pedido.payload_json,
        ]
      );
    }

    // 2) Remover do cache local o que saiu do wallet
    if (sapDocEntriesValidos.length > 0) {
      const placeholders = sapDocEntriesValidos.map(() => "?").join(",");
      await conn.query(
        `
        DELETE FROM sap_wallet_orders
        WHERE sap_docentry NOT IN (${placeholders})
        `,
        sapDocEntriesValidos
      );
    } else {
      // Se nenhum pedido válido sobrou, zera a tabela
      await conn.query(`DELETE FROM sap_wallet_orders`);
    }

    await conn.commit();

    const totalGeral = Number(
      pedidosValidos
        .reduce((acc, pedido) => acc + toNumber(pedido.total_open_amount), 0)
        .toFixed(2)
    );

    return {
      ok: true,
      filtro_bpl: BPL_ALVO,
      usages_validos: USAGES_VALIDOS,
      pedidos_lidos_sap: docEntries.length,
      pedidos_validos_wallet: pedidosValidos.length,
      total_wallet: totalGeral,
      total_wallet_formatado: totalGeral.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      }),
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}