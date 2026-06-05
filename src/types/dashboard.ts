// src/types/dashboard.ts
/**
 * Tipagens do dashboard comercial/operacional.
 * ------------------------------------------------
 * Objetivo:
 * - Centralizar os contratos de dados usados na tela
 * - Facilitar a troca futura do mock pelo backend real
 * - Garantir previsibilidade e autocomplete no front
 */

export type DashboardPeriod =
	| "mes_atual"
	| "ultimos_7_dias"
	| "ultimos_30_dias";

export interface DashboardKpi {
	label: string;
	value: number;
	previousValue?: number;
	unit?: "currency" | "number" | "percent";
	helperText?: string;
}

export interface DashboardSeller {
	id: number;
	nome: string;
	foto?: string | null;
	propostas: number;
	aprovadas: number;
	receita: number;
	taxaConversao: number;
}

export interface DashboardProduct {
	id: number;
	nome: string;
	partNumber: string;
	quantidadeVendida: number;
	valorVendido: number;
	lucroBruto: number;
	margemPercentual: number;
}

export interface DashboardPurchaseItem {
	id: number;
	partNumber: string;
	descricao: string;
	pvAberto: number;
	estoqueFisico: number;
	transito: number;
	saldoFinal: number;
	comprar: number;
	criticidade: "alta" | "media" | "baixa";
}

export interface DashboardSummary {
	period: DashboardPeriod;
	atualizacaoEm: string;

	headline: {
		receitaMes: number;
		walletAberto: number;
		receitaMaisWallet: number;
		metaMensal: number;
	};

	kpis: {
		faturado: DashboardKpi;
		wallet: DashboardKpi;
		margem: DashboardKpi;
		pedidosAbertos: DashboardKpi;
	};

	operacao: {
		estoqueFisicoTotal: number;
		itensEmTransito: number;
		saldoProjetado: number;
		itensCriticos: number;
	};

	rankingVendedores: DashboardSeller[];
	topProdutos: DashboardProduct[];
	compras: DashboardPurchaseItem[];
}
