// backend/services/sapExecutiveContasPagarService.js
import { sapFetchAllPages } from "./sapExecutiveClient.js";
import { validarEmpresa } from "./sapExecutiveFaturamentoService.js";

const FILIAL_PADRAO = "Teison Brasil Ltda - SC";
const PREFIXOS_INTERCOMPANY = ["I", "W", "M", "Y"];

function formatarDataSap(data) {
	if (!data || typeof data !== "string") return null;
	return data.split("T")[0];
}

function calcularDiasVencido(dataVencimento) {
	if (!dataVencimento) return 0;
	const hoje = new Date();
	hoje.setHours(0, 0, 0, 0);
	const venc = new Date(dataVencimento);
	venc.setHours(0, 0, 0, 0);
	return Math.floor((hoje - venc) / (1000 * 60 * 60 * 24));
}

function calcularStatusVencimento(dataVencimento) {
	const dias = calcularDiasVencido(dataVencimento);
	if (dias > 0) return "vencido";
	if (dias === 0) return "vence_hoje";
	return "a_vencer";
}

export async function extrairContasPagarExecutivo({
	empresaId,
	ambiente = "HML",
	filial = null,
}) {
	validarEmpresa(empresaId);

	const filter = [
		`DocumentStatus eq 'bost_Open'`,
		`Cancelled eq 'N'`,
	].join(" and ");

	const path = `PurchaseInvoices?$filter=${encodeURIComponent(filter)}`;

	const resultado = await sapFetchAllPages({ empresaId, ambiente, path });

	const titulos = [];

	for (const invoice of resultado.linhas) {
		if (filial && String(invoice.BPLName ?? "").trim() !== filial) continue;

		const cardCode = String(invoice.CardCode ?? "").toUpperCase();
		if (PREFIXOS_INTERCOMPANY.some((p) => cardCode.startsWith(p))) continue;

		const valorDocumento = Number(invoice.DocTotal ?? 0);
		const valorPago = Number(invoice.PaidToDate ?? invoice.PaidSum ?? 0);
		const saldoEmAberto = valorDocumento - valorPago;

		if (saldoEmAberto <= 0) continue;

		const dataVencimento = formatarDataSap(invoice.DocDueDate);
		const diasVencido = calcularDiasVencido(dataVencimento);

		titulos.push({
			empresa_id: empresaId,
			doc_entry: invoice.DocEntry ?? null,
			doc_num: invoice.DocNum ?? null,
			numero_nf: invoice.NumAtCard ?? invoice.Serial ?? null,
			card_code: invoice.CardCode ?? null,
			fornecedor: invoice.CardName ?? null,
			filial: invoice.BPLName ?? null,
			data_emissao: formatarDataSap(invoice.DocDate),
			data_vencimento: dataVencimento,
			valor_documento: valorDocumento,
			valor_pago: valorPago,
			saldo_em_aberto: saldoEmAberto,
			dias_em_aberto: Math.max(0, diasVencido),
			status_vencimento: calcularStatusVencimento(dataVencimento),
		});
	}

	return {
		empresaId,
		ambiente,
		totalDocumentos: resultado.totalLinhas,
		totalTitulos: titulos.length,
		paginas: resultado.paginas,
		titulos,
	};
}
