/**
 * routes/produtos.js
 * ------------------------------------------------------------
 * Objetivo:
 * - CRUD de produtos + upload de imagem
 * - Listagem já retorna payload COMPATÍVEL com o front (ProductCard / ProposalContext)
 * - Importação em massa de preços via planilha usando part_number
 *
 * O que foi ajustado:
 * - GET / agora retorna, além do formato antigo, os campos no formato que o front usa:
 *   Nome, Descricao, PartNumber, Imagem, Etiquetas, estoque, reservados, emTransito,
 *   emNegociacao, precoBase, precoMinimo
 * - Mantive também os campos antigos (nome, descricao, part_number, etc.) pra não quebrar outras telas.
 * - Adicionada rota POST /importar-precos para atualização em massa por planilha
 *
 * V2 (Em negociação):
 * - Inclui e.em_negociacao no SELECT
 * - Expõe em_negociacao (snake_case) e emNegociacao (camelCase) no payload
 */

import express from "express";
import multer from "multer";
import path from "path";
import XLSX from "xlsx";
import db from "../db.js";

import { fileURLToPath } from "url";
import { dirname } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const router = express.Router();

/* ==========================================================
   🧩 UPLOAD DE IMAGEM
========================================================== */
const storage = multer.diskStorage({
	destination: (req, file, cb) => {
		cb(null, path.join(__dirname, "../uploads/fotos"));
	},
	filename: (req, file, cb) => {
		const ext = path.extname(file.originalname);
		const name = file.originalname.split(".")[0].replace(/\s+/g, "_");
		cb(null, `${name}_${Date.now()}${ext}`);
	},
});

const upload = multer({ storage });

/* ==========================================================
   🧩 UPLOAD DE PLANILHA
========================================================== */
const uploadPlanilha = multer({
	storage: multer.memoryStorage(),
	limits: {
		fileSize: 10 * 1024 * 1024, // 10MB
	},
});

/* ==========================================================
   🧩 FUNÇÕES AUXILIARES
========================================================== */
function normalizarPartNumber(valor) {
	return String(valor || "")
		.trim()
		.toUpperCase();
}

function normalizarPreco(valor) {
	if (valor === null || valor === undefined) return null;

	let texto = String(valor).trim();

	if (!texto) return null;

	texto = texto.replace(/\s+/g, "");

	// Ex.: 1.234,56
	if (/^\d{1,3}(\.\d{3})*,\d+$/.test(texto)) {
		texto = texto.replace(/\./g, "").replace(",", ".");
	}
	// Ex.: 1,234.56
	else if (/^\d{1,3}(,\d{3})*\.\d+$/.test(texto)) {
		texto = texto.replace(/,/g, "");
	}
	// Ex.: 199,90
	else if (/^\d+,\d+$/.test(texto)) {
		texto = texto.replace(",", ".");
	}

	const numero = Number(texto);

	if (Number.isNaN(numero)) return null;

	return numero;
}

