/**
 * pricingEngine.js
 * ------------------------------------------------------------
 * Motor de precificação do Hub de Vendas.
 *
 * Fonte oficial do preço base:
 * - preco_produtos.preco_base
 *
 * Regras espelhadas da planilha:
 * E = preço total bruto = preço base * quantidade
 * I = bônus por volume / desconto por faixa
 * G = bônus fidelidade = % sobre (E - I)
 * H = bônus campanha = % sobre (E - G - I)
 * K = ajuste da forma de pagamento
 * M = desconto IE = % sobre (E - I - K) quando houver desconto de forma
 * O = preço total final
 * N = preço final unitário = O / quantidade
 * P = preço total para exibição da forma com acréscimo (quando houver)
 *
 * Fonte da verdade:
 * - planilha comercial
 *
 * Regras validadas:
 * - fidelidade é calculada sobre (E - I)
 * - campanha é calculada sobre (E - I - G)
 * - pagamento do tipo discount é calculado sobre (E - I)
 * - IE NÃO usa fidelidade
 * - IE NÃO usa campanha
 * - IE só desconta K da base quando K for desconto
 * - markup não entra na base do IE
 * - markup é aplicado por último sobre a base já líquida após descontos e IE
 */

function toNumber(value) {
	const n = Number(value);
	return Number.isFinite(n) ? n : 0;
}

function roundMoney(value) {
	return Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;
}

function normalizeAdjustmentType(value) {
	return String(value || "")
		.trim()
		.toLowerCase();
}

