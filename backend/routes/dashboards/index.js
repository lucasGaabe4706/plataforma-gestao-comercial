// backend/routes/dashboards/index.js
/**
 * index.js
 * ------------------------------------------------------------
 * Objetivo:
 * - Centralizar as rotas principais do dashboard
 * - Montar o summary principal
 * - Delegar rotas específicas, como /wallet
 */

import express from "express";
import wallet from "./wallet.js";
import { getDashboardOperacao } from "./operacao.js";

const router = express.Router();

/**
 * GET /
 * Retorna o resumo principal do dashboard
 */
router.get("/", async (req, res) => {
	try {
		const period = req.query.period || "mes_atual";

		// Se você já tiver headline e kpis vindos de outras funções,
		// substitua estes mocks pelas chamadas reais.
		const headline = {
			titulo: "Resumo executivo",
			descricao: "Visão consolidada do dashboard",
		};

		const kpis = {
			receita: 0,
			wallet: 0,
			ticketMedio: 0,
			pedidos: 0,
		};

		const operacionais = await getDashboardOperacao(period);

		return res.json({
			ok: true,
			atualizacaoEm: new Date().toISOString(),
			headline,
			kpis,
			...operacionais,
		});
	} catch (error) {
		console.error("Erro ao montar dashboard:", error);

		return res.status(500).json({
			ok: false,
			error: "Erro ao carregar dashboard.",
			details: error.message,
		});
	}
});

/**
 * Subrotas
 */
router.use("/wallet", wallet);

export default router;