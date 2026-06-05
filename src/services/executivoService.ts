import { apiFetch } from "@/lib/apiFetch";

type GetDashboardParams = {
	empresaId?: string;
	ambiente?: string;
	dataInicio?: string;
	dataFim?: string;
};

export type DetalhamentoReceitaLinha = {
	id: number;
	empresaId: string;
	tipoDocumento: string;
	docNum: number | null;
	numeroNF: number | string | null;
	dataEmissao: string | null;
	cliente: string | null;
	cardCode: string | null;
	partNumber: string | null;
	descricao: string | null;
	quantidade: number;
	receitaBruta: number;
	custoTotal: number;
	margemContribuicao: number;
	statusPagamento: string | null;
	filial: string | null;
};

export async function getDashboardExecutivo(params?: GetDashboardParams) {
	const query = new URLSearchParams();

	if (params?.empresaId) query.append("empresaId", params.empresaId);
	if (params?.ambiente) query.append("ambiente", params.ambiente);
	if (params?.dataInicio) query.append("dataInicio", params.dataInicio);
	if (params?.dataFim) query.append("dataFim", params.dataFim);

	const url = `/api/executivo/dashboard${
		query.toString() ? `?${query.toString()}` : ""
	}`;

	const json = await apiFetch(url);

	if (!json.success) {
		throw new Error(json.message || "Erro ao carregar dashboard executivo.");
	}

	return json.data;
}

export type ContasReceberTitulo = {
	id: number;
	empresaId: string;
	docEntry: number | null;
	docNum: number | null;
	numeroNF: string | null;
	cardCode: string | null;
	cliente: string | null;
	filial: string | null;
	dataEmissao: string | null;
	dataVencimento: string | null;
	valorDocumento: number;
	valorPago: number;
	saldoEmAberto: number;
	diasEmAberto: number;
	statusVencimento: "a_vencer" | "vencido" | "vence_hoje";
};

export type ContasPagarTitulo = {
	id: number;
	empresaId: string;
	docEntry: number | null;
	docNum: number | null;
	numeroNF: string | null;
	cardCode: string | null;
	fornecedor: string | null;
	filial: string | null;
	dataEmissao: string | null;
	dataVencimento: string | null;
	valorDocumento: number;
	valorPago: number;
	saldoEmAberto: number;
	diasEmAberto: number;
	statusVencimento: "a_vencer" | "vencido" | "vence_hoje";
};

export async function getDetalhamentoContasPagar(params?: GetDashboardParams) {
	const query = new URLSearchParams();

	if (params?.empresaId)  query.append("empresaId",  params.empresaId);
	if (params?.ambiente)   query.append("ambiente",   params.ambiente);
	if (params?.dataInicio) query.append("dataInicio", params.dataInicio);
	if (params?.dataFim)    query.append("dataFim",    params.dataFim);

	query.append("limit", "500");

	const url = `/api/executivo/contas-pagar/detalhamento?${query.toString()}`;

	const json = await apiFetch(url);

	if (!json.success) {
		throw new Error(
			json.message || "Erro ao carregar detalhamento de contas a pagar."
		);
	}

	return json.data as {
		totalTitulos: number;
		titulos: ContasPagarTitulo[];
	};
}

export async function getDetalhamentoContasReceber(params?: GetDashboardParams) {
	const query = new URLSearchParams();

	if (params?.empresaId)  query.append("empresaId",  params.empresaId);
	if (params?.ambiente)   query.append("ambiente",   params.ambiente);
	if (params?.dataInicio) query.append("dataInicio", params.dataInicio);
	if (params?.dataFim)    query.append("dataFim",    params.dataFim);

	query.append("limit", "500");

	const url = `/api/executivo/contas-receber/detalhamento?${query.toString()}`;

	const json = await apiFetch(url);

	if (!json.success) {
		throw new Error(
			json.message || "Erro ao carregar detalhamento de contas a receber."
		);
	}

	return json.data as {
		totalTitulos: number;
		titulos: ContasReceberTitulo[];
	};
}

export type SaldoBancarioConta = {
	id: number;
	empresaId: string;
	acctCode: string;
	acctName: string | null;
	filial: string | null;
	saldo: number;
	moeda: string;
	dataReferencia: string | null;
};

export type EstoqueItem = {
	id: number;
	empresaId: string;
	itemCode: string;
	itemName: string | null;
	deposito: string | null;
	filial: string | null;
	quantidade: number;
	precoMedio: number;
	valorTotal: number;
	dataReferencia: string | null;
};

