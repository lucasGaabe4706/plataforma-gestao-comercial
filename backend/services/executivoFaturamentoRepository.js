// backend/services/executivoFaturamentoRepository.js
/**
 * Repository do Faturamento Executivo
 * ------------------------------------------------------------
 * Responsável por persistir:
 * - execuções de sync
 * - linhas de faturamento extraídas do SAP
 */

import db from "../db.js";

export async function criarSyncRun({
	empresaId,
	ambiente,
	rotina,
	dataInicio,
	dataFim,
}) {
	const [result] = await db.promise().query(
		`
		INSERT INTO executive_sync_runs (
			empresa_id,
			ambiente,
			rotina,
			data_inicio,
			data_fim,
			status
		)
		VALUES (?, ?, ?, ?, ?, 'iniciado')
		`,
		[empresaId, ambiente, rotina, dataInicio, dataFim]
	);

	return result.insertId;
}

export async function finalizarSyncRunSucesso({
	idRun,
	totalPaginas,
	totalDocumentos,
	totalLinhas,
}) {
	await db.promise().query(
		`
		UPDATE executive_sync_runs
		SET
			status = 'sucesso',
			total_paginas = ?,
			total_documentos = ?,
			total_linhas = ?,
			finalizado_em = NOW()
		WHERE id_run = ?
		`,
		[totalPaginas, totalDocumentos, totalLinhas, idRun]
	);
}

export async function finalizarSyncRunErro({ idRun, mensagemErro }) {
	await db.promise().query(
		`
		UPDATE executive_sync_runs
		SET
			status = 'erro',
			mensagem_erro = ?,
			finalizado_em = NOW()
		WHERE id_run = ?
		`,
		[mensagemErro, idRun]
	);
}

export async function limparFaturamentoPeriodo({
	empresaId,
	ambiente,
	dataInicio,
	dataFim,
}) {
	await db.promise().query(
		`
		DELETE FROM executive_faturamento_linhas
		WHERE empresa_id = ?
		  AND ambiente = ?
		  AND data_emissao BETWEEN ? AND ?
		`,
		[empresaId, ambiente, dataInicio, dataFim]
	);
}

export async function inserirLinhasFaturamento({ idRun, ambiente, linhas }) {
	if (!linhas.length) return 0;

	const values = linhas.map((linha) => [
		idRun,
		linha.empresa_id,
		ambiente,

		linha.tipo_doc,
		linha.doc_num,
		linha.data_emissao,
		linha.tipo_doc_base,
		linha.doc_base,

		linha.filial,
		linha.numero_nf,

		linha.card_code,
		linha.cpf_cnpj,
		linha.cliente,

		linha.projeto,
		linha.part_number,
		linha.grupo_itens,
		linha.descricao,
		linha.cfop,
		linha.deposito,

		linha.quantidade,
		linha.valor_unitario,
		linha.receita_bruta,

		linha.custo_unitario,
		linha.custo_total,

		linha.despesas_adicionais,
		linha.vendedor,
		linha.departamento,
		linha.imposto_total,

		linha.data_vencimento,
		linha.valor_nfe,
		linha.valor_pago,
		linha.saldo_devido,
		linha.status_pagamento,

		linha.margem_contribuicao,
		linha.margem_contribuicao_percentual,

		linha.municipio_cliente,
		linha.estado_cliente,
	]);

	const [result] = await db.promise().query(
		`
		INSERT INTO executive_faturamento_linhas (
			id_run,
			empresa_id,
			ambiente,

			tipo_doc,
			doc_num,
			data_emissao,
			tipo_doc_base,
			doc_base,

			filial,
			numero_nf,

			card_code,
			cpf_cnpj,
			cliente,

			projeto,
			part_number,
			grupo_itens,
			descricao,
			cfop,
			deposito,

			quantidade,
			valor_unitario,
			receita_bruta,

			custo_unitario,
			custo_total,

			despesas_adicionais,
			vendedor,
			departamento,
			imposto_total,

			data_vencimento,
			valor_nfe,
			valor_pago,
			saldo_devido,
			status_pagamento,

			margem_contribuicao,
			margem_contribuicao_percentual,

			municipio_cliente,
			estado_cliente
		)
		VALUES ?
		`,
		[values]
	);

	return result.affectedRows;
}

