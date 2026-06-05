// backend/routes/governancaEstoque.js
import express from "express";
import { verifyToken } from "./auth.js";
import { checkModulePermission } from "../middleware/checkModulePermission.js";
import {
  visaoGeralEstoque,
  pvsEmAberto,
  alocacoesParaPV,
  criarAlocacao,
  cancelarAlocacao,
  sourcesDisponiveis,
} from "../services/estoqueGovernancaService.js";

const router = express.Router();

const requireBackoffice = [
  verifyToken,
  checkModulePermission("backoffice"),
];

// GET /api/governanca-estoque/visao-geral
// Retorna estoque por produto agrupado por pool (físico, EADI, trânsito)
router.get("/visao-geral", requireBackoffice, async (req, res) => {
  try {
    const { part_number } = req.query;
    const dados = await visaoGeralEstoque({ partNumber: part_number });
    res.json(dados);
  } catch (e) {
    console.error("[governancaEstoque] GET /visao-geral:", e);
    res.status(500).json({ error: "Erro ao carregar visão de estoque." });
  }
});

// GET /api/governanca-estoque/pvs-em-aberto
// PVs em aberto no SAP com status de alocação de estoque
router.get("/pvs-em-aberto", requireBackoffice, async (req, res) => {
  try {
    const dados = await pvsEmAberto();
    res.json(dados);
  } catch (e) {
    console.error("[governancaEstoque] GET /pvs-em-aberto erro completo:", {
      message: e.message,
      statusCode: e.statusCode,
      url: e.url,
      details: e.details,
    });
    res.status(502).json({
      error: e.message ?? "Erro ao consultar SAP.",
      details: e.details ?? null,
    });
  }
});

// GET /api/governanca-estoque/alocacoes/pv/:doc_num
// Alocações existentes para um PV (pelo DocNum do SAP)
router.get("/alocacoes/pv/:doc_num", requireBackoffice, async (req, res) => {
  try {
    const dados = await alocacoesParaPV(Number(req.params.doc_num));
    res.json(dados);
  } catch (e) {
    console.error("[governancaEstoque] GET /alocacoes/pv/:doc_num:", e);
    res.status(500).json({ error: "Erro ao carregar alocações." });
  }
});

// GET /api/governanca-estoque/sources/:part_number
// Sources disponíveis para um produto (para popular o modal de alocação)
router.get("/sources/:part_number", requireBackoffice, async (req, res) => {
  try {
    const dados = await sourcesDisponiveis(req.params.part_number);
    res.json(dados);
  } catch (e) {
    console.error("[governancaEstoque] GET /sources/:part_number:", e);
    res.status(500).json({ error: "Erro ao carregar sources." });
  }
});

// POST /api/governanca-estoque/alocar
// Cria alocações de estoque para um PV do SAP
router.post("/alocar", requireBackoffice, async (req, res) => {
  try {
    const { doc_num, card_name, alocacoes } = req.body;
    if (!doc_num || !Array.isArray(alocacoes) || !alocacoes.length) {
      return res.status(400).json({ error: "doc_num e alocacoes[] são obrigatórios." });
    }
    const usuarioNome = req.user?.nome ?? req.user?.email ?? null;
    const resultado = await criarAlocacao({
      referencia_id: doc_num,
      referencia_tipo: "pv",
      referencia_label: `PV #${doc_num}`,
      alocacoes: alocacoes.map((a) => ({ ...a, cliente_nome: card_name ?? null })),
      usuarioNome,
    });
    res.status(201).json(resultado);
  } catch (e) {
    console.error("[governancaEstoque] POST /alocar:", e);
    const status = e.message?.includes("insuficiente") ? 409 : 500;
    res.status(status).json({ error: e.message });
  }
});

// DELETE /api/governanca-estoque/alocacoes/:id
// Cancela uma alocação e devolve quantidade para a source
router.delete("/alocacoes/:id", requireBackoffice, async (req, res) => {
  try {
    await cancelarAlocacao(Number(req.params.id));
    res.json({ ok: true });
  } catch (e) {
    console.error("[governancaEstoque] DELETE /alocacoes/:id:", e);
    res.status(e.message.includes("não encontrada") ? 404 : 500).json({ error: e.message });
  }
});

export default router;
