// backend/routes/orcamentos.js
/**
 * orcamentos.js
 * ------------------------------------------------------------------
 * Objetivo:
 * - Centralizar as rotas do módulo de orçamentos frios
 * - Disponibilizar a listagem de produtos com preço base ativo
 * - Persistir orçamentos frios no banco
 * - Gerar PDF comercial do orçamento
 */

import express from "express";
import db from "../db.js";
import { verifyToken } from "./auth.js";
import fs from "fs";
import os from "os";
import path from "path";
import puppeteer from "puppeteer";
import { fileURLToPath } from "url";
import { comprimirPdfEmDisco } from "../utils/comprimirPdf.js";

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const backendRoot = path.resolve(__dirname, "..");
const frontendRoot = path.resolve(backendRoot, "..");

const uploadsDir = path.join(backendRoot, "uploads", "orcamentos");
const logoPath = path.join(frontendRoot, "public", "assets", "lscompany-logo.png");

function queryAsync(sql, params = []) {
	return new Promise((resolve, reject) => {
		db.query(sql, params, (error, results) => {
			if (error) return reject(error);
			resolve(results);
		});
	});
}

function escapeHtml(value) {
	return String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#039;");
}

function formatCurrency(value) {
	return new Intl.NumberFormat("pt-BR", {
		style: "currency",
		currency: "BRL",
	}).format(Number(value || 0));
}

function formatDateBR(date) {
	const d = new Date(date);
	return d.toLocaleDateString("pt-BR");
}

function safe(value, fallback = "-") {
	const text = String(value ?? "").trim();
	return text ? escapeHtml(text) : fallback;
}

function getMimeTypeByPath(filePath) {
	const ext = path.extname(filePath).toLowerCase();

	if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
	if (ext === ".webp") return "image/webp";
	if (ext === ".svg") return "image/svg+xml";

	return "image/png";
}

function fileToBase64(filePath) {
	if (!filePath || !fs.existsSync(filePath)) return "";

	const buffer = fs.readFileSync(filePath);
	const mimeType = getMimeTypeByPath(filePath);

	return `data:${mimeType};base64,${buffer.toString("base64")}`;
}

function getLogoBase64() {
	return fileToBase64(logoPath);
}

