/**
 * routes/pricingAdmin.js
 * ------------------------------------------------------------
 * CRUD administrativo da Price Engine
 *
 * Responsabilidades:
 * - Gerenciar faixas de faturamento
 * - Gerenciar formas de pagamento + regras por faixa
 * - Gerenciar promoções
 * - Gerenciar configurações globais da engine
 *
 * Tabelas utilizadas:
 * - billing_ranges
 * - payment_methods
 * - payment_method_ranges
 * - promocoes_produto
 * - pricing_settings
 * - produtos
 *
 * Ajuste desta versão:
 * - POST /payment-methods suporta:
 *   1) forma simples
 *   2) forma parcelada com geração automática de múltiplos códigos
 * - GET /payment-options retorna opções prontas para o front comercial
 * - POST /promotions/import suporta importação de promoções por planilha
 * - GET/PUT /settings suportam max_loyalty_discount_percentage
 */

import express from "express";
import db from "../db.js";
import multer from "multer";
import xlsx from "xlsx";

const router = express.Router();
const dbp = db.promise();
const upload = multer({ storage: multer.memoryStorage() });

/* ==========================================================
   HELPERS
========================================================== */

function toNumber(value, fallback = 0) {
	if (value === null || value === undefined || value === "") return fallback;
	const parsed = Number(value);
	return Number.isNaN(parsed) ? fallback : parsed;
}

function toNullableNumber(value) {
	if (value === null || value === undefined || value === "") return null;
	const parsed = Number(value);
	return Number.isNaN(parsed) ? null : parsed;
}

function toTinyInt(value, fallback = 1) {
	if (
		value === true ||
		value === 1 ||
		value === "1" ||
		String(value).toLowerCase() === "true"
	) {
		return 1;
	}

	if (
		value === false ||
		value === 0 ||
		value === "0" ||
		String(value).toLowerCase() === "false"
	) {
		return 0;
	}

	return fallback;
}

function normalizeAdjustmentType(value) {
	const normalized = String(value || "")
		.trim()
		.toLowerCase();

	if (normalized === "discount" || normalized === "markup") {
		return normalized;
	}

	return "discount";
}

function normalizeBaseName(value) {
	return String(value || "").trim();
}

function normalizeBaseCode(value) {
	const raw = String(value || "")
		.trim()
		.toUpperCase();
	return raw || null;
}

function buildInstallmentName(baseName, installmentNumber) {
	return `${baseName} ${Number(installmentNumber)}x`;
}

function buildInstallmentCode(baseCode, installmentNumber) {
	return `${String(baseCode).trim().toUpperCase()}_${Number(installmentNumber)}X`;
}

function validateInstallmentsPayload(installments) {
	if (!Array.isArray(installments) || installments.length === 0) {
		return "Informe ao menos uma parcela.";
	}

	const seenNumbers = new Set();

	for (const item of installments) {
		const number = Number(item?.number);

		if (!Number.isInteger(number) || number <= 0) {
			return "Cada parcela precisa ter um número inteiro maior que zero.";
		}

		if (seenNumbers.has(number)) {
			return `A parcela ${number}x foi informada mais de uma vez.`;
		}

		seenNumbers.add(number);

		const adjustmentPercentage = toNumber(item?.adjustment_percentage, 0);
		if (adjustmentPercentage < 0) {
			return `O percentual da parcela ${number}x não pode ser negativo.`;
		}
	}

	return null;
}

async function findPaymentMethodByCode(conn, code) {
	if (!code) return null;

	const [rows] = await conn.query(
		`
		SELECT id
		FROM payment_methods
		WHERE code = ?
		LIMIT 1
		`,
		[code],
	);

	return rows.length ? Number(rows[0].id) : null;
}

async function ensurePaymentMethod(conn, { name, code, is_active }) {
	const existingId = await findPaymentMethodByCode(conn, code);

	if (existingId) {
		await conn.query(
			`
			UPDATE payment_methods
			SET
				name = ?,
				is_active = ?,
				updated_at = CURRENT_TIMESTAMP
			WHERE id = ?
			`,
			[String(name).trim(), toTinyInt(is_active, 1), existingId],
		);

		return existingId;
	}

	const [result] = await conn.query(
		`
		INSERT INTO payment_methods (
			name,
			code,
			is_active
		) VALUES (?, ?, ?)
		`,
		[String(name).trim(), code, toTinyInt(is_active, 1)],
	);

	return Number(result.insertId);
}

async function ensureNoDuplicateRule(conn, paymentMethodId, billingRangeId) {
	const [existingRule] = await conn.query(
		`
		SELECT id
		FROM payment_method_ranges
		WHERE payment_method_id = ?
			AND billing_range_id = ?
		LIMIT 1
		`,
		[paymentMethodId, billingRangeId],
	);

	return existingRule.length === 0;
}

