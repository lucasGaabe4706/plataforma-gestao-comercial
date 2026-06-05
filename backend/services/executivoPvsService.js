// backend/services/executivoPvsService.js
// Sync de PVs em aberto: SAP Orders → executivo_pvs
import { sapRequest } from "../routes/sapClient.js";
import db from "../db.js";

const PREFIXOS_EXCLUIDOS = ["I", "W", "M", "Y"];
const USAGES_EXCLUIDOS = [19, 24]; // 19 = FATURA, 24 = Rem Conta e Ordem
const BATCH_SIZE = 10;

export async function syncPvs() {
	// Pagina todos os PVs abertos (SAP retorna 20 por página com odata.nextLink)
	const todos = [];
	let nextPath = `Orders?$filter=${encodeURIComponent("DocumentStatus eq 'bost_Open'")}&$select=DocEntry,DocNum,DocDate,DocDueDate,CardCode,CardName,DocTotal,DocCurrency&$orderby=DocDueDate asc&$top=500`;
	while (nextPath) {
		const data = await sapRequest(nextPath, { method: "GET" });
		todos.push(...(data?.value ?? []));
		nextPath = data?.["odata.nextLink"] ?? data?.["@odata.nextLink"] ?? null;
	}

	// Deduplica por DocEntry (paginação SAP pode retornar duplicatas)
	const uniqueMap = new Map(todos.map((o) => [o.DocEntry, o]));
	const candidatos = [...uniqueMap.values()].filter(
		(o) => !PREFIXOS_EXCLUIDOS.some((p) => String(o.CardCode ?? "").toUpperCase().startsWith(p))
	);

	const pvs = [];
	for (let i = 0; i < candidatos.length; i += BATCH_SIZE) {
		const lote = candidatos.slice(i, i + BATCH_SIZE);
		const results = await Promise.all(
			lote.map(async (o) => {
				try {
					const detail = await sapRequest(`Orders(${o.DocEntry})`, { method: "GET" });
					const lines = Array.isArray(detail?.DocumentLines) ? detail.DocumentLines : [];

					// Excluir PVs cuja utilização em todas as linhas é FATURA ou Rem Conta e Ordem
					if (lines.length > 0 && lines.every((l) => USAGES_EXCLUIDOS.includes(Number(l.Usage ?? -1)))) {
						return null;
					}

					// Calcula valor em aberto real: Price × RemainingOpenQuantity por linha
					const openAmount = lines.reduce(
						(sum, l) => sum + Number(l.Price ?? 0) * Number(l.RemainingOpenQuantity ?? 0),
						0
					);

					// Excluir PVs totalmente entregues (nada a faturar)
					if (openAmount === 0) return null;

					return { ...o, docTotal: openAmount };
				} catch {
					return { ...o, docTotal: Number(o.DocTotal ?? 0) };
				}
			})
		);
		pvs.push(...results.filter(Boolean));
	}

	const values = pvs.map((o) => [
		o.DocEntry,
		o.DocNum,
		String(o.DocDate ?? "").split("T")[0] || null,
		String(o.DocDueDate ?? "").split("T")[0] || null,
		o.CardCode ?? null,
		o.CardName ?? null,
		Number(o.docTotal ?? 0),
		o.DocCurrency ?? "BRL",
	]);

	await db.promise().query("DELETE FROM executivo_pvs");
	if (values.length > 0) {
		await db.promise().query(
			`INSERT INTO executivo_pvs
				(doc_entry, doc_num, doc_date, doc_due_date, card_code, card_name, doc_total, doc_currency)
			 VALUES ?`,
			[values]
		);
	}

	console.log(`[executivo/pvs] Sync concluído: ${pvs.length} PVs salvos`);
	return { total: pvs.length };
}
