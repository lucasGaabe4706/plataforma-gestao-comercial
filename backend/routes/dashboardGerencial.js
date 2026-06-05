// backend/routes/dashboardGerencial.js
import express from "express";
import db from "../db.js";
import { verifyToken } from "./auth.js";
import { checkModulePermission } from "../middleware/checkModulePermission.js";

const router = express.Router();

const STATUS_APROVADAS = [
	"aprovada_cliente",
	"para_faturar",
	"faturamento_enviado",
];

const STATUS_RECUSADAS = ["rejeitada_cliente", "rejeitada_gestor"];

const STATUS_PENDENTES = ["ativa", "em_aprovacao", "em_negociacao"];

function queryAsync(sql, params = []) {
	return new Promise((resolve, reject) => {
		db.query(sql, params, (error, results) => {
			if (error) return reject(error);
			resolve(results);
		});
	});
}

function validarPeriodo(query, colunaData = "criada_em") {
	const { periodo, dataInicio, dataFim } = query;

	if (periodo === "7d") {
		return {
			sql: `${colunaData} >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
			params: [],
			label: "Últimos 7 dias",
		};
	}

	if (periodo === "30d" || !periodo) {
		return {
			sql: `${colunaData} >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,
			params: [],
			label: "Últimos 30 dias",
		};
	}

	if (periodo === "custom") {
		if (!dataInicio || !dataFim) {
			const erro = new Error(
				"Para período personalizado, informe dataInicio e dataFim."
			);

			erro.statusCode = 400;

			throw erro;
		}

		return {
			sql: `DATE(${colunaData}) BETWEEN ? AND ?`,
			params: [dataInicio, dataFim],
			label: "Período personalizado",
		};
	}

	const erro = new Error("Período inválido. Use 7d, 30d ou custom.");

	erro.statusCode = 400;

	throw erro;
}

router.get(
	"/propostas",
	verifyToken,
	checkModulePermission("gestao_comercial"),
	async (req, res) => {
		try {
			const filtroPeriodo = validarPeriodo(req.query, "criada_em");

			const resumoRows = await queryAsync(
				`
				SELECT
					COUNT(*) AS total_propostas,
					SUM(CASE WHEN status IN (?) THEN 1 ELSE 0 END) AS aprovadas,
					SUM(CASE WHEN status IN (?) THEN 1 ELSE 0 END) AS recusadas,
					SUM(CASE WHEN status IN (?) THEN 1 ELSE 0 END) AS pendentes,
					SUM(CASE WHEN status = 'expirada' THEN 1 ELSE 0 END) AS expiradas,
					COALESCE(SUM(valor_total), 0) AS valor_total_propostas,
					COALESCE(
						SUM(CASE WHEN status IN (?) THEN valor_total ELSE 0 END),
						0
					) AS valor_total_aprovadas
				FROM propostas
				WHERE ${filtroPeriodo.sql}
				`,
				[
					STATUS_APROVADAS,
					STATUS_RECUSADAS,
					STATUS_PENDENTES,
					STATUS_APROVADAS,
					...filtroPeriodo.params,
				]
			);

			const resumo = resumoRows[0] || {};

			const total = Number(resumo.total_propostas || 0);
			const aprovadas = Number(resumo.aprovadas || 0);
			const recusadas = Number(resumo.recusadas || 0);
			const pendentes = Number(resumo.pendentes || 0);
			const expiradas = Number(resumo.expiradas || 0);

			const taxaConversao =
				total > 0 ? Number(((aprovadas / total) * 100).toFixed(2)) : 0;

			const porStatusRows = await queryAsync(
				`
				SELECT
					status,
					COUNT(*) AS quantidade,
					COALESCE(SUM(valor_total), 0) AS valor_total
				FROM propostas
				WHERE ${filtroPeriodo.sql}
				GROUP BY status
				ORDER BY quantidade DESC
				`,
				filtroPeriodo.params
			);

			const porDiaRows = await queryAsync(
				`
				SELECT
					DATE(criada_em) AS data,
					COUNT(*) AS total,
					SUM(CASE WHEN status IN (?) THEN 1 ELSE 0 END) AS aprovadas,
					SUM(CASE WHEN status IN (?) THEN 1 ELSE 0 END) AS recusadas,
					SUM(CASE WHEN status IN (?) THEN 1 ELSE 0 END) AS pendentes
				FROM propostas
				WHERE ${filtroPeriodo.sql}
				GROUP BY DATE(criada_em)
				ORDER BY data ASC
				`,
				[
					STATUS_APROVADAS,
					STATUS_RECUSADAS,
					STATUS_PENDENTES,
					...filtroPeriodo.params,
				]
			);

			return res.json({
				periodo: {
					tipo: req.query.periodo || "30d",
					label: filtroPeriodo.label,
					dataInicio: req.query.dataInicio || null,
					dataFim: req.query.dataFim || null,
				},
				resumo: {
					totalPropostas: total,
					aprovadas,
					recusadas,
					pendentes,
					expiradas,
					taxaConversao,
					valorTotalPropostas: Number(
						resumo.valor_total_propostas || 0
					),
					valorTotalAprovadas: Number(
						resumo.valor_total_aprovadas || 0
					),
				},
				porStatus: porStatusRows.map((row) => ({
					status: row.status,
					quantidade: Number(row.quantidade || 0),
					valorTotal: Number(row.valor_total || 0),
				})),
				porDia: porDiaRows.map((row) => ({
					data: row.data,
					total: Number(row.total || 0),
					aprovadas: Number(row.aprovadas || 0),
					recusadas: Number(row.recusadas || 0),
					pendentes: Number(row.pendentes || 0),
				})),
			});
		} catch (error) {
			console.error(
				"[DashboardGerencial] Erro ao buscar dashboard:",
				error
			);

			return res.status(error.statusCode || 500).json({
				error: error.message || "Erro ao buscar dashboard gerencial.",
			});
		}
	}
);