async function insertPaymentRule(
	conn,
	{
		payment_method_id,
		billing_range_id,
		adjustment_type,
		adjustment_percentage,
		is_active,
	},
) {
	const [result] = await conn.query(
		`
		INSERT INTO payment_method_ranges (
			payment_method_id,
			billing_range_id,
			adjustment_type,
			adjustment_percentage,
			is_active
		) VALUES (?, ?, ?, ?, ?)
		`,
		[
			payment_method_id,
			billing_range_id,
			normalizeAdjustmentType(adjustment_type),
			toNumber(adjustment_percentage, 0),
			toTinyInt(is_active, 1),
		],
	);

	return Number(result.insertId);
}

function extractInstallmentInfo(name, code) {
	const safeName = String(name || "").trim();
	const safeCode = String(code || "")
		.trim()
		.toUpperCase();

	const codeMatch = safeCode.match(/^(.*)_(\d+)X$/);
	if (!codeMatch) {
		return {
			is_installment: false,
			base_code: safeCode,
			base_name: safeName,
			installment_number: null,
		};
	}

	const installmentNumber = Number(codeMatch[2]);
	const baseCode = String(codeMatch[1] || "")
		.trim()
		.toUpperCase();

	const nameMatch = safeName.match(/^(.*)\s+(\d+)x$/i);
	const baseName = nameMatch ? String(nameMatch[1] || "").trim() : safeName;

	return {
		is_installment: true,
		base_code: baseCode,
		base_name: baseName,
		installment_number: installmentNumber,
	};
}

function normalizePartNumber(value) {
	return String(value || "")
		.trim()
		.toUpperCase();
}

function normalizeDateString(value) {
	return String(value || "").trim();
}

function normalizarDescontoPromocional(value) {
	if (value === null || value === undefined || value === "") return null;

	const texto = String(value).trim().replace(",", ".");
	const numero = Number(texto);

	if (Number.isNaN(numero)) return null;

	return numero / 100;
}

/* ==========================================================
   BILLING RANGES
========================================================== */

/**
 * GET /api/admin/pricing/billing-ranges
 */
router.get("/billing-ranges", async (req, res) => {
	try {
		const [rows] = await dbp.query(`
			SELECT
				id,
				name,
				min_value,
				max_value,
				discount_percentage,
				is_active,
				created_at,
				updated_at
			FROM billing_ranges
			ORDER BY min_value ASC, id ASC
		`);

		return res.json(rows || []);
	} catch (error) {
		console.error("Erro ao buscar billing_ranges:", error);
		return res.status(500).json({
			error: "Erro ao buscar faixas de faturamento.",
		});
	}
});

/**
 * POST /api/admin/pricing/billing-ranges
 */
router.post("/billing-ranges", async (req, res) => {
	try {
		const { name, min_value, max_value, discount_percentage, is_active } =
			req.body;

		if (!String(name || "").trim()) {
			return res.status(400).json({
				error: "name é obrigatório.",
			});
		}

		const minValue = toNumber(min_value, 0);
		const maxValue = toNullableNumber(max_value);
		const discount = toNumber(discount_percentage, 0);

		if (maxValue !== null && maxValue < minValue) {
			return res.status(400).json({
				error: "O valor máximo não pode ser menor que o valor mínimo.",
			});
		}

		if (discount < 0) {
			return res.status(400).json({
				error: "O desconto da faixa não pode ser negativo.",
			});
		}

		const sql = `
			INSERT INTO billing_ranges (
				name,
				min_value,
				max_value,
				discount_percentage,
				is_active
			) VALUES (?, ?, ?, ?, ?)
		`;

		const params = [
			String(name).trim(),
			minValue,
			maxValue,
			discount,
			toTinyInt(is_active, 1),
		];

		const [result] = await dbp.query(sql, params);

		return res.status(201).json({
			success: true,
			id: result.insertId,
			message: "Faixa de faturamento criada com sucesso.",
		});
	} catch (error) {
		console.error("Erro ao criar billing_range:", error);
		return res.status(500).json({
			error: "Erro ao criar faixa de faturamento.",
		});
	}
});

/**
 * PUT /api/admin/pricing/billing-ranges/:id
 */
router.put("/billing-ranges/:id", async (req, res) => {
	try {
		const id = Number(req.params.id);
		if (!id) {
			return res.status(400).json({ error: "ID inválido." });
		}

		const { name, min_value, max_value, discount_percentage, is_active } =
			req.body;

		if (!String(name || "").trim()) {
			return res.status(400).json({
				error: "name é obrigatório.",
			});
		}

		const minValue = toNumber(min_value, 0);
		const maxValue = toNullableNumber(max_value);
		const discount = toNumber(discount_percentage, 0);

		if (maxValue !== null && maxValue < minValue) {
			return res.status(400).json({
				error: "O valor máximo não pode ser menor que o valor mínimo.",
			});
		}

		if (discount < 0) {
			return res.status(400).json({
				error: "O desconto da faixa não pode ser negativo.",
			});
		}

		const sql = `
			UPDATE billing_ranges
			SET
				name = ?,
				min_value = ?,
				max_value = ?,
				discount_percentage = ?,
				is_active = ?,
				updated_at = CURRENT_TIMESTAMP
			WHERE id = ?
		`;

		const params = [
			String(name).trim(),
			minValue,
			maxValue,
			discount,
			toTinyInt(is_active, 1),
			id,
		];

		const [result] = await dbp.query(sql, params);

		if (result.affectedRows === 0) {
			return res.status(404).json({
				error: "Faixa de faturamento não encontrada.",
			});
		}

		return res.json({
			success: true,
			message: "Faixa de faturamento atualizada com sucesso.",
		});
	} catch (error) {
		console.error("Erro ao atualizar billing_range:", error);
		return res.status(500).json({
			error: "Erro ao atualizar faixa de faturamento.",
		});
	}
});