function processarImportacaoLinhas(linhas, index, resultado, callbackFinal) {
	if (index >= linhas.length) {
		return callbackFinal();
	}

	const linha = linhas[index];
	const numeroLinha = index + 2; // linha 1 = cabeçalho

	const partNumber = normalizarPartNumber(linha.part_number);
	const precoBase = normalizarPreco(linha.preco_base);

	if (!partNumber) {
		resultado.ignorados++;
		resultado.erros.push({
			linha: numeroLinha,
			part_number: "",
			motivo: "part_number não informado.",
		});
		return processarImportacaoLinhas(
			linhas,
			index + 1,
			resultado,
			callbackFinal,
		);
	}

	if (precoBase === null || precoBase < 0) {
		resultado.ignorados++;
		resultado.erros.push({
			linha: numeroLinha,
			part_number: partNumber,
			motivo: "preco_base inválido.",
		});
		return processarImportacaoLinhas(
			linhas,
			index + 1,
			resultado,
			callbackFinal,
		);
	}

	const sqlBuscaProduto = `
    SELECT id_produto, nome, part_number
    FROM produtos
    WHERE UPPER(TRIM(part_number)) = ?
    LIMIT 1
  `;

	db.query(sqlBuscaProduto, [partNumber], (errBusca, produtosEncontrados) => {
		if (errBusca) {
			resultado.ignorados++;
			resultado.erros.push({
				linha: numeroLinha,
				part_number: partNumber,
				motivo: `Erro ao buscar produto: ${errBusca.message}`,
			});
			return processarImportacaoLinhas(
				linhas,
				index + 1,
				resultado,
				callbackFinal,
			);
		}

		if (!produtosEncontrados.length) {
			resultado.ignorados++;
			resultado.erros.push({
				linha: numeroLinha,
				part_number: partNumber,
				motivo: "Produto não encontrado.",
			});
			return processarImportacaoLinhas(
				linhas,
				index + 1,
				resultado,
				callbackFinal,
			);
		}

		const produto = produtosEncontrados[0];

		const sqlCheckPreco = `
      SELECT id_preco
      FROM preco_produtos
      WHERE id_produto = ?
      LIMIT 1
    `;

		db.query(sqlCheckPreco, [produto.id_produto], (errCheck, precos) => {
			if (errCheck) {
				resultado.ignorados++;
				resultado.erros.push({
					linha: numeroLinha,
					part_number: partNumber,
					motivo: `Erro ao verificar preço: ${errCheck.message}`,
				});
				return processarImportacaoLinhas(
					linhas,
					index + 1,
					resultado,
					callbackFinal,
				);
			}

			if (precos.length > 0) {
				const sqlUpdatePreco = `
          UPDATE preco_produtos
          SET preco_base = ?, data_inicio = NOW(), ativo = 1
          WHERE id_produto = ?
        `;

				db.query(
					sqlUpdatePreco,
					[precoBase, produto.id_produto],
					(errUpdate) => {
						if (errUpdate) {
							resultado.ignorados++;
							resultado.erros.push({
								linha: numeroLinha,
								part_number: partNumber,
								motivo: `Erro ao atualizar preço: ${errUpdate.message}`,
							});
						} else {
							resultado.atualizados++;
						}

						return processarImportacaoLinhas(
							linhas,
							index + 1,
							resultado,
							callbackFinal,
						);
					},
				);
			} else {
				const sqlInsertPreco = `
          INSERT INTO preco_produtos (id_produto, preco_base, preco_minimo, ativo)
          VALUES (?, ?, 0, 1)
        `;

				db.query(
					sqlInsertPreco,
					[produto.id_produto, precoBase],
					(errInsert) => {
						if (errInsert) {
							resultado.ignorados++;
							resultado.erros.push({
								linha: numeroLinha,
								part_number: partNumber,
								motivo: `Erro ao cadastrar preço: ${errInsert.message}`,
							});
						} else {
							resultado.atualizados++;
						}

						return processarImportacaoLinhas(
							linhas,
							index + 1,
							resultado,
							callbackFinal,
						);
					},
				);
			}
		});
	});
}

/* ==========================================================
   🧩 LISTAR PRODUTOS
========================================================== */
router.get("/", (req, res) => {
	const sql = `
    SELECT 
      p.id_produto AS id,
      p.nome,
      p.descricao,
      p.part_number,
      p.imagem,
      p.etiquetas,
      p.ativo,
      IFNULL(e.disponivel, 0) AS disponivel,
      IFNULL(e.reservado, 0) AS reservado,
      IFNULL(e.em_transito, 0) AS em_transito,
      IFNULL(e.em_negociacao, 0) AS em_negociacao,
      IFNULL(pr.preco_base, 0) AS preco_base,
      IFNULL(pr.preco_minimo, 0) AS preco_minimo
    FROM produtos p
    LEFT JOIN estoque_produtos e ON e.id_produto = p.id_produto
    LEFT JOIN preco_produtos pr ON pr.id_produto = p.id_produto AND pr.ativo = 1
    WHERE p.ativo = 1
    ORDER BY p.nome ASC
  `;

	db.query(sql, (err, results) => {
		if (err) {
			console.error("❌ Erro ao listar produtos:", err.message);
			return res.status(500).json({ success: false, error: err.message });
		}

		const produtos = results.map((item) => {
			let etiquetasParsed = [];
			if (item.etiquetas) {
				try {
					if (Array.isArray(item.etiquetas)) etiquetasParsed = item.etiquetas;
					else etiquetasParsed = JSON.parse(item.etiquetas);
				} catch {
					etiquetasParsed = String(item.etiquetas)
						.split(",")
						.map((s) => s.trim())
						.filter(Boolean);
				}
			}

			const estoque = Number(item.disponivel || 0);
			const reservados = Number(item.reservado || 0);
			const emTransito = Number(item.em_transito || 0);
			const emNegociacao = Number(item.em_negociacao || 0);

			const precoBase = Number(item.preco_base || 0);
			const precoMinimo = Number(item.preco_minimo || 0);

			return {
				id_produto: item.id,
				id: item.id,
				nome: item.nome,
				descricao: item.descricao,
				part_number: item.part_number,
				imagem: item.imagem,
				etiquetas: etiquetasParsed,
				disponivel: estoque,
				reservado: reservados,
				em_transito: emTransito,
				em_negociacao: emNegociacao,
				preco_base: precoBase,
				preco_minimo: precoMinimo,
				ativo: !!item.ativo,

				// formato compatível com o front
				Nome: item.nome,
				Descricao: item.descricao,
				PartNumber: item.part_number,
				Imagem: item.imagem,
				Etiquetas: etiquetasParsed,

				estoque,
				reservados,
				emTransito,
				emNegociacao,

				precoBase,
				precoMinimo,
			};
		});

		res.json(produtos);
	});
});

