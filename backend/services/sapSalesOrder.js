// backend/services/sapSalesOrder.js
/*
 * Cria Pedido de Venda (Orders) no SAP via Service Layer.
 * ------------------------------------------------------------
 * Objetivo:
 * - Montar o payload do Orders
 * - Enviar para o SAP via Service Layer
 * - Logar payload e resposta para validação de campos críticos
 *
 * ✅ AJUSTE:
 * - Agora consome salesPersonCode
 * - Envia SalesPersonCode no payload quando informado
 */

import { sapRequest } from "../routes/sapClient.js";

function extractSapError(err) {
  const status = err?.statusCode || err?.httpStatus || err?.status || 500;
  const details = err?.details;

  const sapValue =
    details?.error?.message?.value ||
    details?.error?.message ||
    (typeof details === "string" ? details : "");

  const sapCode = details?.error?.code;

  const msg =
    (sapValue ? String(sapValue) : "") ||
    (err?.message ? String(err.message) : "") ||
    "Falha desconhecida ao consultar SAP Service Layer.";

  return {
    status: Number(status) || 500,
    sapCode: sapCode ? String(sapCode) : "",
    message: msg,
    details,
  };
}

function normalizeDateOnly(value) {
  return String(value || "").trim().slice(0, 10);
}

async function getBpCurrency(cardCode) {
  const bp = await sapRequest(
    `/BusinessPartners('${encodeURIComponent(cardCode)}')?$select=Currency`,
    {
      method: "GET",
    }
  );

  const cur = bp?.Currency ? String(bp.Currency).trim() : "";
  return cur || "";
}

export async function createSalesOrderInSAP({
  cardCode,
  docDate,
  docDueDate,
  comments,
  paymentMethodCode,
  paymentMethodObs,
  groupNum,
  salesPersonCode,
  lines,
}) {
  try {
    const safeCardCode = String(cardCode || "").trim();
    const safeDocDate = normalizeDateOnly(docDate);
    const safeDocDueDate = normalizeDateOnly(docDueDate || docDate);
    const safePayMethod = String(paymentMethodCode || "").trim();
    const safePaymentObs = String(paymentMethodObs || "").trim();

    const parsedGroupNum =
      groupNum === undefined || groupNum === null || String(groupNum).trim() === ""
        ? null
        : Number(groupNum);

    const parsedSalesPersonCode =
      salesPersonCode === undefined ||
      salesPersonCode === null ||
      String(salesPersonCode).trim() === ""
        ? null
        : Number(salesPersonCode);

    if (!safeCardCode) {
      throw new Error("cardCode é obrigatório para criar o pedido no SAP.");
    }

    if (!safeDocDate) {
      throw new Error("docDate é obrigatório para criar o pedido no SAP.");
    }

    if (!safeDocDueDate) {
      throw new Error("docDueDate é obrigatório para criar o pedido no SAP.");
    }

    if (!Array.isArray(lines) || lines.length === 0) {
      throw new Error("O pedido precisa ter ao menos uma linha.");
    }

    if (parsedGroupNum !== null && !Number.isFinite(parsedGroupNum)) {
      throw new Error("groupNum inválido para envio ao SAP.");
    }

    if (
      parsedSalesPersonCode !== null &&
      (!Number.isFinite(parsedSalesPersonCode) || parsedSalesPersonCode < 0)
    ) {
      throw new Error("salesPersonCode inválido para envio ao SAP.");
    }

    const bpCurrency = await getBpCurrency(safeCardCode);

    const payload = {
      CardCode: safeCardCode,
      BPL_IDAssignedToInvoice: 4,
      DocDate: safeDocDate,
      DocDueDate: safeDocDueDate,
      TaxDate: safeDocDate,
      U_Departamento: "01",
      Comments: `${String(comments || "").trim()} | PayMethCod=${safePayMethod} | ObsPgto=${safePaymentObs}`,
      DocumentLines: lines.map((l, idx) => {
        const itemCode = String(l.itemCode || "").trim();
        const quantity = Number(l.quantity);
        const unitPrice = Number(l.unitPrice);
        const warehouseCode = String(l.warehouseCode || "").trim();

        if (!itemCode) {
          throw new Error(`Linha ${idx + 1}: ItemCode ausente.`);
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new Error(`Linha ${idx + 1}: Quantity inválida.`);
        }

        if (!Number.isFinite(unitPrice) || unitPrice < 0) {
          throw new Error(`Linha ${idx + 1}: UnitPrice inválido.`);
        }

        if (!warehouseCode) {
          throw new Error(`Linha ${idx + 1}: WarehouseCode ausente.`);
        }

        return {
          ItemCode: itemCode,
          Quantity: quantity,
          UnitPrice: unitPrice,
          WarehouseCode: warehouseCode,
        };
      }),
    };

    if (safePayMethod) {
      payload.PaymentMethod = safePayMethod;
    }

    if (parsedGroupNum !== null) {
      payload.PaymentGroupCode = parsedGroupNum;
    }

    if (parsedSalesPersonCode !== null) {
      payload.SalesPersonCode = parsedSalesPersonCode;
    }

    if (bpCurrency) {
      payload.DocCurrency = bpCurrency;
    }

    const created = await sapRequest("/Orders", {
      method: "POST",
      jsonBody: payload,
    });

    return created;
  } catch (err) {
    const info = extractSapError(err);

    console.error("❌ SAP create Orders falhou:", {
      status: info.status,
      sapCode: info.sapCode,
      message: info.message,
      details: info.details,
    });

    const e = new Error(
      `SAP SL erro${info.sapCode ? ` (${info.sapCode})` : ""}: ${info.message}`
    );
    e.httpStatus = info.status;
    e.details = info.details;
    throw e;
  }
}