router.get(
	"/propostas/lista",
	verifyToken,
	checkModulePermission("gestao_comercial"),
	async (req, res) => {
		try {
			const filtroPeriodo = validarPeriodo(req.query, "p.criada_em");

			const rows = await queryAsync(
				`
				SELECT
					p.id_proposta,
					p.numero_proposta,
					p.nome_cliente,
					p.cpf_cnpj,
					p.valor_total,
					p.status,
					p.pdf_path,
					p.criada_em,

					u.id_user AS id_vendedor,
					u.nome AS nome_vendedor,
					u.foto AS foto_vendedor,

					COUNT(ip.id_item) AS total_itens

				FROM propostas p

				LEFT JOIN users u
					ON u.id_user = p.id_vendedor

				LEFT JOIN itens_proposta ip
					ON ip.id_proposta = p.id_proposta

				WHERE ${filtroPeriodo.sql}

				GROUP BY p.id_proposta

				ORDER BY p.criada_em DESC

				LIMIT 300
				`,
				filtroPeriodo.params
			);

			return res.json({
				data: rows.map((row) => ({
					id: row.id_proposta,
					numero: row.numero_proposta,
					cliente: row.nome_cliente,
					cpfCnpj: row.cpf_cnpj,

					vendedor: {
						id: row.id_vendedor,
						nome: row.nome_vendedor,
						foto: row.foto_vendedor,
					},

					valorTotal: Number(row.valor_total || 0),
					status: row.status,
					pdfPath: row.pdf_path,
					criadoEm: row.criada_em,
					totalItens: Number(row.total_itens || 0),
				})),
			});
		} catch (error) {
			console.error(
				"[DashboardGerencial] Erro ao listar propostas:",
				error
			);

			return res.status(error.statusCode || 500).json({
				error: error.message || "Erro ao listar propostas.",
			});
		}
	}
);

router.get(
	"/orcamentos/lista",
	verifyToken,
	checkModulePermission("gestao_comercial"),
	async (req, res) => {
		try {
			const filtroPeriodo = validarPeriodo(req.query, "o.criado_em");

			const rows = await queryAsync(
				`
				SELECT
					o.id_orcamento,
					o.numero_orcamento,
					o.id_vendedor,
					o.nome_vendedor,
					o.valor_total,
					o.pdf_path,
					o.status,
					o.criado_em,

					u.foto AS foto_vendedor,

					COUNT(io.id_item_orcamento) AS total_itens

				FROM orcamentos o

				LEFT JOIN users u
					ON u.id_user = o.id_vendedor

				LEFT JOIN itens_orcamento io
					ON io.id_orcamento = o.id_orcamento

				WHERE ${filtroPeriodo.sql}

				GROUP BY o.id_orcamento

				ORDER BY o.criado_em DESC

				LIMIT 300
				`,
				filtroPeriodo.params
			);

			return res.json({
				data: rows.map((row) => ({
					id: row.id_orcamento,
					numero: row.numero_orcamento,
					cliente: null,
					cpfCnpj: null,

					vendedor: {
						id: row.id_vendedor,
						nome: row.nome_vendedor,
						foto: row.foto_vendedor,
					},

					valorTotal: Number(row.valor_total || 0),
					status: row.status,
					pdfPath: row.pdf_path,
					criadoEm: row.criada_em,
					totalItens: Number(row.total_itens || 0),
				})),
			});
		} catch (error) {
			console.error(
				"[DashboardGerencial] Erro ao listar orçamentos:",
				error
			);

			return res.status(error.statusCode || 500).json({
				error: error.message || "Erro ao listar orçamentos.",
			});
		}
	}
);