/**
 * DELETE /api/admin/pricing/billing-ranges/:id
 */
router.delete("/billing-ranges/:id", async (req, res) => {
	try {
		const id = Number(req.params.id);
		if (!id) {
			return res.status(400).json({ error: "ID inválido." });
		}

		const [result] = await dbp.query(
			`DELETE FROM billing_ranges WHERE id = ?`,
			[id],
		);

		if (result.affectedRows === 0) {
			return res.status(404).json({
				error: "Faixa de faturamento não encontrada.",
			});
		}

		return res.json({
			success: true,
			message: "Faixa de faturamento removida com sucesso.",
		});
	} catch (error) {
		console.error("Erro ao remover billing_range:", error);
		return res.status(500).json({
			error: "Erro ao remover faixa de faturamento.",
		});
	}
});

/* ==========================================================
   PAYMENT OPTIONS FOR FRONT
========================================================== */

/**
 * GET /api/admin/pricing/payment-options/:billingRangeId
 * GET /api/admin/pricing/payment-options?billing_range_id=1
 *
 * Retorna opções organizadas para o front comercial.
 */
router.get("/payment-options/:billingRangeId", async (req, res) => {
	try {
		const billingRangeId = Number(req.params.billingRangeId);

		if (!billingRangeId) {
			return res.status(400).json({
				error: "billing_range_id é obrigatório.",
			});
		}

		const [rows] = await dbp.query(
			`
			SELECT
				pm.id AS payment_method_id,
				pm.name,
				pm.code,
				pm.is_active AS payment_method_active,

				pmr.id AS rule_id,
				pmr.billing_range_id,
				pmr.adjustment_type,
				pmr.adjustment_percentage,
				pmr.is_active AS rule_active

			FROM payment_methods pm
			INNER JOIN payment_method_ranges pmr
				ON pmr.payment_method_id = pm.id
			WHERE pm.is_active = 1
			  AND pmr.is_active = 1
			  AND pmr.billing_range_id = ?
			ORDER BY pm.name ASC, pm.code ASC
			`,
			[billingRangeId],
		);

		const groups = new Map();

		for (const row of rows || []) {
			const info = extractInstallmentInfo(row.name, row.code);
			const groupKey = info.base_code || String(row.code || row.name || "");

			if (!groups.has(groupKey)) {
				groups.set(groupKey, {
					label: info.base_name || row.name,
					value: info.base_code || row.code,
					type: info.is_installment ? "installment" : "single",
					adjustment_type: info.is_installment
						? null
						: normalizeAdjustmentType(row.adjustment_type),
					adjustment_percentage: info.is_installment
						? null
						: toNumber(row.adjustment_percentage, 0),
					installments: [],
				});
			}

			const group = groups.get(groupKey);

			if (info.is_installment) {
				group.type = "installment";
				group.installments.push({
					number: info.installment_number,
					code: row.code,
					label: `${info.installment_number}x`,
					adjustment_type: normalizeAdjustmentType(row.adjustment_type),
					adjustment_percentage: toNumber(row.adjustment_percentage, 0),
				});
			}
		}

		const result = Array.from(groups.values())
			.map((group) => {
				if (group.type === "installment") {
					group.installments.sort((a, b) => a.number - b.number);
				}
				return group;
			})
			.sort((a, b) => String(a.label).localeCompare(String(b.label), "pt-BR"));

		return res.json(result);
	} catch (error) {
		console.error("Erro ao buscar payment-options:", error);
		return res.status(500).json({
			error: "Erro ao buscar opções de pagamento.",
		});
	}
});

/* ==========================================================
   PAYMENT METHODS + RULES
========================================================== */

/**
 * GET /api/admin/pricing/payment-methods
 * Lista as formas com suas regras por faixa.
 */
router.get("/payment-methods", async (req, res) => {
	try {
		const [rows] = await dbp.query(`
			SELECT
				pm.id AS payment_method_id,
				pm.name,
				pm.code,
				pm.is_active AS payment_method_active,
				pm.created_at,
				pm.updated_at,

				pmr.id AS rule_id,
				pmr.billing_range_id,
				pmr.adjustment_type,
				pmr.adjustment_percentage,
				pmr.is_active AS rule_active,

				br.name AS billing_range_name,
				br.min_value,
				br.max_value
			FROM payment_methods pm
			LEFT JOIN payment_method_ranges pmr
				ON pmr.payment_method_id = pm.id
			LEFT JOIN billing_ranges br
				ON br.id = pmr.billing_range_id
			ORDER BY pm.name ASC, br.min_value ASC, pmr.id ASC
		`);

		return res.json(rows || []);
	} catch (error) {
		console.error("Erro ao buscar payment_methods:", error);
		return res.status(500).json({
			error: "Erro ao buscar formas de pagamento.",
		});
	}
});

