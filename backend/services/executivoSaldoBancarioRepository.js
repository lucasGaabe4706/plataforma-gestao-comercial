// backend/services/executivoSaldoBancarioRepository.js
import db from "../db.js";

export async function limparSaldoBancarioEmpresa({ empresaId, ambiente }) {
	await db.promise().query(
		`DELETE FROM executive_saldo_bancario WHERE empresa_id = ? AND ambiente = ?`,
		[empresaId, ambiente]
	);
}

export async function inserirSaldoBancario({ contas, ambiente }) {
	if (!contas.length) return 0;

	const values = contas.map((c) => [
		c.empresa_id,
		ambiente,
		c.acct_code,
		c.acct_name,
		c.filial,
		c.saldo,
		c.moeda ?? "BRL",
		c.data_referencia,
	]);

	const [result] = await db.promise().query(
		`INSERT INTO executive_saldo_bancario (
			empresa_id,
			ambiente,
			acct_code,
			acct_name,
			filial,
			saldo,
			moeda,
			data_referencia
		) VALUES ?
		ON DUPLICATE KEY UPDATE
			acct_name       = VALUES(acct_name),
			filial          = VALUES(filial),
			saldo           = VALUES(saldo),
			moeda           = VALUES(moeda),
			data_referencia = VALUES(data_referencia),
			updated_at      = NOW()`,
		[values]
	);

	return result.affectedRows;
}

export async function buscarKpisSaldoBancario({ empresaId, ambiente, filial = null }) {
	const params = [ambiente];
	const filtros = [];

	if (empresaId) { filtros.push("AND empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("AND filial = ?");     params.push(filial); }

	const [rows] = await db.promise().query(
		`SELECT
			COALESCE(moeda, 'BRL')    AS moeda,
			COALESCE(SUM(saldo), 0)   AS totalSaldo,
			MAX(data_referencia)      AS dataReferencia,
			COUNT(*)                  AS totalContas
		FROM executive_saldo_bancario
		WHERE ambiente = ?
		  ${filtros.join(" ")}
		GROUP BY moeda`,
		params
	);

	return rows; // array: [{moeda, totalSaldo, dataReferencia, totalContas}]
}

export async function buscarDetalhamentoSaldoBancario({
	empresaId,
	ambiente,
	filial = null,
}) {
	const params = [ambiente];
	const filtros = ["ambiente = ?"];

	if (empresaId) { filtros.push("empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("filial = ?");     params.push(filial); }

	const [rows] = await db.promise().query(
		`SELECT
			id_conta,
			empresa_id,
			acct_code,
			acct_name,
			filial,
			saldo,
			COALESCE(moeda, 'BRL') AS moeda,
			data_referencia
		FROM executive_saldo_bancario
		WHERE ${filtros.join(" AND ")}
		ORDER BY filial ASC, acct_code ASC`,
		params
	);

	return rows.map((row) => ({
		id:             row.id_conta,
		empresaId:      row.empresa_id,
		acctCode:       row.acct_code,
		acctName:       row.acct_name,
		filial:         row.filial,
		saldo:          Number(row.saldo || 0),
		moeda:          row.moeda,
		dataReferencia: row.data_referencia,
	}));
}