/* ==========================================================
   🧩 BUSCAR PRODUTO POR ID
========================================================== */
router.get("/:id", (req, res) => {
	const { id } = req.params;

	const sql = `
    SELECT 
      p.id_produto AS id,
      p.nome,
      p.descricao,
      p.part_number,
      p.imagem,
      p.etiquetas,
      p.ativo
    FROM produtos p
    WHERE p.id_produto = ?
    LIMIT 1
  `;

	db.query(sql, [id], (err, rows) => {
		if (err) {
			console.error("❌ Erro ao buscar produto:", err.message);
			return res.status(500).json({ success: false, error: err.message });
		}

		if (!rows.length) {
			return res
				.status(404)
				.json({ success: false, message: "Produto não encontrado." });
		}

		const item = rows[0];

		let etiquetasParsed = [];
		if (item.etiquetas) {
			try {
				etiquetasParsed = Array.isArray(item.etiquetas)
					? item.etiquetas
					: JSON.parse(item.etiquetas);
			} catch {
				etiquetasParsed = String(item.etiquetas)
					.split(",")
					.map((s) => s.trim())
					.filter(Boolean);
			}
		}

		return res.json({
			success: true,
			produto: {
				id: item.id,
				nome: item.nome,
				descricao: item.descricao || "",
				part_number: item.part_number,
				imagem: item.imagem,
				etiquetas: etiquetasParsed,
				ativo: !!item.ativo,
			},
		});
	});
});

/* ==========================================================
   🧩 IMPORTAR PREÇOS POR PLANILHA
   Formato esperado:
   part_number,preco_base
   62100019,199.90
========================================================== */
router.post(
	"/importar-precos",
	uploadPlanilha.single("arquivo"),
	(req, res) => {
		try {
			if (!req.file) {
				return res.status(400).json({
					ok: false,
					error: "Nenhum arquivo foi enviado.",
				});
			}

			const nomeArquivo = String(req.file.originalname || "").toLowerCase();
			const extensaoValida =
				nomeArquivo.endsWith(".csv") ||
				nomeArquivo.endsWith(".xlsx") ||
				nomeArquivo.endsWith(".xls");

			if (!extensaoValida) {
				return res.status(400).json({
					ok: false,
					error: "Formato de arquivo inválido. Envie CSV, XLSX ou XLS.",
				});
			}

			const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
			const primeiraAba = workbook.SheetNames[0];

			if (!primeiraAba) {
				return res.status(400).json({
					ok: false,
					error: "A planilha enviada não possui abas válidas.",
				});
			}

			const sheet = workbook.Sheets[primeiraAba];
			const linhas = XLSX.utils.sheet_to_json(sheet, {
				defval: "",
				raw: false,
			});

			if (!Array.isArray(linhas) || linhas.length === 0) {
				return res.status(400).json({
					ok: false,
					error: "A planilha está vazia.",
				});
			}

			const primeiraLinha = linhas[0] || {};
			const colunas = Object.keys(primeiraLinha).map((c) => c.trim());

			const temPartNumber = colunas.includes("part_number");
			const temPrecoBase = colunas.includes("preco_base");

			if (!temPartNumber || !temPrecoBase) {
				return res.status(400).json({
					ok: false,
					error:
						"A planilha deve conter as colunas obrigatórias: part_number e preco_base.",
				});
			}

			const resultado = {
				total_linhas: linhas.length,
				atualizados: 0,
				ignorados: 0,
				erros: [],
			};

			processarImportacaoLinhas(linhas, 0, resultado, () => {
				return res.json({
					ok: true,
					message: `Importação concluída. ${resultado.atualizados} produto(s) atualizado(s).`,
					...resultado,
				});
			});
		} catch (error) {
			console.error("❌ Erro ao importar preços por planilha:", error);

			return res.status(500).json({
				ok: false,
				error: "Erro ao importar planilha de preços.",
				details: error.message,
			});
		}
	},
);

