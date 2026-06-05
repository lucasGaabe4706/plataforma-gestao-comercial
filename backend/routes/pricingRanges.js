/**
 * pricingRanges.js
 * ------------------------------------------------------------
 * Retorna as faixas de faturamento ativas da Price Engine.
 */

import express from "express";
import db from "../db.js";

const router = express.Router();

router.get("/ranges", async (req, res) => {
	try {
		const sql = `
			SELECT
				id,
				name,
				min_value,
				max_value,
				discount_percentage,
				is_active
			FROM billing_ranges
			WHERE is_active = 1
			ORDER BY min_value ASC
		`;

		const [rows] = await db.promise().query(sql);

		const ranges = rows.map((row) => ({
			id: Number(row.id),
			name: String(row.name || ""),
			min_value: Number(row.min_value || 0),
			max_value:
				row.max_value === null || row.max_value === undefined
					? null
					: Number(row.max_value),
			discount_percentage: Number(row.discount_percentage || 0),
			is_active: Boolean(row.is_active),
		}));

		return res.json(ranges);
	} catch (error) {
		console.error("Erro ao buscar billing_ranges:", error);
		return res.status(500).json({
			error: "Erro ao buscar faixas de faturamento",
			details: error.message,
		});
	}
});

/**
 * GET /api/pricing/payment-methods?total=<valor>
 * Retorna as formas de pagamento ativas para a faixa de faturamento
 * correspondente ao total informado.
 */
router.get("/payment-methods", async (req, res) => {
	try {
		const total = Number(req.query.total ?? 0);

		// Encontra a billing_range que engloba o total
		const [rangeRows] = await db.promise().query(
			`SELECT id FROM billing_ranges
			 WHERE is_active = 1
			   AND min_value <= ?
			   AND (max_value IS NULL OR max_value >= ?)
			 ORDER BY min_value DESC
			 LIMIT 1`,
			[total, total]
		);

		if (!rangeRows.length) {
			return res.json([]);
		}

		const billingRangeId = rangeRows[0].id;

		const [rows] = await db.promise().query(
			`SELECT pm.id, pm.name, pm.code,
			        pmr.adjustment_type, pmr.adjustment_percentage
			 FROM payment_methods pm
			 INNER JOIN payment_method_ranges pmr ON pmr.payment_method_id = pm.id
			 WHERE pm.is_active = 1
			   AND pmr.is_active = 1
			   AND pmr.billing_range_id = ?
			 ORDER BY pm.name ASC`,
			[billingRangeId]
		);

		return res.json(rows || []);
	} catch (error) {
		console.error("Erro ao buscar formas de pagamento por faixa:", error);
		return res.status(500).json({ error: "Erro ao buscar formas de pagamento." });
	}
});

export default router;
