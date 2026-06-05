// backend/services/executivoEstoqueRepository.js
import db from "../db.js";

export async function limparEstoqueEmpresa({ empresaId, ambiente }) {
	await db.promise().query(
		`DELETE FROM executive_estoque WHERE empresa_id = ? AND ambiente = ?`,
		[empresaId, ambiente]
	);
}

export async function inserirEstoque({ linhas, ambiente }) {
	if (!linhas.length) return 0;

	const values = linhas.map((l) => [
		l.empresa_id,
		ambiente,
		l.item_code,
		l.item_name,
		l.deposito,
		l.filial,
		l.quantidade,
		l.preco_medio,
		l.valor_total,
		l.data_referencia,
	]);

	const [result] = await db.promise().query(
		`INSERT INTO executive_estoque (
			empresa_id,
			ambiente,
			item_code,
			item_name,
			deposito,
			filial,
			quantidade,
			preco_medio,
			valor_total,
			data_referencia
		) VALUES ?
		ON DUPLICATE KEY UPDATE
			item_name       = VALUES(item_name),
			filial          = VALUES(filial),
			quantidade      = VALUES(quantidade),
			preco_medio     = VALUES(preco_medio),
			valor_total     = VALUES(valor_total),
			data_referencia = VALUES(data_referencia),
			updated_at      = NOW()`,
		[values]
	);

	return result.affectedRows;
}

export async function buscarKpisEstoque({ empresaId, ambiente, filial = null }) {
	const params = [ambiente];
	const filtros = [];

	if (empresaId) { filtros.push("AND empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("AND filial = ?");     params.push(filial); }

	const [rows] = await db.promise().query(
		`SELECT
			COALESCE(SUM(valor_total), 0) AS totalEstoque,
			COALESCE(SUM(quantidade),  0) AS totalQuantidade,
			MAX(data_referencia)          AS dataReferencia,
			COUNT(DISTINCT item_code)     AS totalItens
		FROM executive_estoque
		WHERE ambiente = ?
		  ${filtros.join(" ")}`,
		params
	);

	return rows[0];
}

export async function buscarTopSkus({
	empresaId,
	ambiente,
	filial = null,
	limit = 20,
}) {
	const params = [ambiente];
	const filtros = ["ambiente = ?"];

	if (empresaId) { filtros.push("empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("filial = ?");     params.push(filial); }
	params.push(Number(limit));

	const [rows] = await db.promise().query(
		`SELECT
			empresa_id,
			item_code,
			MIN(item_name) AS item_name,
			SUM(quantidade) AS quantidade,
			SUM(valor_total) AS valor_total
		FROM executive_estoque
		WHERE ${filtros.join(" AND ")}
		GROUP BY empresa_id, item_code
		ORDER BY valor_total DESC
		LIMIT ?`,
		params
	);

	return rows.map(row => ({
		empresaId:  row.empresa_id,
		sku:        row.item_code,
		descricao:  row.item_name || row.item_code,
		quantidade: Number(row.quantidade || 0),
		valor:      Number(row.valor_total || 0),
		empresa:    row.empresa_id === 'LATAM' ? 'AR70 LATAM' : 'AR70 APAC',
	}));
}

export async function buscarDetalhamentoEstoque({
	empresaId,
	ambiente,
	filial = null,
	limit = 500,
}) {
	const params = [ambiente];
	const filtros = ["ambiente = ?"];

	if (empresaId) { filtros.push("empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("filial = ?");      params.push(filial); }

	params.push(limit);

	const [rows] = await db.promise().query(
		`SELECT
			id,
			empresa_id,
			item_code,
			item_name,
			deposito,
			filial,
			quantidade,
			preco_medio,
			valor_total,
			data_referencia
		FROM executive_estoque
		WHERE ${filtros.join(" AND ")}
		ORDER BY valor_total DESC
		LIMIT ?`,
		params
	);

	return rows.map((row) => ({
		id:             row.id,
		empresaId:      row.empresa_id,
		itemCode:       row.item_code,
		itemName:       row.item_name,
		deposito:       row.deposito,
		filial:         row.filial,
		quantidade:     Number(row.quantidade || 0),
		precoMedio:     Number(row.preco_medio || 0),
		valorTotal:     Number(row.valor_total || 0),
		dataReferencia: row.data_referencia,
	}));
}
