// backend/services/sapExecutiveFaturamentoService.js
import { sapFetchAllPages } from "./sapExecutiveClient.js";

export const EMPRESAS_SAP = {
	LATAM: { id: "LATAM", label: "AR70 LATAM" },
	APAC: { id: "APAC", label: "AR70 APAC" },
};

const FILIAL_PADRAO = "Teison Brasil Ltda - SC";

const USAGES_IGNORADOS_FATURAMENTO = [
	33, // Bonificação
	12, // Doação ou Brinde
	15, // Garantia
	24, // Remessa conta e ordem
	29, // Remessa
];

export function validarEmpresa(empresaId) {
	if (!EMPRESAS_SAP[empresaId]) {
		throw new Error(`Empresa inválida: ${empresaId}`);
	}

	return EMPRESAS_SAP[empresaId];
}

function formatarDataSap(data) {
	if (!data || typeof data !== "string") return null;
	return data.split("T")[0];
}

function deveIgnorarCfop(cfop) {
	const cfopsIgnorados = ["6905", "6923"];
	return cfopsIgnorados.includes(String(cfop ?? "").trim());
}

function deveIgnorarUsage(usage) {
	return USAGES_IGNORADOS_FATURAMENTO.includes(Number(usage));
}

function deveIgnorarItem(itemCode) {
	const item = String(itemCode ?? "").trim().toUpperCase();

	if (!item) return true;
	if (item.startsWith("DES")) return true;
	if (!/^[0-9]/.test(item)) return true;

	return false;
}

function deveIgnorarCliente(cardName) {
	return String(cardName ?? "").trim().toUpperCase() === "TEISON BRASIL LTDA";
}

function deveIgnorarFilial(documento, filial) {
	if (!filial) return false;
	return String(documento?.BPLName ?? "").trim() !== filial;
}

function getTipoDocBase(baseType) {
	switch (Number(baseType)) {
		case -1:
			return "";
		case 13:
			return "NF de Saída Cancelada";
		case 15:
			return "Entrega";
		case 17:
			return "Pedido de Venda";
		default:
			return "Outro documento";
	}
}

function getTipoDocBaseDevolucao(baseType) {
	switch (Number(baseType)) {
		case -1:
			return "";
		case 13:
			return "Nota de Saída";
		case 15:
			return "Entrega Cancelada";
		case 16:
			return "Devolução";
		case 17:
			return "Pedido de Venda";
		case 203:
			return "Fatura de Adiantamento";
		default:
			return "Outro documento";
	}
}

function deveIgnorarLinhaAnaliseVendas(linha) {
	if (deveIgnorarItem(linha.ItemCode)) return true;
	if (deveIgnorarCfop(linha.CFOPCode)) return true;
	if (deveIgnorarUsage(linha.Usage)) return true;
	if (linha.FreeChrgBP === "Y" || linha.FreeChrgBP === "tYES") return true;

	return false;
}

function calcularValoresNotaSaida(linha, documento) {
	const receitaBruta = Number(linha.LineTotal ?? 0);
	const quantidade = Number(linha.Quantity ?? 0);

	const lucroBruto = Number(linha.GrossProfit ?? 0);
	const custoTotal = receitaBruta - lucroBruto;
	const custoUnitario = quantidade > 0 ? custoTotal / quantidade : 0;

	const despesasAdicionais = Number(documento.TotalExpns ?? 0);
	const margemContribuicao = lucroBruto + despesasAdicionais;

	return {
		receitaBruta,
		quantidade,
		custoUnitario,
		custoTotal,
		despesasAdicionais,
		margemContribuicao,
		margemContribuicaoPercentual:
			receitaBruta === 0 ? 0 : margemContribuicao / receitaBruta,
	};
}

function calcularValoresDevolucao(linha, documento) {
	const lineTotalOriginal = Number(linha.LineTotal ?? 0);
	const receitaBruta = lineTotalOriginal * -1;

	const quantidade = Number(linha.Quantity ?? 0);
	const lucroBrutoOriginal = Number(linha.GrossProfit ?? 0);

	const custoTotalOriginal = lineTotalOriginal - lucroBrutoOriginal;
	const custoTotal = custoTotalOriginal * -1;
	const custoUnitario = quantidade > 0 ? custoTotal / quantidade : 0;

	const despesasAdicionais = Number(documento.TotalExpns ?? 0) * -1;
	const margemContribuicao = lucroBrutoOriginal * -1 + despesasAdicionais;

	return {
		receitaBruta,
		quantidade,
		custoUnitario,
		custoTotal,
		despesasAdicionais,
		margemContribuicao,
		margemContribuicaoPercentual:
			receitaBruta === 0 ? 0 : margemContribuicao / receitaBruta,
	};
}