/**
 * POST /api/admin/pricing/payment-methods
 * Cria forma + regra por faixa.
 * Suporta:
 * - forma simples
 * - forma parcelada
 */
router.post("/payment-methods", async (req, res) => {
	const conn = await dbp.getConnection();

	try {
		const {
			name,
			code,
			billing_range_id,
			adjustment_type,
			adjustment_percentage,
			is_active,
			installments_enabled,
			installments,
		} = req.body;

		const normalizedName = normalizeBaseName(name);
		const normalizedCode = normalizeBaseCode(code);
		const billingRangeId = Number(billing_range_id);
		const active = toTinyInt(is_active, 1);
		const hasInstallments = toTinyInt(installments_enabled, 0) === 1;

		if (!normalizedName) {
			return res.status(400).json({
				error: "name é obrigatório.",
			});
		}

		if (!billingRangeId) {
			return res.status(400).json({
				error: "billing_range_id é obrigatório.",
			});
		}

		if (!normalizedCode) {
			return res.status(400).json({
				error: "code é obrigatório.",
			});
		}

		if (!hasInstallments) {
			const adjustmentType = normalizeAdjustmentType(adjustment_type);
			const adjustmentPercentage = toNumber(adjustment_percentage, 0);

			if (adjustmentPercentage < 0) {
				return res.status(400).json({
					error: "O percentual de ajuste não pode ser negativo.",
				});
			}

			await conn.beginTransaction();

			const paymentMethodId = await ensurePaymentMethod(conn, {
				name: normalizedName,
				code: normalizedCode,
				is_active: active,
			});

			const canCreateRule = await ensureNoDuplicateRule(
				conn,
				paymentMethodId,
				billingRangeId,
			);

			if (!canCreateRule) {
				await conn.rollback();
				return res.status(400).json({
					error:
						"Já existe uma regra para esta forma de pagamento nessa faixa.",
				});
			}

			const ruleId = await insertPaymentRule(conn, {
				payment_method_id: paymentMethodId,
				billing_range_id: billingRangeId,
				adjustment_type: adjustmentType,
				adjustment_percentage: adjustmentPercentage,
				is_active: active,
			});

			await conn.commit();

			return res.status(201).json({
				success: true,
				payment_method_id: paymentMethodId,
				rule_id: ruleId,
				message: "Forma de pagamento criada com sucesso.",
			});
		}

		const installmentsError = validateInstallmentsPayload(installments);
		if (installmentsError) {
			return res.status(400).json({
				error: installmentsError,
			});
		}

		const sortedInstallments = [...installments].sort(
			(a, b) => Number(a.number) - Number(b.number),
		);

		await conn.beginTransaction();

		const createdItems = [];

		for (const installment of sortedInstallments) {
			const installmentNumber = Number(installment.number);
			const installmentType = normalizeAdjustmentType(
				installment.adjustment_type,
			);
			const installmentPercentage = toNumber(
				installment.adjustment_percentage,
				0,
			);

			if (installmentPercentage < 0) {
				await conn.rollback();
				return res.status(400).json({
					error: `O percentual da parcela ${installmentNumber}x não pode ser negativo.`,
				});
			}

			const installmentName = buildInstallmentName(
				normalizedName,
				installmentNumber,
			);
			const installmentCode = buildInstallmentCode(
				normalizedCode,
				installmentNumber,
			);

			const paymentMethodId = await ensurePaymentMethod(conn, {
				name: installmentName,
				code: installmentCode,
				is_active: active,
			});

			const canCreateRule = await ensureNoDuplicateRule(
				conn,
				paymentMethodId,
				billingRangeId,
			);

			if (!canCreateRule) {
				await conn.rollback();
				return res.status(400).json({
					error: `Já existe uma regra para ${installmentCode} nessa faixa.`,
				});
			}

			const ruleId = await insertPaymentRule(conn, {
				payment_method_id: paymentMethodId,
				billing_range_id: billingRangeId,
				adjustment_type: installmentType,
				adjustment_percentage: installmentPercentage,
				is_active: active,
			});

			createdItems.push({
				payment_method_id: paymentMethodId,
				rule_id: ruleId,
				name: installmentName,
				code: installmentCode,
				installment_number: installmentNumber,
			});
		}

		await conn.commit();

		return res.status(201).json({
			success: true,
			created_count: createdItems.length,
			items: createdItems,
			message: "Formas de pagamento parceladas criadas com sucesso.",
		});
	} catch (error) {
		await conn.rollback();
		console.error("Erro ao criar payment_method:", error);

		if (
			String(error?.message || "")
				.toLowerCase()
				.includes("duplicate")
		) {
			return res.status(400).json({
				error:
					"Já existe uma forma de pagamento com este código ou regra duplicada para a faixa.",
			});
		}

		return res.status(500).json({
			error: "Erro ao criar forma de pagamento.",
		});
	} finally {
		conn.release();
	}
});

