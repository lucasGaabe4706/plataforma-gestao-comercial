// backend/services/executivoContasReceberRepository.js
import db from "../db.js";

export async function limparContasReceberEmpresa({ empresaId, ambiente }) {
	await db.promise().query(
		`DELETE FROM executive_contas_receber
		 WHERE empresa_id = ? AND ambiente = ?`,
		[empresaId, ambiente]
	);
}

export async function inserirContasReceber({ titulos, ambiente }) {
	if (!titulos.length) return 0;

	const values = titulos.map((t) => [
		t.empresa_id,
		ambiente,
		t.doc_entry,
		t.doc_num,
		t.numero_nf,
		t.card_code,
		t.cliente,
		t.filial,
		t.data_emissao,
		t.data_vencimento,
		t.valor_documento,
		t.valor_pago,
		t.saldo_em_aberto,
		t.dias_em_aberto,
		t.status_vencimento,
	]);

	const [result] = await db.promise().query(
		`INSERT INTO executive_contas_receber (
			empresa_id,
			ambiente,
			doc_entry,
			doc_num,
			numero_nf,
			card_code,
			cliente,
			filial,
			data_emissao,
			data_vencimento,
			valor_documento,
			valor_pago,
			saldo_em_aberto,
			dias_em_aberto,
			status_vencimento
		) VALUES ?`,
		[values]
	);

	return result.affectedRows;
}

export async function buscarKpisContasReceber({ empresaId, ambiente, filial = null, dataInicio = null, dataFim = null }) {
	const params = [ambiente];
	const filtros = [];

	if (empresaId)  { filtros.push("AND empresa_id = ?");        params.push(empresaId); }
	if (filial)     { filtros.push("AND filial = ?");             params.push(filial); }
	if (dataInicio) { filtros.push("AND data_vencimento >= ?");   params.push(dataInicio); }
	if (dataFim)    { filtros.push("AND data_vencimento <= ?");   params.push(dataFim); }

	const filtroEmpresa = filtros.join(" ");

	const [rows] = await db.promise().query(
		`SELECT
			COALESCE(SUM(saldo_em_aberto), 0)                                                        AS totalEmAberto,
			COALESCE(SUM(CASE WHEN status_vencimento = 'vencido'    THEN saldo_em_aberto ELSE 0 END), 0) AS totalVencido,
			COALESCE(SUM(CASE WHEN status_vencimento = 'a_vencer'   THEN saldo_em_aberto ELSE 0 END), 0) AS totalAVencer,
			COALESCE(SUM(CASE WHEN status_vencimento = 'vence_hoje' THEN saldo_em_aberto ELSE 0 END), 0) AS totalVenceHoje,
			COUNT(*) AS totalTitulos
		FROM executive_contas_receber
		WHERE ambiente = ?
		  ${filtroEmpresa}`,
		params
	);

	return rows[0];
}

export async function buscarAgingContasReceber({ empresaId, ambiente, filial = null }) {
	const params = [ambiente];
	const filtros = [];

	if (empresaId) { filtros.push("AND empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("AND filial = ?");     params.push(filial); }

	const [rows] = await db.promise().query(
		`SELECT
			CASE
				WHEN status_vencimento = 'vencido' THEN 'Vencido'
				WHEN DATEDIFF(data_vencimento, CURDATE()) <= 30 THEN '0-30 dias'
				WHEN DATEDIFF(data_vencimento, CURDATE()) <= 60 THEN '31-60 dias'
				WHEN DATEDIFF(data_vencimento, CURDATE()) <= 90 THEN '61-90 dias'
				ELSE '90+ dias'
			END AS faixa,
			COALESCE(SUM(saldo_em_aberto), 0) AS total
		FROM executive_contas_receber
		WHERE ambiente = ?
		  ${filtros.join(" ")}
		GROUP BY faixa`,
		params
	);

	return rows.map(r => ({ faixa: r.faixa, total: Number(r.total) }));
}

export async function buscarArFluxoSemanal({ empresaId, ambiente, filial = null }) {
	const params = [ambiente];
	const filtros = [];

	if (empresaId) { filtros.push("AND empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("AND filial = ?");     params.push(filial); }

	const [rows] = await db.promise().query(
		`SELECT
			LEAST(CEIL(DATEDIFF(data_vencimento, CURDATE()) / 7.0), 12) AS semana_num,
			COALESCE(SUM(saldo_em_aberto), 0) AS entrada
		FROM executive_contas_receber
		WHERE ambiente = ?
		  AND status_vencimento IN ('a_vencer', 'vence_hoje')
		  AND data_vencimento >= CURDATE()
		  AND data_vencimento < DATE_ADD(CURDATE(), INTERVAL 85 DAY)
		  ${filtros.join(" ")}
		GROUP BY semana_num
		ORDER BY semana_num`,
		params
	);

	return rows.map(r => ({ semana_num: Number(r.semana_num), entrada: Number(r.entrada) }));
}

export async function buscarDetalhamentoContasReceber({
	empresaId,
	ambiente,
	filial = null,
	statusVencimento,
	dataInicio = null,
	dataFim = null,
	limit = 500,
}) {
	const params = [ambiente];
	const filtros = ["ambiente = ?"];

	if (empresaId)       { filtros.push("empresa_id = ?");      params.push(empresaId); }
	if (filial)          { filtros.push("filial = ?");           params.push(filial); }
	if (statusVencimento){ filtros.push("status_vencimento = ?");params.push(statusVencimento); }
	if (dataInicio)      { filtros.push("data_vencimento >= ?"); params.push(dataInicio); }
	if (dataFim)         { filtros.push("data_vencimento <= ?"); params.push(dataFim); }

	params.push(Number(limit));

	const [rows] = await db.promise().query(
		`SELECT
			id_titulo,
			empresa_id,
			doc_entry,
			doc_num,
			numero_nf,
			card_code,
			cliente,
			filial,
			data_emissao,
			data_vencimento,
			valor_documento,
			valor_pago,
			saldo_em_aberto,
			dias_em_aberto,
			status_vencimento
		FROM executive_contas_receber
		WHERE ${filtros.join(" AND ")}
		ORDER BY data_vencimento ASC, id_titulo ASC
		LIMIT ?`,
		params
	);

	return rows.map((row) => ({
		id: row.id_titulo,
		empresaId: row.empresa_id,
		docEntry: row.doc_entry,
		docNum: row.doc_num,
		numeroNF: row.numero_nf,
		cardCode: row.card_code,
		cliente: row.cliente,
		filial: row.filial,
		dataEmissao: row.data_emissao,
		dataVencimento: row.data_vencimento,
		valorDocumento: Number(row.valor_documento || 0),
		valorPago: Number(row.valor_pago || 0),
		saldoEmAberto: Number(row.saldo_em_aberto || 0),
		diasEmAberto: Number(row.dias_em_aberto || 0),
		statusVencimento: row.status_vencimento,
	}));
}
