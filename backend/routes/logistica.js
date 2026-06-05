// backend/routes/logistica.js
// Painel Logístico — consulta DeliveryNotes no SAP Service Layer

import express from "express";
import { sapFetchAllPages } from "../services/sapExecutiveClient.js";
import { verifyToken } from "./auth.js";
import { checkModulePermission } from "../middleware/checkModulePermission.js";

const router = express.Router();
router.use(verifyToken);
router.use(checkModulePermission("operacoes"));

// Estados brasileiros válidos
const UF_VALIDAS = new Set([
  "AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT",
  "PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO",
]);

function extrairUF(address) {
  if (!address) return null;
  const matches = [...address.matchAll(/\b([A-Z]{2})\b/g)];
  for (let i = matches.length - 1; i >= 0; i--) {
    if (UF_VALIDAS.has(matches[i][1])) return matches[i][1];
  }
  return null;
}

function mapStatus(doc) {
  if (doc.DocumentStatus === "bost_Close") return "entregue";
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const venc = doc.DocDueDate ? new Date(doc.DocDueDate) : null;
  if (venc && venc >= hoje) return "pendente";
  return "em_transito";
}

// GET /api/logistica/debug — temporário para inspecionar campos do SAP
router.get("/debug", async (req, res) => {
  try {
    const { empresaId = "LATAM", ambiente = "PRD" } = req.query;
    const sapEmpresaUp = String(empresaId).toUpperCase();
    const sapAmbienteUp = String(ambiente).toUpperCase();

    // Busca invoice completa (sem $select) para ver todos os campos disponíveis
    const { linhas: invoices } = await sapFetchAllPages({
      empresaId: sapEmpresaUp, ambiente: sapAmbienteUp,
      path: "Invoices?$top=1&$orderby=DocDate desc&$filter=Cancelled eq 'tNO'",
    });

    // Filtra só campos não-nulos da invoice para facilitar a leitura
    const invoice = invoices[0] ?? {};
    const camposNaoNulos = Object.fromEntries(
      Object.entries(invoice).filter(([, v]) => v !== null && v !== "" && v !== 0 && !Array.isArray(v))
    );

    // Testa se existe entidade Carriers no SAP
    let carriers = [];
    try {
      const r = await sapFetchAllPages({ empresaId: sapEmpresaUp, ambiente: sapAmbienteUp, path: "Carriers" });
      carriers = r.linhas;
    } catch { /* entidade não existe nesta versão */ }

    res.json({ success: true, camposNaoNulos, carriers });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/logistica/painel?dataInicio=YYYY-MM-DD&dataFim=YYYY-MM-DD&empresaId=LATAM&ambiente=PRD
router.get("/painel", async (req, res) => {
  try {
    const { dataInicio, dataFim, ambiente, empresaId } = req.query;

    const hoje = new Date();
    const ini = dataInicio || new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString().slice(0, 10);
    const fim = dataFim || hoje.toISOString().slice(0, 10);

    const sapEmpresa = String(empresaId || "LATAM").toUpperCase();
    const sapAmbiente = String(ambiente || "PRD").toUpperCase();

    const filter = [
      `DocDate ge '${ini}'`,
      `DocDate le '${fim}'`,
      `Cancelled eq 'tNO'`,
    ].join(" and ");

    const select = [
      "DocEntry","DocNum","DocDate","DocDueDate",
      "CardCode","CardName","NumAtCard",
      "DocumentStatus",
      "TaxExtension",
    ].join(",");

    const path = `Invoices?$select=${select}&$filter=${encodeURIComponent(filter)}&$orderby=DocDate desc&$top=500`;

    const { linhas: docs } = await sapFetchAllPages({ empresaId: sapEmpresa, ambiente: sapAmbiente, path });

    // Busca CardName dos BPs das transportadoras via TaxExtension.Carrier
    const carrierCodes = [...new Set(docs.map((d) => d.TaxExtension?.Carrier).filter(Boolean))];
    let carrierNames = {};
    if (carrierCodes.length > 0) {
      const bpFilter = carrierCodes.map((c) => `CardCode eq '${c}'`).join(" or ");
      const { linhas: bps } = await sapFetchAllPages({
        empresaId: sapEmpresa,
        ambiente: sapAmbiente,
        path: `BusinessPartners?$select=CardCode,CardName&$filter=${encodeURIComponent(bpFilter)}`,
      });
      carrierNames = Object.fromEntries(bps.map((b) => [b.CardCode, b.CardName]));
    }

    const entregas = docs.map((d) => {
      const uf = d.TaxExtension?.StateS || extrairUF(d.TaxExtension?.StateB) || "N/A";
      const nomeTransp = (d.TaxExtension?.Carrier && carrierNames[d.TaxExtension.Carrier]) || "Não informada";

      return {
        docEntry: d.DocEntry,
        docNum: d.DocNum,
        docDate: d.DocDate,
        docDueDate: d.DocDueDate,
        cardCode: d.CardCode,
        cardName: d.CardName,
        numAtCard: d.NumAtCard || null,
        transportadora: nomeTransp,
        trnspCode: d.TaxExtension?.Carrier || null,
        uf,
        status: mapStatus(d),
      };
    });

    const statusCount = { pendente: 0, em_transito: 0, entregue: 0 };
    const porUF = {};
    const porTransp = {};

    for (const e of entregas) {
      statusCount[e.status] = (statusCount[e.status] || 0) + 1;
      porUF[e.uf] = (porUF[e.uf] || 0) + 1;
      porTransp[e.transportadora] = (porTransp[e.transportadora] || 0) + 1;
    }

    const transportadorasSet = new Set(entregas.map((e) => e.transportadora));

    res.json({
      success: true,
      data: {
        kpis: {
          totalPedidos: entregas.length,
          totalTransportadoras: transportadorasSet.size,
          pendentes: statusCount.pendente,
          emTransito: statusCount.em_transito,
          entregues: statusCount.entregue,
        },
        porStatus: [
          { status: "Pendente",    valor: statusCount.pendente,    key: "pendente" },
          { status: "Em Trânsito", valor: statusCount.em_transito, key: "em_transito" },
          { status: "Entregue",    valor: statusCount.entregue,    key: "entregue" },
        ],
        porUF: Object.entries(porUF)
          .map(([uf, qtd]) => ({ uf, qtd }))
          .sort((a, b) => b.qtd - a.qtd),
        porTransportadora: Object.entries(porTransp)
          .map(([nome, qtd]) => ({ nome, qtd }))
          .sort((a, b) => b.qtd - a.qtd),
        entregas,
      },
    });
  } catch (err) {
    console.error("[Logistica] Erro:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
