// backend/routes/dashboards/operacao.js
/**
 * operacao.js
 * ------------------------------------------------------------------
 * Objetivo:
 * - Centralizar os blocos operacionais do dashboard
 * - Entregar:
 *   1) saúde operacional
 *   2) ranking de vendedores
 *   3) produtos em destaque
 *   4) necessidade de compra
 *
 * Observações:
 * - Este arquivo foi montado para trabalhar em cima do schema atual do Hub.
 * - Como o front já espera os blocos `operacao`, `rankingVendedores`,
 *   `topProdutos` e `compras`, aqui nós devolvemos tudo pronto.
 * - A base principal utilizada foi:
 *   estoque_produtos, importacoes, itens_importacao,
 *   faturamento_envios, faturamento_envio_itens, produtos, users,
 *   preco_produtos.
 *
 * Ajuste necessário:
 * - Se o caminho do pool do banco for diferente no teu projeto,
 *   altere apenas a linha do import abaixo.
 */

import pool from "../../db.js";

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

function toNumber(value) {
	return Number(value || 0);
}

function formatDateToSql(date) {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

function startOfDay(date) {
	const d = new Date(date);
	d.setHours(0, 0, 0, 0);
	return d;
}

function endOfDay(date) {
	const d = new Date(date);
	d.setHours(23, 59, 59, 999);
	return d;
}

function addDays(date, days) {
	const d = new Date(date);
	d.setDate(d.getDate() + days);
	return d;
}

function getPeriodRange(period = "mes_atual") {
	const now = new Date();

	if (period === "ultimos_7_dias") {
		return {
			start: formatDateToSql(startOfDay(addDays(now, -6))),
			end: formatDateToSql(endOfDay(now)),
		};
	}

	if (period === "ultimos_30_dias") {
		return {
			start: formatDateToSql(startOfDay(addDays(now, -29))),
			end: formatDateToSql(endOfDay(now)),
		};
	}

	// padrão: mês atual
	const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
	return {
		start: formatDateToSql(startOfDay(firstDay)),
		end: formatDateToSql(endOfDay(now)),
	};
}

function getCriticidadeLabel({ comprar, saldoFinal, pvAberto }) {
	if (comprar > 0 && saldoFinal < 0) return "critico";
	if (comprar > 0) return "atencao";
	if (pvAberto > 0) return "monitorar";
	return "ok";
}

async function query(sql, params = []) {
	const [rows] = await pool.query(sql, params);
	return rows;
}

/* ------------------------------------------------------------------ */
/* 1) Saúde operacional                                               */
/* ------------------------------------------------------------------ */

export async function getSaudeOperacional() {
	const estoqueRows = await query(`
		SELECT
			COALESCE(SUM(ep.disponivel), 0) AS total_disponivel,
			COALESCE(SUM(ep.reservado), 0) AS total_reservado,
			COALESCE(SUM(ep.em_transito), 0) AS total_transito,
			COALESCE(SUM(ep.em_negociacao), 0) AS total_negociacao
		FROM estoque_produtos ep
	`);

	const comprasRows = await query(`
		SELECT
			COUNT(*) AS itens_criticos
		FROM (
			SELECT
				base.id_produto,
				(base.pv_aberto - (base.estoque_fisico + base.transito)) AS saldo_final,
				GREATEST(base.pv_aberto - (base.estoque_fisico + base.transito), 0) AS comprar
			FROM (
				SELECT
					p.id_produto,
					COALESCE(SUM(CASE
						WHEN fe.status <> 'cancelado' THEN fei.quantidade
						ELSE 0
					END), 0) AS pv_aberto,
					COALESCE(MAX(ep.disponivel + ep.reservado), 0) AS estoque_fisico,
					COALESCE(MAX(
						ep.em_transito +
						IFNULL((
							SELECT SUM(ii.quantidade)
							FROM itens_importacao ii
							INNER JOIN importacoes i ON i.id_importacao = ii.id_importacao
							WHERE ii.id_produto = p.id_produto
							  AND ii.deleted = 0
							  AND i.status = 'em_andamento'
						), 0)
					), 0) AS transito
				FROM produtos p
				LEFT JOIN faturamento_envio_itens fei
					ON fei.id_produto = p.id_produto
				LEFT JOIN faturamento_envios fe
					ON fe.id_envio = fei.id_envio
				LEFT JOIN estoque_produtos ep
					ON ep.id_produto = p.id_produto
				GROUP BY p.id_produto
			) base
		) x
		WHERE x.comprar > 0 OR x.saldo_final < 0
	`);

	const resumo = estoqueRows[0] || {
		total_disponivel: 0,
		total_reservado: 0,
		total_transito: 0,
		total_negociacao: 0,
	};

	const estoqueFisicoTotal =
		toNumber(resumo.total_disponivel) + toNumber(resumo.total_reservado);

	const itensEmTransito =
		toNumber(resumo.total_transito);

	const saldoProjetado =
		toNumber(resumo.total_disponivel) +
		toNumber(resumo.total_transito) -
		toNumber(resumo.total_reservado) -
		toNumber(resumo.total_negociacao);

	return {
		estoqueFisicoTotal,
		itensEmTransito,
		saldoProjetado,
		itensCriticos: toNumber(comprasRows[0]?.itens_criticos),
	};
}

/* ------------------------------------------------------------------ */
/* 2) Ranking de vendedores                                           */
/* ------------------------------------------------------------------ */

export async function getRankingVendedores(period = "mes_atual") {
	const { start, end } = getPeriodRange(period);

	const rows = await query(
		`
		SELECT
			u.id_user AS id,
			u.nome,
			u.foto,
			COUNT(fe.id_envio) AS propostas,
			COALESCE(SUM(CASE WHEN fe.status = 'faturado' THEN 1 ELSE 0 END), 0) AS aprovadas,
			COALESCE(SUM(CASE
				WHEN fe.status <> 'cancelado' THEN fe.snap_valor_total
				ELSE 0
			END), 0) AS receita
		FROM users u
		LEFT JOIN faturamento_envios fe
			ON fe.id_vendedor = u.id_user
		   AND DATE(fe.criado_em) BETWEEN ? AND ?
		WHERE u.ativo = 1
		  AND u.cargo IN ('vendedor', 'gestor', 'admin')
		GROUP BY u.id_user, u.nome, u.foto
		ORDER BY receita DESC, aprovadas DESC, propostas DESC, u.nome ASC
		LIMIT 5
		`,
		[start, end],
	);

	return rows.map((row) => {
		const propostas = toNumber(row.propostas);
		const aprovadas = toNumber(row.aprovadas);
		const taxaConversao =
			propostas > 0 ? Number(((aprovadas / propostas) * 100).toFixed(1)) : 0;

		return {
			id: toNumber(row.id),
			nome: row.nome || "Sem nome",
			foto: row.foto || null,
			propostas,
			aprovadas,
			receita: toNumber(row.receita),
			taxaConversao,
		};
	});
}

/* ------------------------------------------------------------------ */
/* 3) Produtos em destaque                                            */
/* ------------------------------------------------------------------ */

export async function getTopProdutos(period = "mes_atual") {
	const { start, end } = getPeriodRange(period);

	const rows = await query(
		`
		SELECT
			p.id_produto AS id,
			COALESCE(p.nome_produto, fei.nome_produto, fei.descricao, 'Produto sem nome') AS nome,
			COALESCE(p.part_number, fei.part_number, '') AS partNumber,
			COALESCE(SUM(fei.quantidade), 0) AS quantidadeVendida,
			COALESCE(SUM(fei.total_item), 0) AS valorVendido,
			COALESCE(SUM(
				fei.total_item - (COALESCE(pp.preco_base, fei.preco_base, 0) * COALESCE(fei.quantidade, 0))
			), 0) AS lucroBruto
		FROM faturamento_envio_itens fei
		INNER JOIN faturamento_envios fe
			ON fe.id_envio = fei.id_envio
		LEFT JOIN produtos p
			ON p.id_produto = fei.id_produto
		LEFT JOIN preco_produtos pp
			ON pp.id_produto = fei.id_produto
		   AND pp.ativo = 1
		WHERE fe.status <> 'cancelado'
		  AND DATE(fe.criado_em) BETWEEN ? AND ?
		GROUP BY
			p.id_produto,
			p.nome_produto,
			fei.nome_produto,
			fei.descricao,
			p.part_number,
			fei.part_number
		ORDER BY valorVendido DESC, quantidadeVendida DESC
		LIMIT 5
		`,
		[start, end],
	);

	return rows.map((row) => ({
		id: toNumber(row.id) || Math.floor(Math.random() * 1000000),
		nome: row.nome || "Produto sem nome",
		partNumber: row.partNumber || "-",
		quantidadeVendida: toNumber(row.quantidadeVendida),
		valorVendido: toNumber(row.valorVendido),
		lucroBruto: toNumber(row.lucroBruto),
	}));
}

/* ------------------------------------------------------------------ */
/* 4) Necessidade de compra                                           */
/* ------------------------------------------------------------------ */

export async function getNecessidadeCompra() {
	const rows = await query(`
		SELECT
			p.id_produto AS id,
			COALESCE(p.part_number, fei.part_number, '') AS partNumber,
			COALESCE(p.nome_produto, fei.nome_produto, fei.descricao, 'Produto sem nome') AS descricao,

			COALESCE(SUM(CASE
				WHEN fe.status <> 'cancelado' THEN fei.quantidade
				ELSE 0
			END), 0) AS pvAberto,

			COALESCE(MAX(ep.disponivel + ep.reservado), 0) AS estoqueFisico,

			COALESCE(MAX(
				ep.em_transito +
				IFNULL((
					SELECT SUM(ii.quantidade)
					FROM itens_importacao ii
					INNER JOIN importacoes i
						ON i.id_importacao = ii.id_importacao
					WHERE ii.id_produto = p.id_produto
					  AND ii.deleted = 0
					  AND i.status = 'em_andamento'
				), 0)
			), 0) AS transito

		FROM produtos p
		LEFT JOIN faturamento_envio_itens fei
			ON fei.id_produto = p.id_produto
		LEFT JOIN faturamento_envios fe
			ON fe.id_envio = fei.id_envio
		LEFT JOIN estoque_produtos ep
			ON ep.id_produto = p.id_produto
		GROUP BY
			p.id_produto,
			p.part_number,
			p.nome_produto,
			fei.part_number,
			fei.nome_produto,
			fei.descricao
		HAVING pvAberto > 0
		ORDER BY
			(pvAberto - (estoqueFisico + transito)) DESC,
			pvAberto DESC
		LIMIT 10
	`);

	return rows.map((row) => {
		const pvAberto = toNumber(row.pvAberto);
		const estoqueFisico = toNumber(row.estoqueFisico);
		const transito = toNumber(row.transito);

		const saldoFinal = estoqueFisico + transito - pvAberto;
		const comprar = Math.max(pvAberto - (estoqueFisico + transito), 0);

		return {
			id: toNumber(row.id),
			partNumber: row.partNumber || "-",
			descricao: row.descricao || "Produto sem descrição",
			pvAberto,
			estoqueFisico,
			transito,
			saldoFinal,
			comprar,
			criticidade: getCriticidadeLabel({ comprar, saldoFinal, pvAberto }),
		};
	});
}

/* ------------------------------------------------------------------ */
/* Aggregator                                                         */
/* ------------------------------------------------------------------ */

export async function getDashboardOperacao(period = "mes_atual") {
	const [operacao, rankingVendedores, topProdutos, compras] = await Promise.all([
		getSaudeOperacional(),
		getRankingVendedores(period),
		getTopProdutos(period),
		getNecessidadeCompra(),
	]);

	return {
		operacao,
		rankingVendedores,
		topProdutos,
		compras,
	};
}

export default {
	getSaudeOperacional,
	getRankingVendedores,
	getTopProdutos,
	getNecessidadeCompra,
	getDashboardOperacao,
};