export function normalizarLinhaFaturamento({ empresaId, tipoDoc, linha }) {
	return {
		empresa_id: empresaId,
		tipo_doc: tipoDoc,

		doc_num: linha.doc_num ?? null,
		data_emissao: linha.data_emissao ?? null,
		tipo_doc_base: linha.tipo_doc_base ?? null,
		doc_base: linha.doc_base ?? null,
		filial: linha.filial ?? null,
		numero_nf: linha.numero_nf ?? null,

		card_code: linha.card_code ?? null,
		cpf_cnpj: linha.cpf_cnpj ?? null,
		cliente: linha.cliente ?? null,

		projeto: linha.projeto ?? null,
		part_number: linha.part_number ?? null,
		grupo_itens: linha.grupo_itens ?? null,
		descricao: linha.descricao ?? null,
		cfop: linha.cfop ?? null,
		deposito: linha.deposito ?? null,

		quantidade: Number(linha.quantidade ?? 0),
		valor_unitario: Number(linha.valor_unitario ?? 0),
		receita_bruta: Number(linha.receita_bruta ?? 0),

		custo_unitario: Number(linha.custo_unitario ?? 0),
		custo_total: Number(linha.custo_total ?? 0),

		despesas_adicionais: Number(linha.despesas_adicionais ?? 0),
		vendedor: linha.vendedor ?? null,
		departamento: linha.departamento ?? null,
		imposto_total: Number(linha.imposto_total ?? 0),

		data_vencimento: linha.data_vencimento ?? null,
		valor_nfe: Number(linha.valor_nfe ?? 0),
		valor_pago: Number(linha.valor_pago ?? 0),
		saldo_devido: Number(linha.saldo_devido ?? 0),
		status_pagamento: linha.status_pagamento ?? null,

		margem_contribuicao: Number(linha.margem_contribuicao ?? 0),
		margem_contribuicao_percentual: Number(
			linha.margem_contribuicao_percentual ?? 0
		),

		municipio_cliente: linha.municipio_cliente ?? null,
		estado_cliente: linha.estado_cliente ?? null,
	};
}

async function extrairNotasSaida({
	empresaId,
	ambiente = "HML",
	dataInicio,
	dataFim,
	filial = FILIAL_PADRAO,
}) {
	const filter = [
		`DocDate ge '${dataInicio}'`,
		`DocDate le '${dataFim}'`,
		`Cancelled eq 'N'`,
	].join(" and ");

	const path = `Invoices?$filter=${encodeURIComponent(filter)}`;

	const resultado = await sapFetchAllPages({
		empresaId,
		ambiente,
		path,
	});

	const linhasNormalizadas = [];

	for (const invoice of resultado.linhas) {
		if (deveIgnorarFilial(invoice, filial)) continue;
		if (deveIgnorarCliente(invoice.CardName)) continue;

		const linhas = invoice.DocumentLines ?? [];

		for (const linha of linhas) {
			if (deveIgnorarLinhaAnaliseVendas(linha)) continue;

			const valores = calcularValoresNotaSaida(linha, invoice);

			linhasNormalizadas.push(
				normalizarLinhaFaturamento({
					empresaId,
					tipoDoc: "Nota de Saída",
					linha: {
						doc_num: invoice.DocNum,
						data_emissao: formatarDataSap(invoice.DocDate),
						tipo_doc_base: getTipoDocBase(linha.BaseType),
						doc_base: linha.BaseRef,
						filial: invoice.BPLName ?? null,
						numero_nf: invoice.Serial,
						card_code: invoice.CardCode,
						cpf_cnpj: null,
						cliente: invoice.CardName,
						projeto: linha.Project,
						part_number: linha.ItemCode,
						grupo_itens: null,
						descricao: linha.ItemDescription,
						cfop: linha.CFOPCode,
						deposito: linha.WarehouseCode,

						quantidade: valores.quantidade,
						valor_unitario: linha.UnitPrice ?? linha.Price,
						receita_bruta: valores.receitaBruta,

						custo_unitario: valores.custoUnitario,
						custo_total: valores.custoTotal,

						despesas_adicionais: valores.despesasAdicionais,
						vendedor: invoice.SalesPersonCode != null ? String(invoice.SalesPersonCode) : null,
						departamento: invoice.U_Departamento,
						imposto_total: invoice.VatSum,
						data_vencimento: formatarDataSap(invoice.DocDueDate),
						valor_nfe: Number(invoice.DocTotal ?? 0),
						valor_pago: invoice.PaidSum,
						saldo_devido:
							Number(invoice.DocTotal ?? 0) - Number(invoice.PaidSum ?? 0),
						status_pagamento:
							Number(invoice.DocTotal ?? 0) === Number(invoice.PaidSum ?? 0)
								? "Pago"
								: "Pendente",
						margem_contribuicao: valores.margemContribuicao,
						margem_contribuicao_percentual:
							valores.margemContribuicaoPercentual,
						municipio_cliente: null,
						estado_cliente: null,
					},
				})
			);
		}
	}

	return {
		tipoDoc: "Nota de Saída",
		paginas: resultado.paginas,
		totalDocumentos: resultado.totalLinhas,
		totalLinhas: linhasNormalizadas.length,
		linhas: linhasNormalizadas,
	};
}