export type GeracaoCaixaLinha = {
	id: number;
	empresaId: string;
	tipo: "entrada" | "saida";
	docEntry: number;
	docNum: number | null;
	docDate: string | null;
	cardCode: string | null;
	cardName: string | null;
	filial: string | null;
	cashSum: number;
	transferSum: number;
	boeSum: number;
	valorTotal: number;
};

export async function getDetalhamentoGeracaoCaixa(params?: GetDashboardParams) {
	const query = new URLSearchParams();

	if (params?.empresaId)  query.append("empresaId",  params.empresaId);
	if (params?.ambiente)   query.append("ambiente",   params.ambiente);
	if (params?.dataInicio) query.append("dataInicio", params.dataInicio);
	if (params?.dataFim)    query.append("dataFim",    params.dataFim);
	query.append("limit", "500");

	const url = `/api/executivo/geracao-caixa/detalhamento?${query.toString()}`;
	const json = await apiFetch(url);

	if (!json.success) {
		throw new Error(json.message || "Erro ao carregar geração de caixa.");
	}

	return json.data as {
		totalLinhas: number;
		linhas: GeracaoCaixaLinha[];
	};
}

export async function getDetalhamentoEstoque(params?: {
	empresaId?: string;
	ambiente?: string;
}) {
	const query = new URLSearchParams();

	if (params?.empresaId) query.append("empresaId", params.empresaId);
	if (params?.ambiente) query.append("ambiente", params.ambiente);
	query.append("limit", "500");

	const url = `/api/executivo/estoque/detalhamento?${query.toString()}`;

	const json = await apiFetch(url);

	if (!json.success) {
		throw new Error(json.message || "Erro ao carregar detalhamento do estoque.");
	}

	return json.data as {
		totalLinhas: number;
		linhas: EstoqueItem[];
	};
}

export async function getDetalhamentoSaldoBancario(params?: {
	empresaId?: string;
	ambiente?: string;
}) {
	const query = new URLSearchParams();

	if (params?.empresaId) query.append("empresaId", params.empresaId);
	if (params?.ambiente) query.append("ambiente", params.ambiente);

	const url = `/api/executivo/saldo-bancario/detalhamento?${query.toString()}`;

	const json = await apiFetch(url);

	if (!json.success) {
		throw new Error(
			json.message || "Erro ao carregar detalhamento do saldo bancário."
		);
	}

	return json.data as {
		totalContas: number;
		contas: SaldoBancarioConta[];
	};
}

export type ReceitaMensalItem = {
	mesAno: string;
	mes: string;
	LATAM: number;
	APAC: number;
	cmvLatam: number;
	cmvApac: number;
	margemLatam: number;
	margemApac: number;
	margemPctLatam: number;
	margemPctApac: number;
};

export async function getReceitaMensal(params?: GetDashboardParams) {
	const query = new URLSearchParams();
	if (params?.ambiente) query.append("ambiente", params.ambiente);
	if (params?.dataInicio) query.append("dataInicio", params.dataInicio);
	if (params?.dataFim) query.append("dataFim", params.dataFim);

	const url = `/api/executivo/receita-mensal${query.toString() ? `?${query.toString()}` : ""}`;
	const json = await apiFetch(url);
	if (!json.success) throw new Error(json.message || "Erro ao carregar receita mensal.");
	return json.data as { meses: ReceitaMensalItem[] };
}

export type AgingItem = {
	faixa: string;
	aReceber: number;
	aPagar: number;
};

export async function getAgingFinanceiro(params?: { empresaId?: string; ambiente?: string }) {
	const query = new URLSearchParams();
	if (params?.empresaId) query.append("empresaId", params.empresaId);
	if (params?.ambiente) query.append("ambiente", params.ambiente);

	const url = `/api/executivo/aging-financeiro${query.toString() ? `?${query.toString()}` : ""}`;
	const json = await apiFetch(url);
	if (!json.success) throw new Error(json.message || "Erro ao carregar aging financeiro.");
	return json.data as { faixas: AgingItem[] };
}

export type ResumoEmpresaItem = {
	empresa: string;
	receita: number;
	cmv: number;
	margemRS: number;
	margemPct: number;
	contasReceber: number;
	contasPagar: number;
	saldoBancario: number;
	estoque: number;
};