/**
 * PUT /api/admin/pricing/payment-methods/:ruleId
 * Atualiza a regra por faixa e também os dados base da forma.
 */
router.put("/payment-methods/:id", async (req, res) => {
	const conn = await dbp.getConnection();

	try {
		const ruleId = Number(req.params.id);
		if (!ruleId) {
			return res.status(400).json({ error: "ID inválido." });
		}

		const {
			name,
			code,
			billing_range_id,
			adjustment_type,
			adjustment_percentage,
			is_active,
		} = req.body;

		if (!String(name || "").trim()) {
			return res.status(400).json({
				error: "name é obrigatório.",
			});
		}

		const billingRangeId = Number(billing_range_id);
		if (!billingRangeId) {
			return res.status(400).json({
				error: "billing_range_id é obrigatório.",
			});
		}

		const adjustmentType = normalizeAdjustmentType(adjustment_type);
		const adjustmentPercentage = toNumber(adjustment_percentage, 0);

		if (adjustmentPercentage < 0) {
			return res.status(400).json({
				error: "O percentual de ajuste não pode ser negativo.",
			});
		}

		await conn.beginTransaction();

		const [ruleRows] = await conn.query(
			`
			SELECT id, payment_method_id
			FROM payment_method_ranges
			WHERE id = ?
			LIMIT 1
			`,
			[ruleId],
		);

		if (!ruleRows.length) {
			await conn.rollback();
			return res.status(404).json({
				error: "Regra de forma de pagamento não encontrada.",
			});
		}

		const paymentMethodId = Number(ruleRows[0].payment_method_id);
		const normalizedName = String(name).trim();
		const normalizedCode = String(code || "").trim() || null;
		const active = toTinyInt(is_active, 1);

		if (normalizedCode) {
			const [duplicateCode] = await conn.query(
				`
				SELECT id
				FROM payment_methods
				WHERE code = ?
					AND id <> ?
				LIMIT 1
				`,
				[normalizedCode, paymentMethodId],
			);

			if (duplicateCode.length) {
				await conn.rollback();
				return res.status(400).json({
					error: "Já existe uma forma de pagamento com este código.",
				});
			}
		}

		const [duplicateRule] = await conn.query(
			`
			SELECT id
			FROM payment_method_ranges
			WHERE payment_method_id = ?
				AND billing_range_id = ?
				AND id <> ?
			LIMIT 1
			`,
			[paymentMethodId, billingRangeId, ruleId],
		);

		if (duplicateRule.length) {
			await conn.rollback();
			return res.status(400).json({
				error:
					"Já existe outra regra desta forma de pagamento para essa faixa.",
			});
		}

		await conn.query(
			`
			UPDATE payment_methods
			SET
				name = ?,
				code = ?,
				is_active = ?,
				updated_at = CURRENT_TIMESTAMP
			WHERE id = ?
			`,
			[normalizedName, normalizedCode, active, paymentMethodId],
		);

		const [updateRule] = await conn.query(
			`
			UPDATE payment_method_ranges
			SET
				billing_range_id = ?,
				adjustment_type = ?,
				adjustment_percentage = ?,
				is_active = ?,
				updated_at = CURRENT_TIMESTAMP
			WHERE id = ?
			`,
			[billingRangeId, adjustmentType, adjustmentPercentage, active, ruleId],
		);

		if (updateRule.affectedRows === 0) {
			await conn.rollback();
			return res.status(404).json({
				error: "Regra de forma de pagamento não encontrada.",
			});
		}

		await conn.commit();

		return res.json({
			success: true,
			message: "Forma de pagamento atualizada com sucesso.",
		});
	} catch (error) {
		await conn.rollback();
		console.error("Erro ao atualizar payment_method:", error);
		return res.status(500).json({
			error: "Erro ao atualizar forma de pagamento.",
		});
	} finally {
		conn.release();
	}
});

/**
 * DELETE /api/admin/pricing/payment-methods/:ruleId
 * Remove a regra por faixa. Se a forma ficar sem regras, remove a forma também.
 */
router.delete("/payment-methods/:id", async (req, res) => {
	const conn = await dbp.getConnection();

	try {
		const ruleId = Number(req.params.id);
		if (!ruleId) {
			return res.status(400).json({ error: "ID inválido." });
		}

		await conn.beginTransaction();

		const [ruleRows] = await conn.query(
			`
			SELECT id, payment_method_id
			FROM payment_method_ranges
			WHERE id = ?
			LIMIT 1
			`,
			[ruleId],
		);

		if (!ruleRows.length) {
			await conn.rollback();
			return res.status(404).json({
				error: "Regra de forma de pagamento não encontrada.",
			});
		}

		const paymentMethodId = Number(ruleRows[0].payment_method_id);

		const [deleteRule] = await conn.query(
			`DELETE FROM payment_method_ranges WHERE id = ?`,
			[ruleId],
		);

		if (deleteRule.affectedRows === 0) {
			await conn.rollback();
			return res.status(404).json({
				error: "Regra de forma de pagamento não encontrada.",
			});
		}

		const [remainingRules] = await conn.query(
			`
			SELECT COUNT(*) AS total
			FROM payment_method_ranges
			WHERE payment_method_id = ?
			`,
			[paymentMethodId],
		);

		const totalRemaining = Number(remainingRules[0]?.total || 0);

		if (totalRemaining === 0) {
			await conn.query(`DELETE FROM payment_methods WHERE id = ?`, [
				paymentMethodId,
			]);
		}

		await conn.commit();

		return res.json({
			success: true,
			message: "Forma de pagamento removida com sucesso.",
		});
	} catch (error) {
		await conn.rollback();
		console.error("Erro ao remover payment_method:", error);
		return res.status(500).json({
			error: "Erro ao remover forma de pagamento.",
		});
	} finally {
		conn.release();
	}
});