async function extrairDevolucoes({
	empresaId,
	ambiente = "HML",
	dataInicio,
	dataFim,
	filial = FILIAL_PADRAO,
}) {
	const filter = [
		`DocDate ge '${dataInicio}'`,
		`DocDate le '${dataFim}'`,
		`Cancelled eq 'N'`,
	].join(" and ");

	const path = `CreditNotes?$filter=${encodeURIComponent(filter)}`;

	const resultado = await sapFetchAllPages({
		empresaId,
		ambiente,
		path,
	});

	const linhasNormalizadas = [];

	for (const creditNote of resultado.linhas) {
		if (deveIgnorarFilial(creditNote, filial)) continue;
		if (deveIgnorarCliente(creditNote.CardName)) continue;

		const linhas = creditNote.DocumentLines ?? [];

		for (const linha of linhas) {
			if (deveIgnorarLinhaAnaliseVendas(linha)) continue;

			const valores = calcularValoresDevolucao(linha, creditNote);

			linhasNormalizadas.push(
				normalizarLinhaFaturamento({
					empresaId,
					tipoDoc: "Devolução",
					linha: {
						doc_num: creditNote.DocNum,
						data_emissao: formatarDataSap(creditNote.DocDate),
						tipo_doc_base: getTipoDocBaseDevolucao(linha.BaseType),
						doc_base: linha.BaseRef,
						filial: creditNote.BPLName ?? null,
						numero_nf: creditNote.Serial,
						card_code: creditNote.CardCode,
						cpf_cnpj: null,
						cliente: creditNote.CardName,
						projeto: linha.Project,
						part_number: linha.ItemCode,
						grupo_itens: null,
						descricao: linha.ItemDescription,
						cfop: linha.CFOPCode,
						deposito: linha.WarehouseCode,

						quantidade: valores.quantidade,
						valor_unitario: linha.UnitPrice ?? linha.Price,
						receita_bruta: valores.receitaBruta,

						custo_unitario: valores.custoUnitario,
						custo_total: valores.custoTotal,

						despesas_adicionais: valores.despesasAdicionais,
						vendedor: creditNote.SalesPersonCode != null ? String(creditNote.SalesPersonCode) : null,
						departamento: creditNote.U_Departamento,
						imposto_total: creditNote.VatSum,
						data_vencimento: formatarDataSap(creditNote.DocDueDate),
						valor_nfe: Number(creditNote.DocTotal ?? 0) * -1,
						valor_pago: creditNote.PaidSum,
						saldo_devido: 0,
						status_pagamento: "Devolução",
						margem_contribuicao: valores.margemContribuicao,
						margem_contribuicao_percentual:
							valores.margemContribuicaoPercentual,
						municipio_cliente: null,
						estado_cliente: null,
					},
				})
			);
		}
	}

	return {
		tipoDoc: "Devolução",
		paginas: resultado.paginas,
		totalDocumentos: resultado.totalLinhas,
		totalLinhas: linhasNormalizadas.length,
		linhas: linhasNormalizadas,
	};
}

export async function extrairFaturamentoExecutivo({
	empresaId,
	dataInicio,
	dataFim,
	ambiente = "HML",
	filial = null,
}) {
	validarEmpresa(empresaId);

	const notasSaida = await extrairNotasSaida({
		empresaId,
		ambiente,
		dataInicio,
		dataFim,
		filial,
	});

	const devolucoes = await extrairDevolucoes({
		empresaId,
		ambiente,
		dataInicio,
		dataFim,
		filial,
	});

	const linhas = [...notasSaida.linhas, ...devolucoes.linhas];

	return {
		empresaId,
		dataInicio,
		dataFim,
		ambiente,
		filial,
		totalPaginas: notasSaida.paginas + devolucoes.paginas,
		totalDocumentos: notasSaida.totalDocumentos + devolucoes.totalDocumentos,
		totalLinhas: linhas.length,
		resumo: {
			notasSaida: {
				paginas: notasSaida.paginas,
				documentos: notasSaida.totalDocumentos,
				linhas: notasSaida.totalLinhas,
			},
			entregas: {
				paginas: 0,
				documentos: 0,
				linhas: 0,
			},
			devolucoes: {
				paginas: devolucoes.paginas,
				documentos: devolucoes.totalDocumentos,
				linhas: devolucoes.totalLinhas,
			},
		},
		linhas,
	};
}