export async function getResumoEmpresas(params?: GetDashboardParams) {
	const query = new URLSearchParams();
	if (params?.ambiente) query.append("ambiente", params.ambiente);
	if (params?.dataInicio) query.append("dataInicio", params.dataInicio);
	if (params?.dataFim) query.append("dataFim", params.dataFim);

	const url = `/api/executivo/resumo-empresas${query.toString() ? `?${query.toString()}` : ""}`;
	const json = await apiFetch(url);
	if (!json.success) throw new Error(json.message || "Erro ao carregar resumo por empresa.");
	return json.data as { empresas: ResumoEmpresaItem[] };
}

export type TopSkuItem = {
	empresaId: string;
	sku: string;
	descricao: string;
	quantidade: number;
	valor: number;
	empresa: string;
};

export async function getTopSkus(params?: { empresaId?: string; ambiente?: string; limit?: number }) {
	const query = new URLSearchParams();
	if (params?.empresaId) query.append("empresaId", params.empresaId);
	if (params?.ambiente) query.append("ambiente", params.ambiente);
	if (params?.limit) query.append("limit", String(params.limit));

	const url = `/api/executivo/top-skus${query.toString() ? `?${query.toString()}` : ""}`;
	const json = await apiFetch(url);
	if (!json.success) throw new Error(json.message || "Erro ao carregar top SKUs.");
	return json.data as { totalSkus: number; skus: TopSkuItem[] };
}

export type CaixaProjetadoItem = {
	semana: string;
	saldo: number;
};

export async function getCaixaProjetado(params?: { empresaId?: string; ambiente?: string }) {
	const query = new URLSearchParams();
	if (params?.empresaId) query.append("empresaId", params.empresaId);
	if (params?.ambiente) query.append("ambiente", params.ambiente);

	const url = `/api/executivo/caixa-projetado${query.toString() ? `?${query.toString()}` : ""}`;
	const json = await apiFetch(url);
	if (!json.success) throw new Error(json.message || "Erro ao carregar caixa projetado.");
	return json.data as { saldoAtual: number; semanas: CaixaProjetadoItem[] };
}

export async function getDetalhamentoReceita(params?: GetDashboardParams) {
	const query = new URLSearchParams();

	if (params?.empresaId) query.append("empresaId", params.empresaId);
	if (params?.ambiente) query.append("ambiente", params.ambiente);
	if (params?.dataInicio) query.append("dataInicio", params.dataInicio);
	if (params?.dataFim) query.append("dataFim", params.dataFim);

	query.append("limit", "500");

	const url = `/api/executivo/faturamento/detalhamento?${query.toString()}`;

	const json = await apiFetch(url);

	if (!json.success) {
		throw new Error(
			json.message || "Erro ao carregar detalhamento da receita."
		);
	}

	return json.data as {
		totalLinhas: number;
		linhas: DetalhamentoReceitaLinha[];
	};
}

export type PvEmAberto = {
	docNum: number;
	docDate: string | null;
	docDueDate: string | null;
	cardCode: string;
	cardName: string;
	docTotal: number;
	docCurrency: string;
};

export type PvsEmAbertoResult = {
	periodo: { dataInicio: string; dataFim: string };
	count: number;
	total: number;
	pvs: PvEmAberto[];
};

export async function getPvsEmAberto(params: { dataInicio: string; dataFim: string }): Promise<PvsEmAbertoResult> {
	const query = new URLSearchParams({ dataInicio: params.dataInicio, dataFim: params.dataFim });
	const json = await apiFetch(`/api/executivo/pvs-em-aberto?${query}`);
	if (!json.success) throw new Error(json.error || "Erro ao carregar PVs em aberto.");
	return json.data as PvsEmAbertoResult;
}

export async function getCotacaoUSD(): Promise<{ cotacao: number; data: string }> {
	const json = await apiFetch("/api/executivo/cotacao-usd");
	if (!json.success) throw new Error(json.error || "Erro ao obter cotação.");
	return { cotacao: json.cotacao, data: json.data };
}

export async function getConciliacao(): Promise<boolean> {
	const json = await apiFetch("/api/executivo/conciliacao");
	return json.conciliado ?? false;
}

export async function postConciliacao(conciliado: boolean): Promise<void> {
	await apiFetch("/api/executivo/conciliacao", {
		method: "POST",
		body: JSON.stringify({ conciliado }),
	});
}