function calcularPrecoItem({
	precoBaseUnitario,
	quantidade,
	percentualFaixa = 0,
	percentualFidelidade = 0,
	percentualCampanha = 0,
	possuiInscricaoEstadual = false,
	percentualIe = 0,
	paymentAdjustmentType = "",
	paymentAdjustmentPercentage = 0,
	paymentMethodCode = "",
}) {
	const precoBase = toNumber(precoBaseUnitario);
	const qtd = toNumber(quantidade);

	if (precoBase <= 0 || qtd <= 0) {
		return {
			precoBaseUnitario: 0,
			quantidade: qtd,
			precoTotalBruto: 0,

			percentualFaixa: 0,
			descontoFaixa: 0,

			percentualFidelidade: 0,
			bonusFidelidade: 0,

			percentualCampanha: 0,
			bonusCampanha: 0,

			paymentMethodCode: paymentMethodCode || "",
			paymentAdjustmentType: "",
			paymentAdjustmentPercentage: 0,
			descontoFormaPagamento: 0,
			acrescimoFormaPagamento: 0,

			percentualIe: 0,
			descontoIE: 0,

			precoTotalFinal: 0,
			precoFinalUnitario: 0,
			precoTotalFormatado: 0,
		};
	}

	const adjustmentType = normalizeAdjustmentType(paymentAdjustmentType);
	const adjustmentPercentage = toNumber(paymentAdjustmentPercentage);
	const faixa = toNumber(percentualFaixa);
	const fidelidade = toNumber(percentualFidelidade);
	const campanha = toNumber(percentualCampanha);
	const ie = toNumber(percentualIe);

	/* ==========================================================
	   ETAPA 1 — E = PREÇO TOTAL BRUTO
	========================================================== */
	const precoTotalBruto = precoBase * qtd;

	/* ==========================================================
	   ETAPA 2 — I = DESCONTO POR FAIXA
	   Fórmula: I = E * percentualFaixa
	========================================================== */
	const descontoFaixa = precoTotalBruto * faixa;

	/* ==========================================================
	   BASE 1 — (E - I)
	   Essa base é usada por:
	   - fidelidade
	   - desconto de forma de pagamento
	   - base inicial do IE
	========================================================== */
	const baseAposFaixa = precoTotalBruto - descontoFaixa;

	/* ==========================================================
	   ETAPA 3 — G = BÔNUS FIDELIDADE
	   Fórmula: G = (E - I) * percentualFidelidade
	========================================================== */
	const bonusFidelidade = baseAposFaixa * fidelidade;

	/* ==========================================================
	   ETAPA 4 — H = BÔNUS CAMPANHA
	   Fórmula: H = (E - I - G) * percentualCampanha
	========================================================== */
	const baseCampanha = baseAposFaixa - bonusFidelidade;
	const bonusCampanha = baseCampanha * campanha;

	/* ==========================================================
	   ETAPA 5 — K = AJUSTE FORMA DE PAGAMENTO (DESCONTO)
	   Regra validada:
	   - desconto da forma de pagamento NÃO usa fidelidade
	   - desconto da forma de pagamento NÃO usa campanha
	   - logo, a base correta é (E - I)
	========================================================== */
	let descontoFormaPagamento = 0;
	let acrescimoFormaPagamento = 0;

	if (adjustmentType === "discount") {
		descontoFormaPagamento = baseAposFaixa * adjustmentPercentage;
	}

	/* ==========================================================
	   ETAPA 6 — M = DESCONTO IE
	   Fórmula da planilha:
	   =SE(L2="SIM";(E-I-K)*5%;0)

	   Regras:
	   - IE não usa fidelidade
	   - IE não usa campanha
	   - IE não incide sobre markup
	   - se pagamento for desconto, K entra abatendo a base
	   - se pagamento for markup, a base permanece (E - I)
	========================================================== */
	let baseIE = baseAposFaixa;

	if (adjustmentType === "discount") {
		baseIE -= descontoFormaPagamento;
	}

	if (baseIE < 0) {
		baseIE = 0;
	}

	const descontoIE = possuiInscricaoEstadual ? baseIE * ie : 0;

	/* ==========================================================
	   ETAPA 7 — BASE COMERCIAL LÍQUIDA ANTES DO MARKUP
	   Aqui sim entram os descontos comerciais completos:
	   E - I - G - H - K - M
	========================================================== */
	const baseLiquidaAntesMarkup =
		precoTotalBruto -
		descontoFaixa -
		bonusFidelidade -
		bonusCampanha -
		descontoFormaPagamento -
		descontoIE;

	/* ==========================================================
	   ETAPA 8 — K = AJUSTE FORMA DE PAGAMENTO (MARKUP)
	   Regra:
	   - markup acontece por último
	   - não entra na base do IE
	   - é aplicado sobre a base já líquida
	========================================================== */
	if (adjustmentType === "markup") {
		acrescimoFormaPagamento =
			baseLiquidaAntesMarkup > 0
				? baseLiquidaAntesMarkup * adjustmentPercentage
				: 0;
	}

	/* ==========================================================
	   ETAPA 9 — TOTAL FINAL
	   O = base líquida + markup
	========================================================== */
	const precoTotalFinal = baseLiquidaAntesMarkup + acrescimoFormaPagamento;

	/* ==========================================================
	   ETAPA 10 — UNITÁRIO FINAL
	========================================================== */
	const precoFinalUnitario = precoTotalFinal / qtd;

	/* ==========================================================
	   ETAPA 11 — TOTAL FORMATADO
	========================================================== */
	const precoTotalFormatado = precoTotalFinal;

	return {
		precoBaseUnitario: roundMoney(precoBase),
		quantidade: qtd,
		precoTotalBruto: roundMoney(precoTotalBruto),

		percentualFaixa: faixa,
		descontoFaixa: roundMoney(descontoFaixa),

		percentualFidelidade: fidelidade,
		bonusFidelidade: roundMoney(bonusFidelidade),

		percentualCampanha: campanha,
		bonusCampanha: roundMoney(bonusCampanha),

		paymentMethodCode: String(paymentMethodCode || "").trim(),
		paymentAdjustmentType: adjustmentType,
		paymentAdjustmentPercentage: adjustmentPercentage,
		descontoFormaPagamento: roundMoney(descontoFormaPagamento),
		acrescimoFormaPagamento: roundMoney(acrescimoFormaPagamento),

		percentualIe: ie,
		descontoIE: roundMoney(descontoIE),

		precoTotalFinal: roundMoney(precoTotalFinal),
		precoFinalUnitario: roundMoney(precoFinalUnitario),
		precoTotalFormatado: roundMoney(precoTotalFormatado),
	};
}

export { calcularPrecoItem };
