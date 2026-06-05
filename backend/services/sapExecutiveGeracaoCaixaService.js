// backend/services/sapExecutiveGeracaoCaixaService.js
import { sapFetchAllPages } from "./sapExecutiveClient.js";
import { validarEmpresa } from "./sapExecutiveFaturamentoService.js";

const SELECT = "DocEntry,DocNum,DocDate,CardCode,CardName,CashSum,TransferSum,BillOfExchangeAmount,BPLID,BPLName,Cancelled";

function mapearPagamento(p, tipo) {
	const valorTotal =
		Number(p.CashSum || 0) +
		Number(p.TransferSum || 0) +
		Number(p.BillOfExchangeAmount || 0);

	return {
		tipo,
		doc_entry:    Number(p.DocEntry),
		doc_num:      p.DocNum ?? null,
		doc_date:     p.DocDate ? String(p.DocDate).split("T")[0] : null,
		card_code:    p.CardCode ?? null,
		card_name:    p.CardName ?? null,
		bpl_id:       p.BPLID ?? null,
		filial:       p.BPLName ?? null,
		cash_sum:     Number(p.CashSum || 0),
		transfer_sum: Number(p.TransferSum || 0),
		boe_sum:      Number(p.BillOfExchangeAmount || 0),
		valor_total:  valorTotal,
	};
}

export async function extrairGeracaoCaixaExecutivo({
	empresaId,
	ambiente = "HML",
	dataInicio,
	dataFim,
}) {
	validarEmpresa(empresaId);

	const filtro = encodeURIComponent(
		`DocDate ge '${dataInicio}' and DocDate le '${dataFim}' and Cancelled eq 'N'`
	);

	const [entradas, saidas] = await Promise.all([
		sapFetchAllPages({
			empresaId,
			ambiente,
			path: `IncomingPayments?$filter=${filtro}&$select=${SELECT}`,
		}),
		sapFetchAllPages({
			empresaId,
			ambiente,
			path: `VendorPayments?$filter=${filtro}&$select=${SELECT}`,
		}),
	]);

	const linhas = [
		...entradas.linhas.map((p) => mapearPagamento(p, "entrada")),
		...saidas.linhas.map((p) => mapearPagamento(p, "saida")),
	].filter((l) => l.valor_total > 0);

	return {
		empresaId,
		ambiente,
		dataInicio,
		dataFim,
		totalEntradas: entradas.linhas.length,
		totalSaidas:   saidas.linhas.length,
		totalLinhas:   linhas.length,
		linhas,
	};
}
