// backend/services/executivoGeracaoCaixaRepository.js
import db from "../db.js";

export async function limparGeracaoCaixaPeriodo({ empresaId, ambiente, dataInicio, dataFim }) {
	await db.promise().query(
		`DELETE FROM executive_geracao_caixa
		 WHERE empresa_id = ? AND ambiente = ? AND doc_date BETWEEN ? AND ?`,
		[empresaId, ambiente, dataInicio, dataFim]
	);
}

export async function inserirGeracaoCaixa({ idRun, linhas, ambiente }) {
	if (!linhas.length) return 0;

	const values = linhas.map((l) => [
		idRun,
		l.empresa_id,
		ambiente,
		l.tipo,
		l.doc_entry,
		l.doc_num,
		l.doc_date,
		l.card_code,
		l.card_name,
		l.bpl_id,
		l.filial,
		l.cash_sum,
		l.transfer_sum,
		l.boe_sum,
		l.valor_total,
	]);

	const [result] = await db.promise().query(
		`INSERT INTO executive_geracao_caixa (
			id_run, empresa_id, ambiente, tipo,
			doc_entry, doc_num, doc_date,
			card_code, card_name, bpl_id, filial,
			cash_sum, transfer_sum, boe_sum, valor_total
		) VALUES ?
		ON DUPLICATE KEY UPDATE
			doc_num      = VALUES(doc_num),
			doc_date     = VALUES(doc_date),
			card_name    = VALUES(card_name),
			filial       = VALUES(filial),
			cash_sum     = VALUES(cash_sum),
			transfer_sum = VALUES(transfer_sum),
			boe_sum      = VALUES(boe_sum),
			valor_total  = VALUES(valor_total),
			updated_at   = NOW()`,
		[values]
	);

	return result.affectedRows;
}

export async function buscarKpisGeracaoCaixa({
	empresaId,
	ambiente,
	dataInicio,
	dataFim,
	filial = null,
}) {
	const params = [ambiente, dataInicio, dataFim];
	const filtros = [];

	if (empresaId) { filtros.push("AND empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("AND filial = ?");     params.push(filial); }

	const [rows] = await db.promise().query(
		`SELECT
			COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor_total ELSE 0 END), 0) AS totalEntradas,
			COALESCE(SUM(CASE WHEN tipo = 'saida'   THEN valor_total ELSE 0 END), 0) AS totalSaidas,
			COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor_total ELSE -valor_total END), 0) AS geracaoCaixa
		FROM executive_geracao_caixa
		WHERE ambiente = ?
		  AND doc_date BETWEEN ? AND ?
		  ${filtros.join(" ")}`,
		params
	);

	return rows[0];
}

export async function buscarDetalhamentoGeracaoCaixa({
	empresaId,
	ambiente,
	dataInicio,
	dataFim,
	filial = null,
	limit = 500,
}) {
	const params = [ambiente, dataInicio, dataFim];
	const filtros = ["ambiente = ?", "doc_date BETWEEN ? AND ?"];

	if (empresaId) { filtros.push("empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("filial = ?");      params.push(filial); }

	params.push(limit);

	const [rows] = await db.promise().query(
		`SELECT
			id, empresa_id, tipo,
			doc_entry, doc_num, doc_date,
			card_code, card_name, filial,
			cash_sum, transfer_sum, boe_sum, valor_total
		FROM executive_geracao_caixa
		WHERE ${filtros.join(" AND ")}
		ORDER BY doc_date DESC, tipo ASC
		LIMIT ?`,
		params
	);

	return rows.map((row) => ({
		id:          row.id,
		empresaId:   row.empresa_id,
		tipo:        row.tipo,
		docEntry:    row.doc_entry,
		docNum:      row.doc_num,
		docDate:     row.doc_date,
		cardCode:    row.card_code,
		cardName:    row.card_name,
		filial:      row.filial,
		cashSum:     Number(row.cash_sum || 0),
		transferSum: Number(row.transfer_sum || 0),
		boeSum:      Number(row.boe_sum || 0),
		valorTotal:  Number(row.valor_total || 0),
	}));
}
