/**
 * routes/fidelidade.js
 * ------------------------------------------------------------
 * Rotas do módulo de Fidelidade de Clientes
 *
 * Responsabilidades:
 * - Listar clientes com dados de fidelidade
 * - Atualizar fidelidade manual (override)
 * - Remover override manual
 * - Importar planilha Excel com base de fidelidade
 * - Sincronizar métricas automaticamente a partir do SAP
 *
 * Tabelas utilizadas:
 * - sap_clientes_cache
 * - client_loyalty
 */

import express from "express";
import multer from "multer";
import XLSX from "xlsx";
import db from "../db.js";
import { sapRequest } from "./sapClient.js";

const router = express.Router();
const dbp = db.promise();

/**
 * Multer em memória:
 * - ideal aqui porque vamos só ler o arquivo e processar
 * - sem necessidade de salvar fisicamente no servidor
 */
const upload = multer({
	storage: multer.memoryStorage(),
	limits: {
		fileSize: 10 * 1024 * 1024, // 10 MB
	},
});

/**
 * Converte qualquer valor para número seguro.
 */
function toNumber(value, fallback = 0) {
	if (value === null || value === undefined || value === "") return fallback;

	const normalized = String(value)
		.replace(/\s/g, "")
		.replace(/\./g, "")
		.replace(",", ".");

	const parsed = Number(normalized);
	return Number.isNaN(parsed) ? fallback : parsed;
}

/**
 * Converte valor Excel/JS em data MySQL (YYYY-MM-DD) ou null.
 */
function toMysqlDate(value) {
	if (!value) return null;

	// Se já vier como Date
	if (value instanceof Date && !Number.isNaN(value.getTime())) {
		return value.toISOString().slice(0, 10);
	}

	// Se vier como número serial do Excel
	if (typeof value === "number") {
		const parsed = XLSX.SSF.parse_date_code(value);
		if (!parsed) return null;

		const yyyy = String(parsed.y).padStart(4, "0");
		const mm = String(parsed.m).padStart(2, "0");
		const dd = String(parsed.d).padStart(2, "0");
		return `${yyyy}-${mm}-${dd}`;
	}

	// Se vier como string
	const date = new Date(value);
	if (!Number.isNaN(date.getTime())) {
		return date.toISOString().slice(0, 10);
	}

	return null;
}

/**
 * Normaliza o código SAP.
 */
function normalizeCardCode(value) {
	return String(value || "")
		.trim()
		.toUpperCase();
}

/**
 * Normaliza texto para matching por nome:
 * - remove acento
 * - remove espaços duplicados
 * - trim
 * - uppercase
 */