/* ==========================================================
   PROMOTIONS
========================================================== */

/**
 * GET /api/admin/pricing/promotions
 */
router.get("/promotions", async (req, res) => {
	try {
		const [rows] = await dbp.query(`
			SELECT
				id_promocao,
				id_produto,
				desconto_promocional,
				valida_de,
				valida_ate,
				ativo,
				created_at
			FROM promocoes_produto
			ORDER BY id_promocao DESC
		`);

		return res.json(rows || []);
	} catch (error) {
		console.error("Erro ao buscar promocoes_produto:", error);
		return res.status(500).json({
			error: "Erro ao buscar promoções.",
		});
	}
});

/**
 * POST /api/admin/pricing/promotions
 */
router.post("/promotions", async (req, res) => {
	try {
		const { id_produto, desconto_promocional, valida_de, valida_ate, ativo } =
			req.body;

		const produtoId = Number(id_produto);

		if (!produtoId) {
			return res.status(400).json({ error: "id_produto é obrigatório." });
		}
		if (!String(valida_de || "").trim()) {
			return res.status(400).json({ error: "valida_de é obrigatório." });
		}
		if (!String(valida_ate || "").trim()) {
			return res.status(400).json({ error: "valida_ate é obrigatório." });
		}

		if (String(valida_ate) < String(valida_de)) {
			return res.status(400).json({
				error: "A data final não pode ser menor que a data inicial.",
			});
		}

		const sql = `
			INSERT INTO promocoes_produto (
				id_produto,
				desconto_promocional,
				valida_de,
				valida_ate,
				ativo
			) VALUES (?, ?, ?, ?, ?)
		`;

		const params = [
			produtoId,
			toNumber(desconto_promocional, 0),
			String(valida_de).trim(),
			String(valida_ate).trim(),
			toTinyInt(ativo, 1),
		];

		const [result] = await dbp.query(sql, params);

		return res.status(201).json({
			success: true,
			id: result.insertId,
			message: "Promoção criada com sucesso.",
		});
	} catch (error) {
		console.error("Erro ao criar promoção:", error);
		return res.status(500).json({
			error: "Erro ao criar promoção.",
		});
	}
});

/**
 * POST /api/admin/pricing/promotions/import
 *
 * Formato esperado da planilha:
 * part_number,desconto_promocional,valida_de,valida_ate,ativo
 * 62100019,10,2026-04-01,2026-04-30,1
 */
