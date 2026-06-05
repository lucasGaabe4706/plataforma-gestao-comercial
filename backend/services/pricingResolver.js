/**
 * pricingResolver.js
 * ------------------------------------------------------------
 * Resolve os insumos do cálculo de preço:
 * - produto
 * - preço base ativo em preco_produtos
 * - faixa de faturamento
 * - fidelidade
 * - promoção ativa
 * - configurações gerais
 * - regra da forma de pagamento por faixa
 */

import db from "../db.js";
import { calcularPrecoItem } from "./pricingEngine.js";

const dbp = db.promise();

async function getProduto(idProduto) {
	const [rows] = await dbp.query(
		`
		SELECT id_produto, nome, part_number
		FROM produtos
		WHERE id_produto = ?
		  AND ativo = 1
		LIMIT 1
		`,
		[idProduto],
	);

	return rows[0] || null;
}

async function getPrecoBaseAtivo(idProduto) {
	const [rows] = await dbp.query(
		`
		SELECT id_preco, preco_base, preco_minimo, data_inicio, data_fim, ativo
		FROM preco_produtos
		WHERE id_produto = ?
		  AND ativo = 1
		  AND (data_fim IS NULL OR data_fim >= NOW())
		ORDER BY data_inicio DESC, id_preco DESC
		LIMIT 1
		`,
		[idProduto],
	);

	return rows[0] || null;
}

async function getBillingRangeByTotal(valorFaturamento) {
	const total = Number(valorFaturamento || 0);

	const [rows] = await dbp.query(
		`
		SELECT id, name, min_value, max_value, discount_percentage, is_active
		FROM billing_ranges
		WHERE is_active = 1
		  AND min_value <= ?
		  AND (max_value IS NULL OR max_value >= ?)
		ORDER BY min_value DESC, id DESC
		LIMIT 1
		`,
		[total, total],
	);

	return rows[0] || null;
}

async function getFidelidade(cardCode) {
	if (!cardCode) return null;

	const [rows] = await dbp.query(
		`
		SELECT id, card_code, loyalty_percentage, override_percentage
		FROM client_loyalty
		WHERE card_code = ?
		LIMIT 1
		`,
		[cardCode],
	);

	return rows[0] || null;
}

async function getPromocaoAtiva(idProduto) {
	const [rows] = await dbp.query(
		`
		SELECT id_promocao, desconto_promocional, valida_de, valida_ate, ativo
		FROM promocoes_produto
		WHERE id_produto = ?
		  AND ativo = 1
		  AND CURDATE() BETWEEN valida_de AND valida_ate
		ORDER BY id_promocao DESC
		LIMIT 1
		`,
		[idProduto],
	);

	return rows[0] || null;
}

async function getPricingSettings() {
	const [rows] = await dbp.query(
		`
		SELECT
		  id,
		  ie_discount_percentage,
		  pix_discount_percentage,
		  card_bv_markup_percentage,
		  allow_loyalty_discount,
		  allow_campaign_discount,
		  allow_ie_discount,
		  max_total_discount_percentage
		FROM pricing_settings
		ORDER BY id ASC
		LIMIT 1
		`,
	);

	return rows[0] || null;
}

async function getPaymentMethodRule(paymentMethodCode, billingRangeId) {
	if (!paymentMethodCode || !billingRangeId) return null;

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
		WHERE pm.code = ?
		  AND pm.is_active = 1
		  AND pmr.billing_range_id = ?
		  AND pmr.is_active = 1
		LIMIT 1
		`,
		[String(paymentMethodCode).trim(), Number(billingRangeId)],
	);

	return rows[0] || null;
}

function resolvePercentualFidelidade(fidelidade, settings) {
	const permiteFidelidade =
		settings && Number(settings.allow_loyalty_discount) === 1;

	if (!permiteFidelidade) return 0;

	return Number(
		fidelidade?.override_percentage ?? fidelidade?.loyalty_percentage ?? 0,
	);
}

function resolvePercentualCampanha(promocao, settings) {
	const permiteCampanha =
		settings && Number(settings.allow_campaign_discount) === 1;

	if (!permiteCampanha) return 0;

	return Number(promocao?.desconto_promocional || 0);
}

function resolvePercentualIe(settings) {
	const permiteIE = settings && Number(settings.allow_ie_discount) === 1;

	if (!permiteIE) return 0;

	return Number(settings?.ie_discount_percentage || 0);
}

function resolvePaymentAdjustment(rule) {
	if (!rule) {
		return {
			adjustmentType: null,
			adjustmentPercentage: 0,
		};
	}

	return {
		adjustmentType: String(rule.adjustment_type || "")
			.trim()
			.toLowerCase(),
		adjustmentPercentage: Number(rule.adjustment_percentage || 0),
	};
}

async function simularPreco({
	id_produto,
	quantidade,
	valor_faturamento,
	card_code,
	payment_method_code,
	possui_inscricao_estadual,
}) {
	const produto = await getProduto(id_produto);
	if (!produto) {
		throw new Error("Produto não encontrado.");
	}

	const precoAtivo = await getPrecoBaseAtivo(id_produto);
	if (!precoAtivo || Number(precoAtivo.preco_base || 0) <= 0) {
		throw new Error("Preço base ativo não encontrado para o produto.");
	}

	const faixa = await getBillingRangeByTotal(valor_faturamento);
	if (!faixa) {
		throw new Error(
			"Nenhuma faixa de faturamento ativa encontrada para o valor informado.",
		);
	}

	const fidelidade = await getFidelidade(card_code);
	const promocao = await getPromocaoAtiva(id_produto);
	const settings = await getPricingSettings();
	const paymentRule = await getPaymentMethodRule(payment_method_code, faixa.id);

	const percentualFaixa = Number(faixa.discount_percentage || 0);
	const percentualFidelidade = resolvePercentualFidelidade(
		fidelidade,
		settings,
	);
	const percentualCampanha = resolvePercentualCampanha(promocao, settings);
	const percentualIe = resolvePercentualIe(settings);

	const { adjustmentType, adjustmentPercentage } =
		resolvePaymentAdjustment(paymentRule);

	const calculo = calcularPrecoItem({
		precoBaseUnitario: precoAtivo.preco_base,
		quantidade,
		percentualFaixa,
		percentualFidelidade,
		percentualCampanha,
		possuiInscricaoEstadual: Boolean(possui_inscricao_estadual),
		percentualIe,

		// regra da forma de pagamento por faixa
		paymentAdjustmentType: adjustmentType,
		paymentAdjustmentPercentage: adjustmentPercentage,
		paymentMethodCode: payment_method_code,
	});

	const maxDiscount = settings?.max_total_discount_percentage;

	if (maxDiscount !== null && maxDiscount !== undefined) {
		const bruto = Number(calculo.precoTotalBruto || 0);
		const final = Number(calculo.precoTotalFinal || 0);

		if (bruto > 0) {
			const descontoEfetivo = (bruto - final) / bruto;

			if (descontoEfetivo > Number(maxDiscount)) {
				throw new Error(
					"O desconto total ultrapassa o limite configurado na engine.",
				);
			}
		}
	}

	return {
		produto,
		preco_base: precoAtivo,
		faixa_faturamento: faixa,
		fidelidade: fidelidade || null,
		promocao_ativa: promocao || null,
		settings: settings || null,
		payment_method_rule: paymentRule || null,
		calculo,
	};
}

export { simularPreco };