function normalizarCaminhoImagem(imagem) {
	return String(imagem ?? "")
		.trim()
		.replace(/^https?:\/\/[^/]+/i, "")
		.replace(/^\/api\/uploads\//, "uploads/")
		.replace(/^\/uploads\//, "uploads/")
		.replace(/^\/assets\//, "assets/")
		.replace(/^public\//, "")
		.replace(/^\/+/, "");
}

function getProdutoImageBase64(imagem) {
	const caminhoNormalizado = normalizarCaminhoImagem(imagem);

	if (!caminhoNormalizado) return "";

	const possiveisCaminhos = [
		path.join(frontendRoot, "public", caminhoNormalizado),
		path.join(backendRoot, caminhoNormalizado),
		path.join(frontendRoot, caminhoNormalizado),
	];

	const caminhoEncontrado = possiveisCaminhos.find((caminho) =>
		fs.existsSync(caminho)
	);

	if (!caminhoEncontrado) return "";

	return fileToBase64(caminhoEncontrado);
}

function buscarPrecoAtivoPorProduto(idProduto) {
	return new Promise((resolve, reject) => {
		const sql = `
			SELECT
				p.id_produto,
				p.part_number,
				p.nome,
				p.descricao,
				p.imagem,
				COALESCE(pp.preco_base, 0) AS preco_base
			FROM produtos p
			LEFT JOIN (
				SELECT pp1.id_produto, pp1.preco_base
				FROM preco_produtos pp1
				INNER JOIN (
					SELECT id_produto, MAX(id_preco) AS max_id_preco
					FROM preco_produtos
					WHERE ativo = 1
					  AND (data_fim IS NULL OR data_fim >= NOW())
					GROUP BY id_produto
				) ult
					ON ult.id_produto = pp1.id_produto
					AND ult.max_id_preco = pp1.id_preco
			) pp
				ON pp.id_produto = p.id_produto
			WHERE p.ativo = 1
			  AND p.id_produto = ?
			LIMIT 1
		`;

		db.query(sql, [idProduto], (error, results) => {
			if (error) return reject(error);
			resolve(results[0] || null);
		});
	});
}

function gerarNumeroOrcamento() {
	return new Promise((resolve, reject) => {
		const sql = `
			SELECT numero_orcamento
			FROM orcamentos
			ORDER BY id_orcamento DESC
			LIMIT 1
		`;

		db.query(sql, (error, results) => {
			if (error) return reject(error);

			const ano = new Date().getFullYear().toString().slice(-2);

			if (!results.length || !results[0].numero_orcamento) {
				return resolve(`OR${ano}001`);
			}

			const ultimoNumero = results[0].numero_orcamento;
			const sequencialTexto = ultimoNumero.slice(-3);
			const sequencial = Number(sequencialTexto) || 0;
			const proximo = String(sequencial + 1).padStart(3, "0");

			return resolve(`OR${ano}${proximo}`);
		});
	});
}

function montarHtmlOrcamento({ orcamento, itens }) {
	const logoBase64 = getLogoBase64();

	const linhas = itens
		.map((item) => {
			const imagemProdutoBase64 = getProdutoImageBase64(item.imagem);
			const precoUnitario = item.preco_vendedor != null ? item.preco_vendedor : item.preco_base;

			return `
				<tr>
					<td>${safe(item.part_number)}</td>
					<td>
						<div class="product-cell">
							${
								imagemProdutoBase64
									? `<img class="product-image" src="${imagemProdutoBase64}" alt="${safe(
											item.nome_produto,
											"Produto"
									  )}" />`
									: `<div class="product-image-placeholder">Sem imagem</div>`
							}

							<div class="product-info">
								<strong>${safe(item.nome_produto)}</strong>
								<div class="muted small">${safe(item.descricao)}</div>
							</div>
						</div>
					</td>
					<td class="center">${escapeHtml(item.quantidade)}</td>
					<td class="right">${formatCurrency(precoUnitario)}</td>
					<td class="right">${formatCurrency(item.total_item)}</td>
				</tr>
			`;
		})
		.join("");

	const endereco = [
		orcamento.logradouro,
		orcamento.numero,
		orcamento.complemento,
		orcamento.bairro,
		orcamento.cidade,
		orcamento.uf,
		orcamento.cep,
	]
		.filter(Boolean)
		.join(", ");

	return `
		<!DOCTYPE html>
		<html lang="pt-BR">
		<head>
			<meta charset="UTF-8" />
			<title>Orçamento ${escapeHtml(orcamento.numero_orcamento)}</title>
			<style>
				* { box-sizing: border-box; }

				body {
					margin: 0;
					padding: 28px;
					font-family: Arial, Helvetica, sans-serif;
					color: #111827;
					font-size: 11px;
					line-height: 1.45;
					background: #ffffff;
				}

				.topbar {
					display: flex;
					justify-content: space-between;
					align-items: flex-start;
					border-bottom: 3px solid #1d4ed8;
					padding-bottom: 16px;
					margin-bottom: 18px;
					break-inside: avoid;
					page-break-inside: avoid;
				}

				.brand {
					display: flex;
					flex-direction: column;
					gap: 8px;
				}

				.logo {
					width: 150px;
					height: auto;
					object-fit: contain;
				}

				.company {
					color: #374151;
					font-size: 10px;
				}

				.doc-title {
					text-align: right;
				}

				.doc-title h1 {
					margin: 0;
					font-size: 25px;
					letter-spacing: 0.03em;
					color: #111827;
				}

				.doc-title .number {
					margin-top: 6px;
					font-size: 13px;
					color: #1d4ed8;
					font-weight: bold;
				}

				.grid {
					display: grid;
					grid-template-columns: 1fr 1fr;
					gap: 12px;
					margin-bottom: 16px;
					break-inside: avoid;
					page-break-inside: avoid;
				}

				.box {
					border: 1px solid #d1d5db;
					border-radius: 6px;
					overflow: hidden;
					break-inside: avoid;
					page-break-inside: avoid;
				}

				.box-title {
					background: #f3f4f6;
					border-bottom: 1px solid #d1d5db;
					padding: 7px 10px;
					font-weight: bold;
					color: #111827;
					text-transform: uppercase;
					font-size: 10px;
					letter-spacing: 0.04em;
				}

				.box-content {
					padding: 9px 10px;
				}

				.row {
					margin-bottom: 4px;
				}

				.label {
					font-weight: bold;
					color: #374151;
				}

				.muted {
					color: #6b7280;
				}

				.small {
					font-size: 10px;
				}

				table {
					width: 100%;
					border-collapse: collapse;
					margin-top: 8px;
				}

				thead {
					display: table-header-group;
				}

				tfoot {
					display: table-footer-group;
				}

				tr {
					break-inside: avoid;
					page-break-inside: avoid;
				}

				th {
					background: #1d4ed8;
					color: #ffffff;
					border: 1px solid #1d4ed8;
					padding: 8px 7px;
					text-align: left;
					font-size: 10px;
					text-transform: uppercase;
				}

				td {
					border: 1px solid #d1d5db;
					padding: 8px 7px;
					vertical-align: top;
				}

				tbody tr:nth-child(even) td {
					background: #f9fafb;
				}

				tfoot td {
					background: #eff6ff;
					color: #1d4ed8;
					font-size: 12px;
				}

				.product-cell {
					display: flex;
					align-items: flex-start;
					gap: 10px;
				}

				.product-image {
					width: 54px;
					height: 54px;
					object-fit: contain;
					border: 1px solid #e5e7eb;
					border-radius: 6px;
					background: #ffffff;
					flex-shrink: 0;
				}

				.product-image-placeholder {
					width: 54px;
					height: 54px;
					border: 1px dashed #d1d5db;
					border-radius: 6px;
					background: #f9fafb;
					color: #9ca3af;
					font-size: 8px;
					display: flex;
					align-items: center;
					justify-content: center;
					text-align: center;
					flex-shrink: 0;
				}

				.product-info {
					min-width: 0;
				}

				.center { text-align: center; }
				.right { text-align: right; }

				.commercial-block {
					margin-top: 18px;
					break-inside: avoid;
					page-break-inside: avoid;
				}

				.conditions {
					display: grid;
					grid-template-columns: 1fr 1fr;
					gap: 12px;
					break-inside: avoid;
					page-break-inside: avoid;
				}

				.notice {
					margin-top: 14px;
					padding: 11px 12px;
					background: #fff7ed;
					border: 1px solid #fdba74;
					border-radius: 6px;
					color: #7c2d12;
					break-inside: avoid;
					page-break-inside: avoid;
				}

				.footer {
					margin-top: 18px;
					padding-top: 12px;
					border-top: 1px solid #e5e7eb;
					color: #6b7280;
					font-size: 10px;
					display: flex;
					justify-content: space-between;
					break-inside: avoid;
					page-break-inside: avoid;
				}
			</style>
		</head>

		<body>
			<div class="topbar">
				<div class="brand">
					${
						logoBase64
							? `<img class="logo" src="${logoBase64}" alt="LS Company" />`
							: `<strong>LS COMPANY</strong>`
					}
					<div class="company">
						<strong>LS Company</strong><br />
						Soluções para carregamento de veículos elétricos
					</div>
				</div>

				<div class="doc-title">
					<h1>ORÇAMENTO</h1>
					<div class="number">${escapeHtml(orcamento.numero_orcamento)}</div>
					<div class="muted">Data: ${escapeHtml(
						formatDateBR(orcamento.criado_em || new Date())
					)}</div>
					<div class="muted">Vendedor: ${safe(orcamento.nome_vendedor)}</div>
				</div>
			</div>

			<div class="grid">
				<div class="box">
					<div class="box-title">Dados do cliente</div>
					<div class="box-content">
						<div class="row"><span class="label">Cliente:</span> ${safe(
							orcamento.nome_cliente
						)}</div>
						<div class="row"><span class="label">CPF/CNPJ:</span> ${safe(
							orcamento.cpf_cnpj
						)}</div>
						<div class="row"><span class="label">E-mail:</span> ${safe(
							orcamento.email_cliente
						)}</div>
						<div class="row"><span class="label">Telefone:</span> ${safe(
							orcamento.telefone_cliente
						)}</div>
						<div class="row"><span class="label">Endereço:</span> ${safe(
							endereco
						)}</div>
					</div>
				</div>

				<div class="box">
					<div class="box-title">Dados do orçamento</div>
					<div class="box-content">
						<div class="row"><span class="label">Número:</span> ${safe(
							orcamento.numero_orcamento
						)}</div>
						<div class="row"><span class="label">Emissão:</span> ${escapeHtml(
							formatDateBR(orcamento.criado_em || new Date())
						)}</div>
						<div class="row"><span class="label">Validade:</span> ${orcamento.data_validade ? escapeHtml(formatDateBR(orcamento.data_validade)) : "sujeito à confirmação comercial"}</div>
					</div>
				</div>
			</div>

			<div class="box">
				<div class="box-title">Itens do orçamento</div>
				<div class="box-content">
					<table>
						<thead>
							<tr>
								<th style="width: 14%;">Part Number</th>
								<th style="width: 44%;">Descrição</th>
								<th style="width: 8%;" class="center">Qtd.</th>
								<th style="width: 17%;" class="right">Valor Unit.</th>
								<th style="width: 17%;" class="right">Total</th>
							</tr>
						</thead>

						<tbody>${linhas}</tbody>

						<tfoot>
							<tr>
								<td colspan="4" class="right"><strong>Total do orçamento</strong></td>
								<td class="right"><strong>${formatCurrency(orcamento.valor_total)}</strong></td>
							</tr>
						</tfoot>
					</table>
				</div>
			</div>

			<div class="commercial-block">
				<div class="conditions">
					<div class="box">
						<div class="box-title">Condições comerciais</div>
						<div class="box-content">
							<div class="row">Preço informado como referência inicial.</div>
							<div class="row">Condição final sujeita às regras comerciais da LS Company.</div>
							<div class="row">Disponibilidade de estoque sujeita à confirmação.</div>
						</div>
					</div>

					<div class="box">
						<div class="box-title">Observações</div>
						<div class="box-content">
							${safe(orcamento.observacoes, "Sem observações.")}
						</div>
					</div>
				</div>

				<div class="notice">
					<strong>Aviso importante:</strong>
					este orçamento não é uma proposta comercial vinculante. Os valores podem sofrer alterações conforme
					regras comerciais, disponibilidade, condições tributárias e negociação final.
				</div>
			</div>

			<div class="footer">
				<span>LS Company - Orçamento gerado pelo HubOS.</span>
				<span>${escapeHtml(orcamento.numero_orcamento)}</span>
			</div>
		</body>
		</html>
	`;
}

router.get("/produtos", verifyToken, (req, res) => {
	const sql = `
		SELECT
			p.id_produto,
			p.part_number,
			p.nome,
			p.descricao,
			p.imagem,
			COALESCE(pp.preco_base, 0) AS preco_base
		FROM produtos p
		LEFT JOIN (
			SELECT pp1.id_produto, pp1.preco_base
			FROM preco_produtos pp1
			INNER JOIN (
				SELECT id_produto, MAX(id_preco) AS max_id_preco
				FROM preco_produtos
				WHERE ativo = 1
				  AND (data_fim IS NULL OR data_fim >= NOW())
				GROUP BY id_produto
			) ult
				ON ult.id_produto = pp1.id_produto
				AND ult.max_id_preco = pp1.id_preco
		) pp
			ON pp.id_produto = p.id_produto
		WHERE p.ativo = 1
		ORDER BY p.nome ASC
	`;

	db.query(sql, (error, results) => {
		if (error) {
			console.error("Erro ao buscar produtos para orçamento:", error);

			return res.status(500).json({
				ok: false,
				error: "Erro ao buscar produtos para orçamento",
				details: error.message,
			});
		}

		return res.status(200).json({
			ok: true,
			total: results.length,
			produtos: results,
		});
	});
});

router.post("/", verifyToken, async (req, res) => {
	const { itens, cliente = {} } = req.body;

	if (!Array.isArray(itens) || itens.length === 0) {
		return res.status(400).json({
			ok: false,
			error: "Informe ao menos um item para gerar o orçamento.",
		});
	}

	if (!String(cliente.nome_cliente || "").trim()) {
		return res.status(400).json({
			ok: false,
			error: "Informe o nome do cliente.",
		});
	}

	try {
		const itensValidados = [];

		for (const item of itens) {
			const idProduto = Number(item.id_produto);
			const quantidade = Number(item.quantidade);

			if (!idProduto || !quantidade || quantidade < 1) {
				return res.status(400).json({
					ok: false,
					error: "Há itens inválidos no orçamento.",
				});
			}

			const produto = await buscarPrecoAtivoPorProduto(idProduto);

			if (!produto) {
				return res.status(404).json({
					ok: false,
					error: `Produto não encontrado ou inativo: ${idProduto}`,
				});
			}

			const precoBase = Number(produto.preco_base) || 0;
			const precoVendedor = item.preco_vendedor != null && Number(item.preco_vendedor) > 0
				? Number(item.preco_vendedor)
				: null;
			const precoEfetivo = precoVendedor ?? precoBase;
			const totalItem = precoEfetivo * quantidade;
			const favorito = item.favorito ? 1 : 0;

			itensValidados.push({
				id_produto: produto.id_produto,
				part_number: produto.part_number,
				nome_produto: produto.nome,
				descricao: produto.descricao,
				imagem: produto.imagem,
				quantidade,
				preco_base: precoBase,
				preco_vendedor: precoVendedor,
				total_item: totalItem,
				favorito,
			});
		}

		const valorTotal = itensValidados.reduce(
			(acc, item) => acc + item.total_item,
			0
		);

		const numeroOrcamento = await gerarNumeroOrcamento();
		const idVendedor = req.user.id_user;
		const nomeVendedor = req.user.nome;

		const sqlInsertOrcamento = `
			INSERT INTO orcamentos (
				numero_orcamento,
				id_vendedor,
				nome_vendedor,
				nome_cliente,
				cpf_cnpj,
				email_cliente,
				telefone_cliente,
				cep,
				logradouro,
				numero,
				complemento,
				bairro,
				cidade,
				uf,
				valor_total,
				observacoes,
				data_validade,
				status
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'gerado')
		`;

		const paramsOrcamento = [
			numeroOrcamento,
			idVendedor,
			nomeVendedor,
			cliente.nome_cliente || null,
			cliente.cpf_cnpj || null,
			cliente.email_cliente || null,
			cliente.telefone_cliente || null,
			cliente.cep || null,
			cliente.logradouro || null,
			cliente.numero || null,
			cliente.complemento || null,
			cliente.bairro || null,
			cliente.cidade || null,
			cliente.uf || null,
			valorTotal,
			cliente.observacoes || null,
			cliente.data_validade || null,
		];

		db.query(sqlInsertOrcamento, paramsOrcamento, (error, result) => {
			if (error) {
				console.error("Erro ao inserir orçamento:", error);

				return res.status(500).json({
					ok: false,
					error: "Erro ao salvar orçamento.",
					details: error.message,
				});
			}

			const idOrcamento = result.insertId;

			const valuesItens = itensValidados.map((item) => [
				idOrcamento,
				item.id_produto,
				item.part_number,
				item.nome_produto,
				item.descricao,
				item.quantidade,
				item.preco_base,
				item.preco_vendedor,
				item.total_item,
				item.favorito,
			]);

			const sqlInsertItens = `
				INSERT INTO itens_orcamento (
					id_orcamento,
					id_produto,
					part_number,
					nome_produto,
					descricao,
					quantidade,
					preco_base,
					preco_vendedor,
					total_item,
					favorito
				) VALUES ?
			`;

			db.query(sqlInsertItens, [valuesItens], async (errorItens) => {
				if (errorItens) {
					console.error("Erro ao inserir itens do orçamento:", errorItens);

					return db.query(
						"DELETE FROM orcamentos WHERE id_orcamento = ?",
						[idOrcamento],
						() => {
							return res.status(500).json({
								ok: false,
								error: "Erro ao salvar itens do orçamento.",
								details: errorItens.message,
							});
						}
					);
				}

				// Upsert cliente se CPF/CNPJ fornecido
				const cpfCnpjRaw = String(cliente.cpf_cnpj || "").trim();
				if (cpfCnpjRaw) {
					const cpfCnpjNorm = cpfCnpjRaw.replace(/\D/g, "");
					try {
						await queryAsync(
							`INSERT INTO clientes
								(cpf_cnpj, cpf_cnpj_normalizado, nome, email, telefone, cep, logradouro, numero, complemento, bairro, cidade, uf)
							VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
							ON DUPLICATE KEY UPDATE
								nome        = COALESCE(VALUES(nome), nome),
								email       = COALESCE(VALUES(email), email),
								telefone    = COALESCE(VALUES(telefone), telefone),
								cep         = COALESCE(VALUES(cep), cep),
								logradouro  = COALESCE(VALUES(logradouro), logradouro),
								numero      = COALESCE(VALUES(numero), numero),
								complemento = COALESCE(VALUES(complemento), complemento),
								bairro      = COALESCE(VALUES(bairro), bairro),
								cidade      = COALESCE(VALUES(cidade), cidade),
								uf          = COALESCE(VALUES(uf), uf),
								atualizado_em = NOW()`,
							[
								cpfCnpjRaw,
								cpfCnpjNorm,
								cliente.nome_cliente || null,
								cliente.email_cliente || null,
								cliente.telefone_cliente || null,
								cliente.cep || null,
								cliente.logradouro || null,
								cliente.numero || null,
								cliente.complemento || null,
								cliente.bairro || null,
								cliente.cidade || null,
								cliente.uf || null,
							]
						);
					} catch (errCliente) {
						console.error("Aviso: falha ao upsert cliente:", errCliente.message);
						// Não bloqueia a resposta — orçamento já foi salvo
					}
				}

				return res.status(201).json({
					ok: true,
					message: "Orçamento criado com sucesso.",
					orcamento: {
						id_orcamento: idOrcamento,
						numero_orcamento: numeroOrcamento,
						id_vendedor: idVendedor,
						nome_vendedor: nomeVendedor,
						valor_total: valorTotal,
						status: "gerado",
						itens: itensValidados,
					},
				});
			});
		});
	} catch (error) {
		console.error("Erro ao criar orçamento:", error);

		return res.status(500).json({
			ok: false,
			error: "Erro ao criar orçamento.",
			details: error.message,
		});
	}
});

router.post("/:id/pdf", verifyToken, async (req, res) => {
	try {
		const idOrcamento = Number(req.params.id);

		if (!idOrcamento) {
			return res.status(400).json({
				ok: false,
				error: "ID do orçamento inválido.",
			});
		}

		const orcamentos = await queryAsync(
			`
				SELECT
					id_orcamento,
					numero_orcamento,
					id_vendedor,
					nome_vendedor,
					nome_cliente,
					cpf_cnpj,
					email_cliente,
					telefone_cliente,
					cep,
					logradouro,
					numero,
					complemento,
					bairro,
					cidade,
					uf,
					valor_total,
					observacoes,
					data_validade,
					pdf_path,
					status,
					criado_em
				FROM orcamentos
				WHERE id_orcamento = ?
				LIMIT 1
			`,
			[idOrcamento]
		);

		const orcamento = orcamentos[0];

		if (!orcamento) {
			return res.status(404).json({
				ok: false,
				error: "Orçamento não encontrado.",
			});
		}

		const itens = await queryAsync(
			`
				SELECT
					io.id_item_orcamento,
					io.id_orcamento,
					io.id_produto,
					io.part_number,
					io.nome_produto,
					io.descricao,
					io.quantidade,
					io.preco_base,
					io.preco_vendedor,
					io.total_item,
					io.favorito,
					p.imagem
				FROM itens_orcamento io
				LEFT JOIN produtos p
					ON p.id_produto = io.id_produto
				WHERE io.id_orcamento = ?
				ORDER BY io.id_item_orcamento ASC
			`,
			[idOrcamento]
		);

		if (!itens.length) {
			return res.status(400).json({
				ok: false,
				error: "O orçamento não possui itens para gerar PDF.",
			});
		}

		if (!fs.existsSync(uploadsDir)) {
			fs.mkdirSync(uploadsDir, { recursive: true });
		}

		const nomeCliente = (orcamento.nome_cliente || "Cliente")
			.normalize("NFD").replace(/[̀-ͯ]/g, "")
			.replace(/[^a-zA-Z0-9\s]/g, "")
			.trim().replace(/\s+/g, "-").toUpperCase();
		const fileName = `Orcamento-${nomeCliente}-${orcamento.numero_orcamento}.pdf`;
		const absolutePdfPath = path.join(uploadsDir, fileName);
		const publicPdfPath = `/api/uploads/orcamentos/${fileName}`;

		const html = montarHtmlOrcamento({ orcamento, itens });

		const chromePaths = [
			process.env.PUPPETEER_EXECUTABLE_PATH,
			puppeteer.executablePath?.(),
			"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
			"C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
			"/usr/bin/google-chrome",
			"/usr/bin/chromium-browser",
		].filter(Boolean).find((p) => fs.existsSync(p));

		const userDataDir = path.join(os.tmpdir(), `puppeteer_orc_${Date.now()}`);
		const browser = await puppeteer.launch({
			headless: true,
			executablePath: chromePaths,
			userDataDir,
			args: [
				"--no-sandbox",
				"--disable-setuid-sandbox",
				"--disable-background-networking",
				"--disable-default-apps",
				"--disable-extensions",
				"--disable-sync",
				"--no-first-run",
			],
		});

		try {
			const page = await browser.newPage();

			// O HTML é autocontido (imagens em base64), portanto abortamos
			// qualquer requisição de rede para evitar espera desnecessária.
			await page.setRequestInterception(true);
			page.on("request", (req) => {
				if (req.resourceType() === "document") {
					req.continue();
				} else {
					req.abort();
				}
			});

			await page.setContent(html, { waitUntil: "domcontentloaded", timeout: 60000 });

			await page.pdf({
				path: absolutePdfPath,
				format: "A4",
				printBackground: true,
				margin: {
					top: "12mm",
					right: "10mm",
					bottom: "12mm",
					left: "10mm",
				},
			});
		} finally {
			await browser.close();
			fs.rm(userDataDir, { recursive: true, force: true }, () => {});
		}

		await comprimirPdfEmDisco(absolutePdfPath);

		await queryAsync(
			`
				UPDATE orcamentos
				SET pdf_path = ?, atualizado_em = NOW()
				WHERE id_orcamento = ?
			`,
			[publicPdfPath, idOrcamento]
		);

		return res.status(200).json({
			ok: true,
			message: "PDF do orçamento gerado com sucesso.",
			pdf_path: publicPdfPath,
			orcamento: {
				id_orcamento: orcamento.id_orcamento,
				numero_orcamento: orcamento.numero_orcamento,
			},
		});
	} catch (error) {
		console.error("Erro ao gerar PDF do orçamento:", error);

		return res.status(500).json({
			ok: false,
			error: "Erro ao gerar PDF do orçamento.",
			details: error.message,
		});
	}
});

// GET /meus — lista orçamentos do vendedor logado com seus itens
router.get("/meus", verifyToken, async (req, res) => {
	try {
		const idVendedor = req.user.id_user;

		const orcamentos = await queryAsync(
			`SELECT
				id_orcamento, numero_orcamento, nome_vendedor,
				nome_cliente, cpf_cnpj, email_cliente, telefone_cliente,
				cep, logradouro, numero, complemento, bairro, cidade, uf,
				valor_total, observacoes, pdf_path, status, criado_em, atualizado_em
			FROM orcamentos
			WHERE id_vendedor = ? AND excluido_em IS NULL
			ORDER BY criado_em DESC
			LIMIT 200`,
			[idVendedor]
		);

		if (!orcamentos.length) {
			return res.json({ ok: true, orcamentos: [] });
		}

		const ids = orcamentos.map((o) => o.id_orcamento);
		const placeholders = ids.map(() => "?").join(",");

		const itens = await queryAsync(
			`SELECT
				id_item_orcamento, id_orcamento, id_produto,
				part_number, nome_produto, descricao,
				quantidade, preco_base, preco_vendedor, total_item, favorito
			FROM itens_orcamento
			WHERE id_orcamento IN (${placeholders})
			ORDER BY id_orcamento, id_item_orcamento`,
			ids
		);

		const itensPorOrcamento = {};
		for (const item of itens) {
			if (!itensPorOrcamento[item.id_orcamento]) itensPorOrcamento[item.id_orcamento] = [];
			itensPorOrcamento[item.id_orcamento].push(item);
		}

		const resultado = orcamentos.map((o) => ({
			...o,
			itens: itensPorOrcamento[o.id_orcamento] ?? [],
		}));

		return res.json({ ok: true, orcamentos: resultado });
	} catch (err) {
		console.error("Erro ao buscar orçamentos do vendedor:", err);
		return res.status(500).json({ ok: false, error: "Erro ao buscar orçamentos.", details: err.message });
	}
});

// PATCH /:id/rejeitar — rejeita o orçamento e limpa favoritos (sai do gerencial)
router.patch("/:id/rejeitar", verifyToken, async (req, res) => {
	try {
		const idOrcamento = Number(req.params.id);
		const idVendedor = req.user.id_user;

		if (!idOrcamento) {
			return res.status(400).json({ ok: false, error: "ID inválido." });
		}

		const rows = await queryAsync(
			"SELECT id_orcamento, id_vendedor, status FROM orcamentos WHERE id_orcamento = ?",
			[idOrcamento]
		);

		if (!rows.length) {
			return res.status(404).json({ ok: false, error: "Orçamento não encontrado." });
		}

		const orc = rows[0];

		if (orc.id_vendedor !== idVendedor) {
			return res.status(403).json({ ok: false, error: "Sem permissão para rejeitar este orçamento." });
		}

		if (orc.status !== "gerado") {
			return res.status(400).json({ ok: false, error: `Orçamento já está com status '${orc.status}'.` });
		}

		await queryAsync(
			"UPDATE orcamentos SET status = 'rejeitado', atualizado_em = NOW() WHERE id_orcamento = ?",
			[idOrcamento]
		);

		// Remove dos favoritos — não aparece mais como oportunidade no gerencial
		await queryAsync(
			"UPDATE itens_orcamento SET favorito = 0 WHERE id_orcamento = ?",
			[idOrcamento]
		);

		return res.json({ ok: true, message: "Orçamento rejeitado com sucesso." });
	} catch (err) {
		console.error("Erro ao rejeitar orçamento:", err);
		return res.status(500).json({ ok: false, error: "Erro ao rejeitar orçamento.", details: err.message });
	}
});

/* ======================================================
   GET /lixeira — orçamentos soft-deletados (admin/gestor)
   ====================================================== */
router.get("/lixeira", verifyToken, async (req, res) => {
	try {
		const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);
		if (!isAdmin) return res.status(403).json({ ok: false, error: "Sem permissão." });

		const { de, ate } = req.query;
		const dataInicio = de || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
		const dataFim = ate || new Date().toISOString().slice(0, 10);

		const rows = await queryAsync(
			`SELECT o.id_orcamento AS id, o.numero_orcamento, o.nome_cliente, o.valor_total,
			        o.status, o.excluido_em, o.excluido_por,
			        v.nome AS nome_vendedor,
			        ex.nome AS excluido_por_nome
			   FROM orcamentos o
			   LEFT JOIN users v  ON v.id_user = o.id_vendedor
			   LEFT JOIN users ex ON ex.id_user = o.excluido_por
			  WHERE o.excluido_em IS NOT NULL
			    AND DATE(o.excluido_em) BETWEEN ? AND ?
			  ORDER BY o.excluido_em DESC
			  LIMIT 500`,
			[dataInicio, dataFim]
		);

		return res.json({ ok: true, orcamentos: rows });
	} catch (err) {
		console.error("Erro ao buscar lixeira de orçamentos:", err);
		return res.status(500).json({ ok: false, error: "Erro ao buscar lixeira.", details: err.message });
	}
});

/* ======================================================
   PATCH /:id/restaurar — remove soft delete (admin/gestor)
   ====================================================== */
router.patch("/:id/restaurar", verifyToken, async (req, res) => {
	try {
		const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);
		if (!isAdmin) return res.status(403).json({ ok: false, error: "Sem permissão." });

		const idOrcamento = Number(req.params.id);
		if (!idOrcamento) return res.status(400).json({ ok: false, error: "ID inválido." });

		await queryAsync(
			"UPDATE orcamentos SET excluido_em = NULL, excluido_por = NULL WHERE id_orcamento = ?",
			[idOrcamento]
		);

		return res.json({ ok: true });
	} catch (err) {
		console.error("Erro ao restaurar orçamento:", err);
		return res.status(500).json({ ok: false, error: "Erro ao restaurar orçamento.", details: err.message });
	}
});

/* ======================================================
   DELETE /api/orcamentos/:id  — soft delete de orçamento
   ====================================================== */
router.delete("/:id", verifyToken, async (req, res) => {
	try {
		const idOrcamento = Number(req.params.id);
		if (!idOrcamento) return res.status(400).json({ ok: false, error: "ID inválido." });

		const idVendedor = req.user.id_user;
		const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);

		const rows = await queryAsync(
			"SELECT id_orcamento, id_vendedor, status, pdf_path FROM orcamentos WHERE id_orcamento = ?",
			[idOrcamento]
		);
		if (!rows.length) return res.status(404).json({ ok: false, error: "Orçamento não encontrado." });
		const orc = rows[0];

		if (!isAdmin && orc.id_vendedor !== idVendedor) {
			return res.status(403).json({ ok: false, error: "Sem permissão para excluir este orçamento." });
		}

		await queryAsync(
			"UPDATE orcamentos SET excluido_em = NOW(), excluido_por = ? WHERE id_orcamento = ?",
			[req.user.id_user, idOrcamento]
		);

		return res.json({ ok: true });
	} catch (err) {
		console.error("Erro ao excluir orçamento:", err);
		return res.status(500).json({ ok: false, error: "Erro ao excluir orçamento.", details: err.message });
	}
});

export default router;