/* ==========================================================
   🧩 CADASTRAR PRODUTO
========================================================== */
router.post("/", upload.single("imagem"), (req, res) => {
	try {
		const { nome, descricao, part_number, etiquetas, ativo } = req.body;
		const imagem = req.file ? `/uploads/fotos/${req.file.filename}` : null;

		if (!nome || !part_number) {
			return res
				.status(400)
				.json({ success: false, message: "Campos obrigatórios ausentes." });
		}

		const sqlProduto = `
      INSERT INTO produtos (nome, descricao, part_number, imagem, etiquetas, ativo)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

		db.query(
			sqlProduto,
			[nome, descricao, part_number, imagem, etiquetas, ativo ? 1 : 0],
			(err, result) => {
				if (err)
					return res.status(500).json({ success: false, error: err.message });

				const idProduto = result.insertId;

				const sqlEstoque = `
          INSERT INTO estoque_produtos (id_produto, disponivel, reservado, em_transito, em_negociacao)
          VALUES (?, 0, 0, 0, 0)
        `;
				db.query(sqlEstoque, [idProduto], (errEstoque) => {
					if (errEstoque) console.error("Erro ao criar estoque do produto:", errEstoque.message);
				});

				const sqlPreco = `
          INSERT INTO preco_produtos (id_produto, preco_base, preco_minimo, ativo)
          VALUES (?, 0, 0, 1)
        `;
				db.query(sqlPreco, [idProduto], (errPreco) => {
					if (errPreco) console.error("Erro ao criar preço do produto:", errPreco.message);
				});

				res.json({
					success: true,
					message: "Produto cadastrado com sucesso!",
					id_produto: idProduto,
				});
			},
		);
	} catch (error) {
		res.status(500).json({ success: false, error: error.message });
	}
});

/* ==========================================================
   🧩 ATUALIZAR PRODUTO (COM OU SEM IMAGEM)
========================================================== */
router.put("/:id", upload.single("imagem"), (req, res) => {
	try {
		const { id } = req.params;
		const { nome, descricao, part_number, etiquetas, ativo } = req.body;

		if (!id || isNaN(id)) {
			return res.status(400).json({ success: false, message: "ID inválido." });
		}
		if (!nome || !part_number) {
			return res
				.status(400)
				.json({ success: false, message: "Campos obrigatórios ausentes." });
		}

		const imagemNova = req.file ? `/uploads/fotos/${req.file.filename}` : null;

		const sql = imagemNova
			? `UPDATE produtos SET nome=?, descricao=?, part_number=?, etiquetas=?, ativo=?, imagem=? WHERE id_produto=?`
			: `UPDATE produtos SET nome=?, descricao=?, part_number=?, etiquetas=?, ativo=? WHERE id_produto=?`;

		const params = imagemNova
			? [
					nome,
					descricao || "",
					part_number,
					etiquetas || "[]",
					ativo ? 1 : 0,
					imagemNova,
					id,
				]
			: [
					nome,
					descricao || "",
					part_number,
					etiquetas || "[]",
					ativo ? 1 : 0,
					id,
				];

		db.query(sql, params, (err) => {
			if (err) {
				console.error("❌ Erro ao atualizar produto:", err.message);
				return res.status(500).json({ success: false, error: err.message });
			}

			return res.json({
				success: true,
				message: "Produto atualizado com sucesso.",
			});
		});
	} catch (error) {
		return res.status(500).json({ success: false, error: error.message });
	}
});

/* ==========================================================
   🧩 ATUALIZAR STATUS DO PRODUTO
========================================================== */
router.put("/status/:id", (req, res) => {
	const { id } = req.params;
	const { ativo } = req.body;

	const ativoBool =
		ativo === true || ativo === 1 || ativo === "1" || ativo === "true";

	const sql = "UPDATE produtos SET ativo = ? WHERE id_produto = ?";

	db.query(sql, [ativoBool ? 1 : 0, id], (err) => {
		if (err)
			return res.status(500).json({ success: false, error: err.message });

		res.json({
			success: true,
			message: `Produto ${ativoBool ? "ativado" : "desativado"} com sucesso.`,
		});
	});
});

/* ==========================================================
   🧩 ATUALIZAR PREÇO BASE (SEM PREÇO MÍNIMO)
========================================================== */
router.put("/:id/precos", (req, res) => {
	const { id } = req.params;
	const { preco_base } = req.body;

	if (!id || isNaN(id)) {
		return res.status(400).json({ success: false, message: "ID inválido." });
	}

	const checkPreco = "SELECT id_preco FROM preco_produtos WHERE id_produto = ?";

	db.query(checkPreco, [id], (err, preco) => {
		if (err)
			return res.status(500).json({ success: false, error: err.message });

		if (preco.length > 0) {
			const updateSQL = `
        UPDATE preco_produtos
        SET preco_base = ?, data_inicio = NOW(), ativo = 1
        WHERE id_produto = ?
      `;

			db.query(updateSQL, [preco_base, id], (err2) => {
				if (err2)
					return res.status(500).json({ success: false, error: err2.message });

				res.json({ success: true, message: "Preço atualizado com sucesso." });
			});
		} else {
			const insertSQL = `
        INSERT INTO preco_produtos (id_produto, preco_base, preco_minimo, ativo)
        VALUES (?, ?, 0, 1)
      `;

			db.query(insertSQL, [id, preco_base], (err3) => {
				if (err3)
					return res.status(500).json({ success: false, error: err3.message });

				res.json({ success: true, message: "Preço cadastrado com sucesso." });
			});
		}
	});
});

/* ==========================================================
   🧩 CADASTRAR PROMOÇÃO
========================================================== */
router.post("/:id/promocao", (req, res) => {
	const { id } = req.params;
	const { desconto_promocional, valida_de, valida_ate } = req.body;

	if (!desconto_promocional || !valida_de || !valida_ate) {
		return res.status(400).json({
			success: false,
			message: "Campos obrigatórios ausentes.",
		});
	}

	const sql = `
    INSERT INTO promocoes_produto (id_produto, desconto_promocional, valida_de, valida_ate, ativo)
    VALUES (?, ?, ?, ?, 1)
  `;

	db.query(
		sql,
		[id, desconto_promocional, valida_de, valida_ate],
		(err, result) => {
			if (err) {
				console.error("❌ Erro ao cadastrar promoção:", err);
				return res.status(500).json({ success: false, error: err.message });
			}

			res.json({
				success: true,
				message: "Promoção cadastrada com sucesso!",
				id_promocao: result.insertId,
			});
		},
	);
});

/* ==========================================================
   🧩 LISTAR PROMOÇÕES DO PRODUTO
========================================================== */
router.get("/:id/promocoes", (req, res) => {
	const { id } = req.params;

	const sql = `
    SELECT
      id_promocao,
      id_produto,
      desconto_promocional,
      valida_de,
      valida_ate,
      ativo,
      (NOW() BETWEEN valida_de AND valida_ate AND ativo = 1) AS ativa
    FROM promocoes_produto
    WHERE id_produto = ?
    ORDER BY valida_ate DESC
  `;

	db.query(sql, [id], (err, rows) => {
		if (err) {
			console.error("❌ Erro ao listar promoções:", err);
			return res.status(500).json({ success: false, error: err.message });
		}

		res.json(rows || []);
	});
});

/* ==========================================================
   🧩 EXCLUIR PROMOÇÃO
========================================================== */
router.delete("/promocao/:id_promocao", (req, res) => {
	const { id_promocao } = req.params;

	const sql = `DELETE FROM promocoes_produto WHERE id_promocao = ?`;

	db.query(sql, [id_promocao], (err) => {
		if (err) {
			console.error("❌ Erro ao excluir promoção:", err);
			return res.status(500).json({ success: false, error: err.message });
		}

		res.json({
			success: true,
			message: "Promoção removida com sucesso.",
		});
	});
});

export default router;