function normalizeText(value) {
	return String(value || "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.toUpperCase();
}
function normalizeCpfCnpj(value) {
	return String(value || "").replace(/\D/g, "");
}
/**
 * Regra automática de fidelidade
 * Mantida igual ao front para consistência de negócio.
 */
function calculateAutoLoyalty(valorTotal) {
	const total = Number(valorTotal || 0);

	if (total === 0) return 0;
	if (total < 100000) return 0.01;
	if (total < 200000) return 0.02;
	if (total < 500000) return 0.03;
	return 0.04;
}

/**
 * Wrapper simples para chamadas SAP.
 */
async function sapGet(path) {
	try {
		return await sapRequest(path);
	} catch (e) {
		console.error("❌ [fidelidade] ERRO SAP:", {
			path,
			message: e?.message,
			statusCode: e?.statusCode,
			details:
				typeof e?.details === "string" ? e.details.slice(0, 500) : e?.details,
		});
		throw e;
	}
}

/**
 * Diferença em dias entre duas datas YYYY-MM-DD
 */
function diffDays(dateA, dateB) {
	if (!dateA || !dateB) return null;

	const a = new Date(`${dateA}T00:00:00Z`);
	const b = new Date(`${dateB}T00:00:00Z`);

	if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;

	const ms = Math.abs(b.getTime() - a.getTime());
	return Math.round(ms / (1000 * 60 * 60 * 24));
}

/**
 * Normaliza data vinda do SAP para YYYY-MM-DD
 */
function normalizeSapDate(value) {
	if (!value) return null;

	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return null;

	return date.toISOString().slice(0, 10);
}

/**
 * Carrega os clientes do cache SAP e monta dois índices:
 * - byCode: busca exata por card_code
 * - byName: busca por nome normalizado
 *
 * Teoria aplicada:
 * Como a planilha veio de uma base antiga, o código pode ter mudado.
 * Então usamos o nome como fallback controlado.
 */
async function loadSapClientsIndex() {
	const [rows] = await dbp.query(`
    SELECT card_code, card_name
    FROM sap_clientes_cache
  `);

	const byCode = new Map();
	const byName = new Map();

	for (const row of rows) {
		const cardCode = normalizeCardCode(row.card_code);
		const cardName = String(row.card_name || "").trim();
		const normalizedName = normalizeText(cardName);

		if (cardCode) {
			byCode.set(cardCode, {
				card_code: cardCode,
				card_name: cardName,
			});
		}

		if (normalizedName) {
			if (!byName.has(normalizedName)) {
				byName.set(normalizedName, []);
			}

			byName.get(normalizedName).push({
				card_code: cardCode,
				card_name: cardName,
			});
		}
	}

	return { byCode, byName };
}

/**
 * Carrega os card_codes válidos já existentes no cache SAP.
 */
async function loadValidSapCardCodes() {
	const [rows] = await dbp.query(`
    SELECT card_code
    FROM sap_clientes_cache
  `);

	return new Set(
		rows.map((r) =>
			String(r.card_code || "")
				.trim()
				.toUpperCase(),
		),
	);
}

/**
 * Resolve a conciliação entre a linha da planilha e o cliente atual.
 *
 * Ordem:
 * 1. tenta pelo código
 * 2. se não achar, tenta pelo nome
 * 3. se achar mais de um por nome, marca como ambíguo
 */
function resolveClientMatch({ planilhaCardCode, planilhaCardName, sapIndex }) {
	const normalizedCode = normalizeCardCode(planilhaCardCode);
	const normalizedName = normalizeText(planilhaCardName);

	// 1) tenta por código
	if (normalizedCode && sapIndex.byCode.has(normalizedCode)) {
		return {
			ok: true,
			matchType: "code",
			client: sapIndex.byCode.get(normalizedCode),
		};
	}

	// 2) tenta por nome
	if (normalizedName && sapIndex.byName.has(normalizedName)) {
		const matches = sapIndex.byName.get(normalizedName) || [];

		if (matches.length === 1) {
			return {
				ok: true,
				matchType: "name",
				client: matches[0],
			};
		}

		if (matches.length > 1) {
			return {
				ok: false,
				reason: "Nome ambíguo em sap_clientes_cache",
				matchType: "ambiguous_name",
				matches,
			};
		}
	}

	return {
		ok: false,
		reason: "Cliente não encontrado por código nem por nome",
		matchType: "not_found",
	};
}

/**
 * Faz upsert dos resultados calculados no client_loyalty
 * sem tocar no override_percentage.
 */
async function upsertLoyaltyMetrics(rows) {
	if (!rows.length) return;

	const sql = `
    INSERT INTO client_loyalty (
      card_code,
      qtd_notas,
      penultima_nota,
      ultima_nota,
      dias_entre_notas,
      valor_total,
      ticket_medio,
      loyalty_percentage,
      updated_at
    )
    VALUES ${rows.map(() => "(?,?,?,?,?,?,?,?,NOW())").join(",")}
    ON DUPLICATE KEY UPDATE
      qtd_notas = VALUES(qtd_notas),
      penultima_nota = VALUES(penultima_nota),
      ultima_nota = VALUES(ultima_nota),
      dias_entre_notas = VALUES(dias_entre_notas),
      valor_total = VALUES(valor_total),
      ticket_medio = VALUES(ticket_medio),
      loyalty_percentage = VALUES(loyalty_percentage),
      updated_at = NOW()
  `;

	const params = rows.flatMap((r) => [
		r.card_code,
		r.qtd_notas,
		r.penultima_nota,
		r.ultima_nota,
		r.dias_entre_notas,
		r.valor_total,
		r.ticket_medio,
		r.loyalty_percentage,
	]);

	await dbp.query(sql, params);
}

/**
 * GET /api/admin/fidelidade/clientes
 */
router.get("/clientes", async (req, res) => {
	try {
		const sql = `
      SELECT
        s.card_code,
        s.card_name,
        COALESCE(cl.qtd_notas, 0) AS qtd_notas,
        cl.penultima_nota,
        cl.ultima_nota,
        cl.dias_entre_notas,
        COALESCE(cl.valor_total, 0) AS valor_total,
        COALESCE(cl.ticket_medio, 0) AS ticket_medio,
        COALESCE(cl.loyalty_percentage, 0) AS loyalty_percentage,
        cl.override_percentage,
        cl.updated_at
      FROM sap_clientes_cache s
      LEFT JOIN client_loyalty cl
        ON cl.card_code = s.card_code
      ORDER BY s.card_name ASC
    `;

		const [rows] = await dbp.query(sql);

		return res.json(rows);
	} catch (error) {
		console.error("Erro ao buscar fidelidade:", error);
		return res.status(500).json({
			error: "Erro ao buscar clientes de fidelidade",
		});
	}
});

/**
 * POST /api/admin/fidelidade/import
 *
 * Recebe uma planilha Excel e atualiza a tabela client_loyalty.
 *
 * Colunas esperadas:
 * A -> Código do Cliente
 * B -> Nome do Cliente
 * C -> Qtd Notas Emitidas
 * D -> Penúltima Nota Emitida
 * E -> Última Nota Emitida
 * F -> Dias entre Última e Penúltima
 * G -> Valor Total
 * H -> Ticket Médio
 * I -> Fidelidade (opcional)
 *
 * Observação importante:
 * - A planilha pode vir de uma base antiga
 * - então o match tenta por código e/ou nome
 * - ao salvar, sempre usa o card_code ATUAL do sap_clientes_cache
 */
router.post("/import", upload.single("file"), async (req, res) => {
	try {
		if (!req.file) {
			return res.status(400).json({
				error: "Arquivo não enviado. Use o campo 'file'.",
			});
		}

		const workbook = XLSX.read(req.file.buffer, {
			type: "buffer",
			cellDates: true,
		});

		const preferredSheetName = "BASE DE CLIENTES FIDELIDADE";
		const sheetName = workbook.SheetNames.includes(preferredSheetName)
			? preferredSheetName
			: workbook.SheetNames[0];

		const worksheet = workbook.Sheets[sheetName];

		if (!worksheet) {
			return res.status(400).json({
				error: "Não foi possível localizar a aba da planilha.",
			});
		}

		const rows = XLSX.utils.sheet_to_json(worksheet, {
			header: 1,
			defval: null,
			raw: true,
		});

		if (!Array.isArray(rows) || rows.length <= 1) {
			return res.status(400).json({
				error: "A planilha está vazia ou não possui dados válidos.",
			});
		}

		const sapIndex = await loadSapClientsIndex();

		let imported = 0;
		let skipped = 0;
		let matchedByCode = 0;
		let matchedByName = 0;

		const skippedRows = [];
		const payload = [];

		// começa da linha 2 da planilha (índice 1), pois a linha 1 é cabeçalho
		for (let i = 1; i < rows.length; i++) {
			const row = rows[i];

			const planilhaCardCode = normalizeCardCode(row[0]);
			const planilhaCardName = String(row[1] || "").trim();

			if (!planilhaCardCode && !planilhaCardName) {
				skipped++;
				skippedRows.push({
					row: i + 1,
					reason: "Linha sem código e sem nome do cliente",
				});
				continue;
			}

			const match = resolveClientMatch({
				planilhaCardCode,
				planilhaCardName,
				sapIndex,
			});

			if (!match.ok) {
				skipped++;
				skippedRows.push({
					row: i + 1,
					card_code_planilha: planilhaCardCode || null,
					card_name_planilha: planilhaCardName || null,
					reason: match.reason,
					matches:
						match.matchType === "ambiguous_name"
							? match.matches?.map((m) => ({
									card_code: m.card_code,
									card_name: m.card_name,
								}))
							: undefined,
				});
				continue;
			}

			const resolvedClient = match.client;
			const resolvedCardCode = resolvedClient.card_code;

			if (match.matchType === "code") matchedByCode++;
			if (match.matchType === "name") matchedByName++;

			const qtdNotas = toNumber(row[2], 0);
			const penultimaNota = toMysqlDate(row[3]);
			const ultimaNota = toMysqlDate(row[4]);
			const diasEntreNotas =
				row[5] === null || row[5] === undefined || row[5] === ""
					? null
					: toNumber(row[5], 0);

			const valorTotal = toNumber(row[6], 0);
			const ticketMedio = toNumber(row[7], 0);

			let loyaltyPercentage;
			if (row[8] !== null && row[8] !== undefined && row[8] !== "") {
				loyaltyPercentage = Number(
					String(row[8]).replace("%", "").replace(",", "."),
				);

				if (!Number.isNaN(loyaltyPercentage) && loyaltyPercentage > 1) {
					loyaltyPercentage = loyaltyPercentage / 100;
				}

				if (Number.isNaN(loyaltyPercentage)) {
					loyaltyPercentage = calculateAutoLoyalty(valorTotal);
				}
			} else {
				loyaltyPercentage = calculateAutoLoyalty(valorTotal);
			}

			payload.push([
				resolvedCardCode,
				qtdNotas,
				penultimaNota,
				ultimaNota,
				diasEntreNotas,
				valorTotal,
				ticketMedio,
				loyaltyPercentage,
			]);

			imported++;
		}

		if (!payload.length) {
			return res.status(400).json({
				error: "Nenhuma linha válida encontrada para importação.",
				imported: 0,
				skipped,
				matchedByCode,
				matchedByName,
				skippedRows,
			});
		}

		const sql = `
      INSERT INTO client_loyalty (
        card_code,
        qtd_notas,
        penultima_nota,
        ultima_nota,
        dias_entre_notas,
        valor_total,
        ticket_medio,
        loyalty_percentage,
        updated_at
      )
      VALUES ${payload.map(() => "(?,?,?,?,?,?,?,?,NOW())").join(",")}
      ON DUPLICATE KEY UPDATE
        qtd_notas = VALUES(qtd_notas),
        penultima_nota = VALUES(penultima_nota),
        ultima_nota = VALUES(ultima_nota),
        dias_entre_notas = VALUES(dias_entre_notas),
        valor_total = VALUES(valor_total),
        ticket_medio = VALUES(ticket_medio),
        loyalty_percentage = VALUES(loyalty_percentage),
        updated_at = NOW()
    `;

		const params = payload.flat();

		await dbp.query(sql, params);

		return res.json({
			success: true,
			message: `Importação concluída com sucesso. ${imported} cliente(s) processado(s).`,
			sheet: sheetName,
			imported,
			skipped,
			matchedByCode,
			matchedByName,
			skippedRows: skippedRows.slice(0, 20),
		});
	} catch (error) {
		console.error("Erro ao importar planilha de fidelidade:", error);
		return res.status(500).json({
			error: "Erro ao importar planilha de fidelidade",
			details: error?.message || null,
		});
	}
});

/**
 * POST /api/admin/fidelidade/sync-sap
 *
 * Sincroniza métricas de fidelidade a partir das A/R Invoices do SAP.
 *
 * Body opcional:
 * {
 *   "pageSize": 200,
 *   "yearsBack": 5
 * }
 *
 * Observações:
 * - Fonte: /Invoices
 * - Considera apenas documentos não cancelados
 * - Atualiza apenas clientes existentes em sap_clientes_cache
 * - NÃO sobrescreve override_percentage
 */
router.post("/sync-sap", async (req, res) => {
	try {
		const pageSize = Math.min(Number(req.body?.pageSize ?? 200) || 200, 500);
		const yearsBack = Math.min(Number(req.body?.yearsBack ?? 5) || 5, 20);

		const validCardCodes = await loadValidSapCardCodes();

		const fromDate = new Date();
		fromDate.setUTCFullYear(fromDate.getUTCFullYear() - yearsBack);
		const fromDateStr = fromDate.toISOString().slice(0, 10);

		console.log("🧩 [fidelidade] sync-sap start", {
			pageSize,
			yearsBack,
			fromDate: fromDateStr,
		});

		let skip = 0;
		let fetchedDocs = 0;

		/**
		 * Map<CardCode, { docs: [{ docDate, docTotal }] }>
		 */
		const docsByClient = new Map();

		while (true) {
			const select = ["CardCode", "DocDate", "DocTotal", "Cancelled"].join(",");

			const filter = encodeURIComponent(
				`Cancelled eq 'tNO' and DocDate ge '${fromDateStr}'`,
			);

			const endpoint =
				`/Invoices?$select=${select}` +
				`&$filter=${filter}` +
				`&$top=${pageSize}&$skip=${skip}`;

			const data = await sapGet(endpoint);
			const list = Array.isArray(data?.value) ? data.value : [];

			if (!list.length) break;

			fetchedDocs += list.length;

			for (const doc of list) {
				const cardCode = normalizeCardCode(doc.CardCode);

				if (!cardCode) continue;
				if (!validCardCodes.has(cardCode)) continue;

				const docDate = normalizeSapDate(doc.DocDate);
				const docTotal = Number(doc.DocTotal || 0);

				if (!docDate) continue;

				if (!docsByClient.has(cardCode)) {
					docsByClient.set(cardCode, { docs: [] });
				}

				docsByClient.get(cardCode).docs.push({
					docDate,
					docTotal,
				});
			}

			// importante: avança pela quantidade real retornada pelo SAP
			skip += list.length;
		}

		const loyaltyRows = [];

		for (const [cardCode, bucket] of docsByClient.entries()) {
			const docs = (bucket.docs || []).sort((a, b) =>
				String(a.docDate).localeCompare(String(b.docDate)),
			);

			const qtdNotas = docs.length;
			const ultimaNota = qtdNotas >= 1 ? docs[qtdNotas - 1].docDate : null;
			const penultimaNota = qtdNotas >= 2 ? docs[qtdNotas - 2].docDate : null;
			const diasEntreNotas =
				ultimaNota && penultimaNota
					? diffDays(penultimaNota, ultimaNota)
					: null;

			const valorTotal = docs.reduce(
				(acc, d) => acc + Number(d.docTotal || 0),
				0,
			);
			const ticketMedio = qtdNotas > 0 ? valorTotal / qtdNotas : 0;
			const loyaltyPercentage = calculateAutoLoyalty(valorTotal);

			loyaltyRows.push({
				card_code: cardCode,
				qtd_notas: qtdNotas,
				penultima_nota: penultimaNota,
				ultima_nota: ultimaNota,
				dias_entre_notas: diasEntreNotas,
				valor_total: Number(valorTotal.toFixed(2)),
				ticket_medio: Number(ticketMedio.toFixed(2)),
				loyalty_percentage: loyaltyPercentage,
			});
		}

		await upsertLoyaltyMetrics(loyaltyRows);

		console.log("✅ [fidelidade] sync-sap end", {
			fetchedDocs,
			clientesCalculados: loyaltyRows.length,
		});

		return res.json({
			success: true,
			message: "Sincronização SAP de fidelidade concluída com sucesso.",
			fromDate: fromDateStr,
			fetched_docs: fetchedDocs,
			clientes_calculados: loyaltyRows.length,
		});
	} catch (error) {
		console.error("❌ POST /api/admin/fidelidade/sync-sap:", error);
		return res.status(500).json({
			error: "Erro ao sincronizar fidelidade a partir do SAP.",
			details: error?.details || error?.message || null,
		});
	}
});
/**
 * GET /api/admin/fidelidade/lookup-client
 *
 * Busca um cliente no cache SAP por CPF/CNPJ.
 *
 * Query params:
 * - cpf_cnpj=00000000000000
 *
 * Retorno:
 * {
 *   success: true,
 *   found: true,
 *   client: {
 *     card_code,
 *     card_name,
 *     cpf_cnpj,
 *     phone1,
 *     phone2,
 *     email
 *   }
 * }
 */
router.get("/lookup-client", async (req, res) => {
	try {
		const cpfCnpj = normalizeCpfCnpj(req.query.cpf_cnpj);

		if (!cpfCnpj) {
			return res.status(400).json({
				error: "cpf_cnpj é obrigatório.",
			});
		}

		const [rows] = await dbp.query(
			`
			SELECT
				card_code,
				card_name,
				cpf_cnpj,
				phone1,
				phone2,
				email
			FROM sap_clientes_cache
			WHERE REPLACE(REPLACE(REPLACE(cpf_cnpj, '.', ''), '/', ''), '-', '') = ?
			LIMIT 1
			`,
			[cpfCnpj],
		);

		if (!rows.length) {
			return res.json({
				success: true,
				found: false,
				client: null,
			});
		}

		return res.json({
			success: true,
			found: true,
			client: rows[0],
		});
	} catch (error) {
		console.error("Erro ao buscar cliente por CPF/CNPJ:", error);
		return res.status(500).json({
			error: "Erro ao buscar cliente no cache SAP.",
		});
	}
});
/**
 * PUT /api/admin/fidelidade/:cardCode
 */
router.put("/:cardCode", async (req, res) => {
	try {
		const { cardCode } = req.params;
		const { override_percentage } = req.body;

		if (override_percentage === undefined || override_percentage === null) {
			return res.status(400).json({
				error: "override_percentage é obrigatório",
			});
		}

		const value = Number(override_percentage);

		if (Number.isNaN(value) || value < 0 || value > 0.04) {
			return res.status(400).json({
				error: "Valor inválido. Deve estar entre 0 e 0.04",
			});
		}

		const sql = `
      INSERT INTO client_loyalty (card_code, override_percentage, updated_at)
      VALUES (?, ?, NOW())
      ON DUPLICATE KEY UPDATE
        override_percentage = VALUES(override_percentage),
        updated_at = NOW()
    `;

		await dbp.query(sql, [cardCode, value]);

		return res.json({
			success: true,
			message: "Fidelidade atualizada com sucesso",
		});
	} catch (error) {
		console.error("Erro ao atualizar fidelidade:", error);
		return res.status(500).json({
			error: "Erro ao atualizar fidelidade",
		});
	}
});

/**
 * DELETE /api/admin/fidelidade/:cardCode/override
 */
router.delete("/:cardCode/override", async (req, res) => {
	try {
		const { cardCode } = req.params;

		const sql = `
      UPDATE client_loyalty
      SET override_percentage = NULL,
          updated_at = NOW()
      WHERE card_code = ?
    `;

		await dbp.query(sql, [cardCode]);

		return res.json({
			success: true,
			message: "Override removido",
		});
	} catch (error) {
		console.error("Erro ao remover override:", error);
		return res.status(500).json({
			error: "Erro ao remover override",
		});
	}
});

export default router;