export async function buscarKpisFaturamento({
	empresaId = "LATAM",
	ambiente = "PRD",
	dataInicio,
	dataFim,
	filial = null,
}) {
	const params = [ambiente, dataInicio, dataFim];
	const filtros = [];

	if (empresaId) { filtros.push("AND empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("AND filial = ?");     params.push(filial); }

	const filtroEmpresa = filtros.join(" ");

	const [rows] = await db.promise().query(
		`
		SELECT
			COALESCE(SUM(receita_bruta), 0) AS receita,
			COALESCE(SUM(custo_total), 0) AS cmv,
			COALESCE(SUM(margem_contribuicao), 0) AS margemContribuicao,
			CASE
				WHEN COALESCE(SUM(receita_bruta), 0) = 0 THEN 0
				ELSE (SUM(margem_contribuicao) / SUM(receita_bruta)) * 100
			END AS margemContribuicaoPercentual
		FROM executive_faturamento_linhas
		WHERE ambiente = ?
		  AND data_emissao BETWEEN ? AND ?
		  AND UPPER(cliente) != 'TEISON BRASIL LTDA'
		  AND part_number REGEXP '^[0-9]'
		  ${filtroEmpresa}
		`,
		params
	);

	return rows[0];
}

export async function buscarUltimaAtualizacaoExecutivo({
	ambiente = "PRD",
	empresaId = "LATAM",
}) {
	const params = [ambiente];

	let filtroEmpresa = "";

	if (empresaId && empresaId !== "CONSOLIDADO") {
		filtroEmpresa = "AND empresa_id = ?";
		params.push(empresaId);
	}

	const [rows] = await db.promise().query(
		`
		SELECT finalizado_em
		FROM executive_sync_runs
		WHERE rotina = 'faturamento'
		  AND status = 'sucesso'
		  AND ambiente = ?
		  ${filtroEmpresa}
		ORDER BY finalizado_em DESC
		LIMIT 1
		`,
		params
	);

	return rows[0]?.finalizado_em ?? null;
}

export async function buscarReceitaMensal({ ambiente = "PRD", dataInicio, dataFim }) {
	const [rows] = await db.promise().query(
		`SELECT
			DATE_FORMAT(data_emissao, '%Y-%m') AS mes_ano,
			MONTH(data_emissao) AS mes_num,
			YEAR(data_emissao)  AS ano,
			COALESCE(SUM(CASE WHEN empresa_id = 'LATAM' THEN receita_bruta ELSE 0 END), 0) AS latam_receita,
			COALESCE(SUM(CASE WHEN empresa_id = 'APAC'  THEN receita_bruta ELSE 0 END), 0) AS apac_receita,
			COALESCE(SUM(CASE WHEN empresa_id = 'LATAM' THEN custo_total ELSE 0 END), 0)   AS latam_cmv,
			COALESCE(SUM(CASE WHEN empresa_id = 'APAC'  THEN custo_total ELSE 0 END), 0)   AS apac_cmv,
			COALESCE(SUM(CASE WHEN empresa_id = 'LATAM' THEN margem_contribuicao ELSE 0 END), 0) AS latam_margem,
			COALESCE(SUM(CASE WHEN empresa_id = 'APAC'  THEN margem_contribuicao ELSE 0 END), 0) AS apac_margem
		FROM executive_faturamento_linhas
		WHERE ambiente = ?
		  AND data_emissao BETWEEN ? AND ?
		  AND UPPER(cliente) != 'TEISON BRASIL LTDA'
		  AND part_number REGEXP '^[0-9]'
		GROUP BY mes_ano, mes_num, ano
		ORDER BY mes_ano ASC`,
		[ambiente, dataInicio, dataFim]
	);

	const MESES_PT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

	return rows.map(row => {
		const latamReceita = Number(row.latam_receita);
		const apacReceita  = Number(row.apac_receita);
		const latamMargem  = Number(row.latam_margem);
		const apacMargem   = Number(row.apac_margem);
		const mes = `${MESES_PT[Number(row.mes_num) - 1]}/${String(row.ano).slice(-2)}`;
		return {
			mesAno:        row.mes_ano,
			mes,
			LATAM:         latamReceita,
			APAC:          apacReceita,
			cmvLatam:      Number(row.latam_cmv),
			cmvApac:       Number(row.apac_cmv),
			margemLatam:   latamMargem,
			margemApac:    apacMargem,
			margemPctLatam: latamReceita > 0 ? (latamMargem / latamReceita) * 100 : 0,
			margemPctApac:  apacReceita  > 0 ? (apacMargem  / apacReceita)  * 100 : 0,
		};
	});
}

export async function buscarDetalhamentoReceita({
	empresaId = "LATAM",
	ambiente = "PRD",
	dataInicio,
	dataFim,
	filial = null,
	limit = 500,
}) {
	const params = [ambiente, dataInicio, dataFim];
	const filtros = [];

	if (empresaId) { filtros.push("AND empresa_id = ?"); params.push(empresaId); }
	if (filial)    { filtros.push("AND filial = ?");     params.push(filial); }

	const filtroEmpresa = filtros.join(" ");

	params.push(Number(limit));

	const [rows] = await db.promise().query(
		`
		SELECT
			id_linha,
			empresa_id,
			tipo_doc,
			doc_num,
			numero_nf,
			data_emissao,
			cliente,
			card_code,
			part_number,
			descricao,
			quantidade,
			receita_bruta,
			custo_total,
			margem_contribuicao,
			status_pagamento,
			filial
		FROM executive_faturamento_linhas
		WHERE ambiente = ?
		  AND data_emissao BETWEEN ? AND ?
		  AND UPPER(cliente) != 'TEISON BRASIL LTDA'
		  AND part_number REGEXP '^[0-9]'
		  ${filtroEmpresa}
		ORDER BY data_emissao DESC, id_linha DESC
		LIMIT ?
		`,
		params
	);

	return rows.map((row) => ({
		id: row.id_linha,
		empresaId: row.empresa_id,
		tipoDocumento: row.tipo_doc,
		docNum: row.doc_num,
		numeroNF: row.numero_nf,
		dataEmissao: row.data_emissao,
		cliente: row.cliente,
		cardCode: row.card_code,
		partNumber: row.part_number,
		descricao: row.descricao,
		quantidade: Number(row.quantidade || 0),
		receitaBruta: Number(row.receita_bruta || 0),
		custoTotal: Number(row.custo_total || 0),
		margemContribuicao: Number(row.margem_contribuicao || 0),
		statusPagamento: row.status_pagamento,
		filial: row.filial,
	}));
}