router.post("/promotions/import", upload.single("arquivo"), async (req, res) => {
	try {
		if (!req.file) {
			return res.status(400).json({
				error: "Nenhum arquivo foi enviado.",
			});
		}

		const nomeArquivo = String(req.file.originalname || "").toLowerCase();
		const extensaoValida =
			nomeArquivo.endsWith(".csv") ||
			nomeArquivo.endsWith(".xlsx") ||
			nomeArquivo.endsWith(".xls");

		if (!extensaoValida) {
			return res.status(400).json({
				error: "Formato de arquivo inválido. Envie CSV, XLSX ou XLS.",
			});
		}

		const workbook = xlsx.read(req.file.buffer, { type: "buffer" });
		const primeiraAba = workbook.SheetNames[0];

		if (!primeiraAba) {
			return res.status(400).json({
				error: "A planilha enviada não possui abas válidas.",
			});
		}

		const sheet = workbook.Sheets[primeiraAba];
		const linhas = xlsx.utils.sheet_to_json(sheet, {
			defval: "",
			raw: false,
		});

		if (!Array.isArray(linhas) || linhas.length === 0) {
			return res.status(400).json({
				error: "A planilha está vazia.",
			});
		}

		const primeiraLinha = linhas[0] || {};
		const colunas = Object.keys(primeiraLinha).map((c) => c.trim());

		const colunasObrigatorias = [
			"part_number",
			"desconto_promocional",
			"valida_de",
			"valida_ate",
			"ativo",
		];

		const colunasFaltando = colunasObrigatorias.filter(
			(coluna) => !colunas.includes(coluna),
		);

		if (colunasFaltando.length > 0) {
			return res.status(400).json({
				error: `A planilha deve conter as colunas obrigatórias: ${colunasObrigatorias.join(", ")}.`,
			});
		}

		const resultado = {
			total_linhas: linhas.length,
			inseridos: 0,
			ignorados: 0,
			erros: [],
		};

		for (let i = 0; i < linhas.length; i++) {
			const linha = linhas[i];
			const numeroLinha = i + 2;

			try {
				const partNumber = normalizePartNumber(linha.part_number);
				const descontoPromocional = normalizarDescontoPromocional(
					linha.desconto_promocional,
				);
				const validaDe = normalizeDateString(linha.valida_de);
				const validaAte = normalizeDateString(linha.valida_ate);
				const ativo = toTinyInt(linha.ativo, 1);

				if (!partNumber) {
					throw new Error("part_number não informado.");
				}

				if (descontoPromocional === null || descontoPromocional < 0) {
					throw new Error("desconto_promocional inválido.");
				}

				if (!validaDe) {
					throw new Error("valida_de não informado.");
				}

				if (!validaAte) {
					throw new Error("valida_ate não informado.");
				}

				if (validaAte < validaDe) {
					throw new Error(
						"A data final não pode ser menor que a data inicial.",
					);
				}

				const [produtoRows] = await dbp.query(
					`
					SELECT id_produto
					FROM produtos
					WHERE UPPER(TRIM(part_number)) = ?
					LIMIT 1
					`,
					[partNumber],
				);

				if (!produtoRows.length) {
					throw new Error(`Produto não encontrado para o part_number ${partNumber}.`);
				}

				const idProduto = Number(produtoRows[0].id_produto);

				await dbp.query(
					`
					INSERT INTO promocoes_produto (
						id_produto,
						desconto_promocional,
						valida_de,
						valida_ate,
						ativo
					) VALUES (?, ?, ?, ?, ?)
					`,
					[idProduto, descontoPromocional, validaDe, validaAte, ativo],
				);

				resultado.inseridos++;
			} catch (error) {
				resultado.ignorados++;
				resultado.erros.push({
					linha: numeroLinha,
					part_number: String(linha.part_number || "").trim(),
					erro: error.message,
				});
			}
		}

		return res.json({
			success: true,
			message: `Importação concluída. ${resultado.inseridos} promoção(ões) importada(s).`,
			...resultado,
		});
	} catch (error) {
		console.error("Erro ao importar promoções:", error);
		return res.status(500).json({
			error: "Erro ao importar promoções por planilha.",
		});
	}
});

/**
 * PUT /api/admin/pricing/promotions/:id
 */
router.put("/promotions/:id", async (req, res) => {
	try {
		const id = Number(req.params.id);
		if (!id) {
			return res.status(400).json({ error: "ID inválido." });
		}

		const { id_produto, desconto_promocional, valida_de, valida_ate, ativo } =
			req.body;

		const produtoId = Number(id_produto);

		if (!produtoId) {
			return res.status(400).json({ error: "id_produto é obrigatório." });
		}
		if (!String(valida_de || "").trim()) {
			return res.status(400).json({ error: "valida_de é obrigatório." });
		}
		if (!String(valida_ate || "").trim()) {
			return res.status(400).json({ error: "valida_ate é obrigatório." });
		}

		if (String(valida_ate) < String(valida_de)) {
			return res.status(400).json({
				error: "A data final não pode ser menor que a data inicial.",
			});
		}

		const sql = `
			UPDATE promocoes_produto
			SET
				id_produto = ?,
				desconto_promocional = ?,
				valida_de = ?,
				valida_ate = ?,
				ativo = ?
			WHERE id_promocao = ?
		`;

		const params = [
			produtoId,
			toNumber(desconto_promocional, 0),
			String(valida_de).trim(),
			String(valida_ate).trim(),
			toTinyInt(ativo, 1),
			id,
		];

		const [result] = await dbp.query(sql, params);

		if (result.affectedRows === 0) {
			return res.status(404).json({
				error: "Promoção não encontrada.",
			});
		}

		return res.json({
			success: true,
			message: "Promoção atualizada com sucesso.",
		});
	} catch (error) {
		console.error("Erro ao atualizar promoção:", error);
		return res.status(500).json({
			error: "Erro ao atualizar promoção.",
		});
	}
});

/**
 * DELETE /api/admin/pricing/promotions/:id
 */
router.delete("/promotions/:id", async (req, res) => {
	try {
		const id = Number(req.params.id);
		if (!id) {
			return res.status(400).json({ error: "ID inválido." });
		}

		const [result] = await dbp.query(
			`DELETE FROM promocoes_produto WHERE id_promocao = ?`,
			[id],
		);

		if (result.affectedRows === 0) {
			return res.status(404).json({
				error: "Promoção não encontrada.",
			});
		}

		return res.json({
			success: true,
			message: "Promoção removida com sucesso.",
		});
	} catch (error) {
		console.error("Erro ao remover promoção:", error);
		return res.status(500).json({
			error: "Erro ao remover promoção.",
		});
	}
});

/* ==========================================================
   SETTINGS
========================================================== */

/**
 * GET /api/admin/pricing/settings
 */