// ── Funil de orçamentos → propostas → fechamentos ───────────────────────────
router.get(
	"/funil-orcamentos",
	verifyToken,
	checkModulePermission("gestao_comercial"),
	async (req, res) => {
		try {
			const filtro = validarPeriodo(req.query, "o.criado_em");

			const [funil] = await queryAsync(
				`SELECT
					COUNT(DISTINCT o.id_orcamento)                                             AS total_orcamentos,
					COUNT(DISTINCT CASE WHEN EXISTS (
						SELECT 1 FROM itens_orcamento io2
						WHERE io2.id_orcamento = o.id_orcamento AND io2.favorito = 1
					) THEN o.id_orcamento END)                                                 AS com_favoritos,
					COUNT(DISTINCT CASE WHEN o.status = 'convertido' THEN o.id_orcamento END)  AS convertidos,
					COUNT(DISTINCT CASE WHEN o.status = 'rejeitado'  THEN o.id_orcamento END)  AS rejeitados,
					COUNT(DISTINCT CASE WHEN p.status IN (${STATUS_APROVADAS.map(() => "?").join(",")}) THEN p.id_proposta END) AS propostas_fechadas,
					COALESCE(SUM(CASE WHEN p.status IN (${STATUS_APROVADAS.map(() => "?").join(",")}) THEN p.valor_total ELSE 0 END), 0) AS valor_fechado
				FROM orcamentos o
				LEFT JOIN propostas p ON p.id_orcamento_origem = o.id_orcamento
				WHERE ${filtro.sql}`,
				[...STATUS_APROVADAS, ...STATUS_APROVADAS, ...filtro.params]
			);

			return res.json({ ok: true, periodo: filtro.label, funil });
		} catch (error) {
			console.error("[DashboardGerencial] Erro ao buscar funil:", error);
			return res.status(error.statusCode || 500).json({
				error: error.message || "Erro ao buscar funil de orçamentos.",
			});
		}
	}
);

// ── Oportunidades: itens favoritos dos orçamentos ────────────────────────────
router.get(
	"/oportunidades",
	verifyToken,
	checkModulePermission("gestao_comercial"),
	async (req, res) => {
		try {
			const filtro = validarPeriodo(req.query, "o.criado_em");
			const { vendedor_id } = req.query;

			const params = [...filtro.params];
			let vendedorFilter = "";
			if (vendedor_id) {
				vendedorFilter = "AND o.id_vendedor = ?";
				params.push(Number(vendedor_id));
			}

			const rows = await queryAsync(
				`SELECT
					io.id_item_orcamento,
					io.id_orcamento,
					o.numero_orcamento,
					io.id_produto,
					io.part_number,
					io.nome_produto,
					io.descricao,
					io.quantidade,
					io.preco_base,
					io.preco_vendedor,
					io.total_item,
					o.nome_cliente,
					o.cpf_cnpj,
					o.email_cliente,
					o.telefone_cliente,
					o.status,
					o.id_vendedor,
					o.nome_vendedor,
					o.criado_em
				FROM itens_orcamento io
				INNER JOIN orcamentos o ON o.id_orcamento = io.id_orcamento
				WHERE io.favorito = 1
				  AND o.status != 'cancelado'
				  AND ${filtro.sql}
				  ${vendedorFilter}
				ORDER BY o.criado_em DESC
				LIMIT 500`,
				params
			);

			// vendedores únicos para filtro no front
			const vendedores = [...new Map(rows.map((r) => [r.id_vendedor, { id: r.id_vendedor, nome: r.nome_vendedor }])).values()];

			return res.json({
				ok: true,
				total: rows.length,
				periodo: filtro.label,
				oportunidades: rows,
				vendedores,
			});
		} catch (error) {
			console.error("[DashboardGerencial] Erro ao buscar oportunidades:", error);
			return res.status(error.statusCode || 500).json({
				error: error.message || "Erro ao buscar oportunidades.",
			});
		}
	}
);

// Detalhe completo de um orçamento (para drill-down no gerencial)
router.get(
	"/orcamento/:id",
	verifyToken,
	checkModulePermission("gestao_comercial"),
	async (req, res) => {
		try {
			const idOrcamento = Number(req.params.id);
			if (!idOrcamento) return res.status(400).json({ error: "ID inválido." });

			const [orc] = await queryAsync(
				`SELECT
					o.id_orcamento,
					o.numero_orcamento,
					o.nome_cliente,
					o.cpf_cnpj,
					o.email_cliente,
					o.telefone_cliente,
					o.cep,
					o.logradouro,
					o.numero,
					o.complemento,
					o.bairro,
					o.cidade,
					o.uf,
					o.valor_total,
					o.observacoes,
					o.status,
					o.id_vendedor,
					o.nome_vendedor,
					o.criado_em,
					p.numero_proposta AS proposta_numero,
					p.id_proposta AS proposta_id
				FROM orcamentos o
				LEFT JOIN propostas p ON p.id_orcamento_origem = o.id_orcamento
				WHERE o.id_orcamento = ?
				LIMIT 1`,
				[idOrcamento]
			);

			if (!orc) return res.status(404).json({ error: "Orçamento não encontrado." });

			const itens = await queryAsync(
				`SELECT
					id_item_orcamento,
					id_produto,
					part_number,
					nome_produto,
					descricao,
					quantidade,
					preco_base,
					preco_vendedor,
					total_item,
					favorito
				FROM itens_orcamento
				WHERE id_orcamento = ?
				ORDER BY id_item_orcamento ASC`,
				[idOrcamento]
			);

			return res.json({ ok: true, orcamento: { ...orc, itens } });
		} catch (error) {
			console.error("[DashboardGerencial] Erro ao buscar detalhe do orçamento:", error);
			return res.status(500).json({ error: error.message || "Erro interno." });
		}
	}
);

export default router;