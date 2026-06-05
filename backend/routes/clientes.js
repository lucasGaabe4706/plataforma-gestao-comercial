/**
 * clientes.js
 * ------------------------------------------------------------
 * Objetivo:
 * - Disponibilizar rotas relacionadas ao cadastro/consulta de clientes
 * - Buscar cliente por CPF/CNPJ para preenchimento automático no front
 *
 * Regra principal:
 * - A busca é feita pelo campo cpf_cnpj_normalizado
 * - O documento recebido pela rota é sanitizado antes da consulta
 */

import express from "express";
import { dbPromise } from "../db.js";

const router = express.Router();

/**
 * Remove qualquer caractere que não seja número.
 * Exemplo:
 * - 12.345.678/0001-99 -> 12345678000199
 * - 123.456.789-00 -> 12345678900
 */
function normalizarDocumento(valor) {
	return String(valor || "").replace(/\D/g, "");
}

/**
 * Verifica se o documento tem tamanho válido para CPF ou CNPJ.
 * CPF = 11 dígitos
 * CNPJ = 14 dígitos
 */
function documentoTemTamanhoValido(documento) {
	return documento.length === 11 || documento.length === 14;
}

/**
 * GET /api/clientes/documento/:documento
 * Busca cliente por CPF/CNPJ
 */
router.get("/documento/:documento", async (req, res) => {
	try {
		const documentoRecebido = req.params.documento || "";
		const documentoNormalizado = normalizarDocumento(documentoRecebido);

		if (!documentoTemTamanhoValido(documentoNormalizado)) {
			return res.status(400).json({
				ok: false,
				error: "Documento inválido. Informe um CPF ou CNPJ válido.",
			});
		}

		const sql = `
			SELECT
				id_cliente,
				cpf_cnpj,
				cpf_cnpj_normalizado,
				nome,
				email,
				telefone,
				cep,
				logradouro,
				numero,
				complemento,
				bairro,
				cidade,
				uf,
				criado_em,
				atualizado_em
			FROM clientes
			WHERE cpf_cnpj_normalizado = ?
			LIMIT 1
		`;

		const [rows] = await dbPromise.query(sql, [documentoNormalizado]);

		if (!rows || rows.length === 0) {
			return res.status(200).json({
				ok: true,
				found: false,
				cliente: null,
			});
		}

		return res.status(200).json({
			ok: true,
			found: true,
			cliente: rows[0],
		});
	} catch (error) {
		console.error("Erro ao buscar cliente por documento:", error);

		return res.status(500).json({
			ok: false,
			error: "Erro ao buscar cliente por documento.",
			details: error.message,
		});
	}
});

export default router;