router.get("/settings", async (req, res) => {
	try {
		const [rows] = await dbp.query(`
			SELECT
				id,
				ie_discount_percentage,
				pix_discount_percentage,
				card_bv_markup_percentage,
				max_loyalty_discount_percentage,
				allow_loyalty_discount,
				allow_campaign_discount,
				allow_ie_discount,
				max_total_discount_percentage,
				created_at,
				updated_at
			FROM pricing_settings
			ORDER BY id ASC
			LIMIT 1
		`);

		if (!rows.length) {
			return res.json([]);
		}

		return res.json(rows[0]);
	} catch (error) {
		console.error("Erro ao buscar pricing_settings:", error);
		return res.status(500).json({
			error: "Erro ao buscar configurações gerais da engine.",
		});
	}
});

/**
 * PUT /api/admin/pricing/settings/:id
 */
router.put("/settings/:id", async (req, res) => {
	try {
		const id = Number(req.params.id);
		if (!id) {
			return res.status(400).json({ error: "ID inválido." });
		}

		const {
			ie_discount_percentage,
			pix_discount_percentage,
			card_bv_markup_percentage,
			max_loyalty_discount_percentage,
			allow_loyalty_discount,
			allow_campaign_discount,
			allow_ie_discount,
			max_total_discount_percentage,
		} = req.body;

		const [existingRows] = await dbp.query(
			`
			SELECT
				id,
				ie_discount_percentage,
				pix_discount_percentage,
				card_bv_markup_percentage,
				max_loyalty_discount_percentage,
				allow_loyalty_discount,
				allow_campaign_discount,
				allow_ie_discount,
				max_total_discount_percentage
			FROM pricing_settings
			WHERE id = ?
			LIMIT 1
			`,
			[id],
		);

		if (!existingRows.length) {
			return res.status(404).json({
				error: "Configuração da engine não encontrada.",
			});
		}

		const existing = existingRows[0];

		const ieDiscount =
			ie_discount_percentage !== undefined
				? toNumber(ie_discount_percentage, 0)
				: toNumber(existing.ie_discount_percentage, 0);

		const pixDiscount =
			pix_discount_percentage !== undefined
				? toNumber(pix_discount_percentage, 0)
				: toNumber(existing.pix_discount_percentage, 0);

		const cardBvMarkup =
			card_bv_markup_percentage !== undefined
				? toNumber(card_bv_markup_percentage, 0)
				: toNumber(existing.card_bv_markup_percentage, 0);

		const maxLoyaltyDiscount =
			max_loyalty_discount_percentage !== undefined
				? toNumber(max_loyalty_discount_percentage, 0)
				: toNumber(existing.max_loyalty_discount_percentage, 0);

		const maxDiscount =
			max_total_discount_percentage !== undefined
				? toNullableNumber(max_total_discount_percentage)
				: existing.max_total_discount_percentage;

		const allowLoyalty =
			allow_loyalty_discount !== undefined
				? toTinyInt(allow_loyalty_discount, 1)
				: toTinyInt(existing.allow_loyalty_discount, 1);

		const allowCampaign =
			allow_campaign_discount !== undefined
				? toTinyInt(allow_campaign_discount, 1)
				: toTinyInt(existing.allow_campaign_discount, 1);

		const allowIe =
			allow_ie_discount !== undefined
				? toTinyInt(allow_ie_discount, 1)
				: toTinyInt(existing.allow_ie_discount, 1);

		if (ieDiscount < 0) {
			return res.status(400).json({
				error: "O desconto de IE não pode ser negativo.",
			});
		}

		if (pixDiscount < 0) {
			return res.status(400).json({
				error: "O desconto PIX não pode ser negativo.",
			});
		}

		if (cardBvMarkup < 0) {
			return res.status(400).json({
				error: "O markup de 10x/BV não pode ser negativo.",
			});
		}

		if (maxLoyaltyDiscount < 0) {
			return res.status(400).json({
				error: "A fidelidade máxima não pode ser negativa.",
			});
		}

		if (maxDiscount !== null && maxDiscount < 0) {
			return res.status(400).json({
				error: "O desconto máximo total não pode ser negativo.",
			});
		}

		const sql = `
			UPDATE pricing_settings
			SET
				ie_discount_percentage = ?,
				pix_discount_percentage = ?,
				card_bv_markup_percentage = ?,
				max_loyalty_discount_percentage = ?,
				allow_loyalty_discount = ?,
				allow_campaign_discount = ?,
				allow_ie_discount = ?,
				max_total_discount_percentage = ?,
				updated_at = CURRENT_TIMESTAMP
			WHERE id = ?
		`;

		const params = [
			ieDiscount,
			pixDiscount,
			cardBvMarkup,
			maxLoyaltyDiscount,
			allowLoyalty,
			allowCampaign,
			allowIe,
			maxDiscount,
			id,
		];

		const [result] = await dbp.query(sql, params);

		if (result.affectedRows === 0) {
			return res.status(404).json({
				error: "Configuração da engine não encontrada.",
			});
		}

		return res.json({
			success: true,
			message: "Configurações gerais atualizadas com sucesso.",
		});
	} catch (error) {
		console.error("Erro ao atualizar pricing_settings:", error);
		return res.status(500).json({
			error: "Erro ao atualizar configurações gerais da engine.",
		});
	}
});

export default router;