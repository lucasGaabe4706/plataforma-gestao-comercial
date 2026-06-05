/**
 * routes/pricingSimulator.js
 * ------------------------------------------------------------
 * Simulador de preço da Price Engine
 */

import express from "express";
import { simularPreco } from "../services/pricingResolver.js";

const router = express.Router();

/**
 * POST /api/pricing/simulate
 */
router.post("/simulate", async (req, res) => {
	try {
		const {
			id_produto,
			quantidade,
			valor_faturamento,
			card_code,
			payment_method_code,
			possui_inscricao_estadual,
		} = req.body;

		if (!Number(id_produto)) {
			return res.status(400).json({ error: "id_produto é obrigatório." });
		}

		if (!Number(quantidade) || Number(quantidade) <= 0) {
			return res
				.status(400)
				.json({ error: "quantidade deve ser maior que zero." });
		}

		if (
			valor_faturamento === undefined ||
			valor_faturamento === null ||
			valor_faturamento === ""
		) {
			return res
				.status(400)
				.json({ error: "valor_faturamento é obrigatório." });
		}

		const resultado = await simularPreco({
			id_produto: Number(id_produto),
			quantidade: Number(quantidade),
			valor_faturamento: Number(valor_faturamento),
			card_code: card_code ? String(card_code).trim() : null,
			payment_method_code: payment_method_code
				? String(payment_method_code).trim()
				: "",
			possui_inscricao_estadual: Boolean(possui_inscricao_estadual),
		});

		return res.json({
			ok: true,
			...resultado,
		});
	} catch (error) {
		console.error("Erro ao simular preço:", error);
		return res.status(400).json({
			ok: false,
			error: error.message || "Erro ao simular preço.",
		});
	}
});

export default router;
