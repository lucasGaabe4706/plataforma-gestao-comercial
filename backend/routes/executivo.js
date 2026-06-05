// backend/routes/executivo.js
/**
 * Módulo Executivo AR70OS
 * ------------------------------------------------------------
 * Objetivo:
 * - Servir dados do Dashboard Executivo
 * - Sincronizar faturamento SAP LATAM/APAC via Service Layer
 * - Persistir extrações no banco local
 * - Dashboard lê os KPIs consolidados do banco local
 */

import express from "express";
import { verifyToken } from "./auth.js";
import { checkModulePermission } from "../middleware/checkModulePermission.js";
import db from "../db.js";
import { executiveSyncState, enqueueExecutiveSync } from "../services/executiveSyncQueue.js";

import { extrairFaturamentoExecutivo } from "../services/sapExecutiveFaturamentoService.js";
import { extrairContasReceberExecutivo } from "../services/sapExecutiveContasReceberService.js";
import { extrairContasPagarExecutivo } from "../services/sapExecutiveContasPagarService.js";
import { resolverFiltroEmpresa, resolverEmpresaParaSync } from "../services/executivoFilialConfig.js";
import { extrairSaldoBancarioExecutivo } from "../services/sapExecutiveSaldoBancarioService.js";
import { extrairEstoqueExecutivo } from "../services/sapExecutiveEstoqueService.js";
import { getCotacaoUSDHoje, getCotacoesHoje } from "../services/cotacaoService.js";
import { sapRequest } from "./sapClient.js";
import { getConciliado, setConciliado } from "../services/conciliacaoService.js";
import { extrairGeracaoCaixaExecutivo } from "../services/sapExecutiveGeracaoCaixaService.js";
import { syncPvs } from "../services/executivoPvsService.js";
import {
	limparSaldoBancarioEmpresa,
	inserirSaldoBancario,
	buscarKpisSaldoBancario,
	buscarDetalhamentoSaldoBancario,
} from "../services/executivoSaldoBancarioRepository.js";

import {
	limparEstoqueEmpresa,
	inserirEstoque,
	buscarKpisEstoque,
	buscarTopSkus,
	buscarDetalhamentoEstoque,
} from "../services/executivoEstoqueRepository.js";

import {
	limparGeracaoCaixaPeriodo,
	inserirGeracaoCaixa,
	buscarKpisGeracaoCaixa,
	buscarDetalhamentoGeracaoCaixa,
} from "../services/executivoGeracaoCaixaRepository.js";

import {
	buscarKpisFaturamento,
	buscarReceitaMensal,
	buscarUltimaAtualizacaoExecutivo,
	buscarDetalhamentoReceita,
	criarSyncRun,
	finalizarSyncRunErro,
	finalizarSyncRunSucesso,
	inserirLinhasFaturamento,
	limparFaturamentoPeriodo,
} from "../services/executivoFaturamentoRepository.js";

import {
	limparContasReceberEmpresa,
	inserirContasReceber,
	buscarKpisContasReceber,
	buscarAgingContasReceber,
	buscarArFluxoSemanal,
	buscarDetalhamentoContasReceber,
} from "../services/executivoContasReceberRepository.js";

import {
	limparContasPagarEmpresa,
	inserirContasPagar,
	buscarKpisContasPagar,
	buscarAgingContasPagar,
	buscarApFluxoSemanal,
	buscarDetalhamentoContasPagar,
} from "../services/executivoContasPagarRepository.js";

const router = express.Router();

function getPeriodoAnterior(dataInicio, dataFim) {
	const inicio = new Date(dataInicio + "T00:00:00Z");
	const fim    = new Date(dataFim    + "T00:00:00Z");
	const duracaoMs = fim.getTime() - inicio.getTime();

	const fimAnt    = new Date(inicio.getTime() - 86400000);
	const inicioAnt = new Date(fimAnt.getTime()  - duracaoMs);

	return {
		dataInicio: inicioAnt.toISOString().split("T")[0],
		dataFim:    fimAnt.toISOString().split("T")[0],
	};
}

function calcVariation(current, previous) {
	const curr = Number(current ?? 0);
	const prev = Number(previous ?? 0);
	if (prev === 0) return 0;
	return ((curr - prev) / Math.abs(prev)) * 100;
}

function getPeriodoMesAtual() {
	const hoje = new Date();
	const primeiroDia = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

	return {
		dataInicio: primeiroDia.toISOString().split("T")[0],
		dataFim: hoje.toISOString().split("T")[0],
	};
}

// Converte saldos multi-moeda para BRL usando cotações do dia
async function calcularTotalSaldoBRL(rows) {
  if (!rows.length) return 0;
  const moedas = [...new Set(rows.map((r) => r.moeda).filter((m) => m && m !== "BRL"))];
  const cotacoes = moedas.length > 0 ? await getCotacoesHoje(moedas) : {};
  cotacoes["BRL"] = 1;
  return rows.reduce((sum, r) => sum + Number(r.totalSaldo) * (cotacoes[r.moeda] ?? 1), 0);
}

/**
 * GET /api/executivo/dashboard
 */
router.get(
	"/dashboard",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "CONSOLIDADO";
			const ambiente  = req.query.ambiente  || "PRD";

			const periodoPadrao = getPeriodoMesAtual();
			const dataInicio = req.query.dataInicio || periodoPadrao.dataInicio;
			const dataFim    = req.query.dataFim    || periodoPadrao.dataFim;
			const prev       = getPeriodoAnterior(dataInicio, dataFim);

			let kpis, variacoes, ultimaAtualizacao;

			if (empresaId === "CONSOLIDADO") {
				// Busca LATAM e APAC separadamente e converte APAC para BRL
				const [
					fatLatam, arLatam, apLatam, saldoLatam, estLatam, caixaLatam, uaLatam, fatLatamPrev, caixaLatamPrev,
					fatApac,  arApac,  apApac,  saldoApac,            caixaApac,  uaApac,  fatApacPrev,  caixaApacPrev,
					cotacoes,
				] = await Promise.all([
					buscarKpisFaturamento({ empresaId: "LATAM", ambiente, dataInicio, dataFim }),
					buscarKpisContasReceber({ empresaId: "LATAM", ambiente, dataInicio, dataFim }),
					buscarKpisContasPagar({ empresaId: "LATAM", ambiente, dataInicio, dataFim }),
					buscarKpisSaldoBancario({ empresaId: "LATAM", ambiente }),
					buscarKpisEstoque({ empresaId: "LATAM", ambiente }),
					buscarKpisGeracaoCaixa({ empresaId: "LATAM", ambiente, dataInicio, dataFim }),
					buscarUltimaAtualizacaoExecutivo({ empresaId: "LATAM", ambiente }),
					buscarKpisFaturamento({ empresaId: "LATAM", ambiente, dataInicio: prev.dataInicio, dataFim: prev.dataFim }),
					buscarKpisGeracaoCaixa({ empresaId: "LATAM", ambiente, dataInicio: prev.dataInicio, dataFim: prev.dataFim }),
					buscarKpisFaturamento({ empresaId: "APAC", ambiente, dataInicio, dataFim }),
					buscarKpisContasReceber({ empresaId: "APAC", ambiente, dataInicio, dataFim }),
					buscarKpisContasPagar({ empresaId: "APAC", ambiente, dataInicio, dataFim }),
					buscarKpisSaldoBancario({ empresaId: "APAC", ambiente }),
					buscarKpisGeracaoCaixa({ empresaId: "APAC", ambiente, dataInicio, dataFim }),
					buscarUltimaAtualizacaoExecutivo({ empresaId: "APAC", ambiente }),
					buscarKpisFaturamento({ empresaId: "APAC", ambiente, dataInicio: prev.dataInicio, dataFim: prev.dataFim }),
					buscarKpisGeracaoCaixa({ empresaId: "APAC", ambiente, dataInicio: prev.dataInicio, dataFim: prev.dataFim }),
					getCotacoesHoje(["USD"]),
				]);

				const fx = cotacoes.USD ?? 1;

				const receitaBRL    = Number(fatLatam.receita ?? 0) + Number(fatApac.receita ?? 0) * fx;
				const cmvBRL        = Number(fatLatam.cmv ?? 0)     + Number(fatApac.cmv ?? 0)     * fx;
				const margemBRL     = Number(fatLatam.margemContribuicao ?? 0) + Number(fatApac.margemContribuicao ?? 0) * fx;
				const margemPct     = receitaBRL > 0 ? (margemBRL / receitaBRL) * 100 : 0;

				const receitaPrevBRL = Number(fatLatamPrev.receita ?? 0) + Number(fatApacPrev.receita ?? 0) * fx;
				const cmvPrevBRL     = Number(fatLatamPrev.cmv ?? 0)     + Number(fatApacPrev.cmv ?? 0)     * fx;
				const margemPrevBRL  = Number(fatLatamPrev.margemContribuicao ?? 0) + Number(fatApacPrev.margemContribuicao ?? 0) * fx;
				const caixaBRL       = Number(caixaLatam.geracaoCaixa ?? 0) + Number(caixaApac.geracaoCaixa ?? 0) * fx;
				const caixaPrevBRL   = Number(caixaLatamPrev.geracaoCaixa ?? 0) + Number(caixaApacPrev.geracaoCaixa ?? 0) * fx;

				ultimaAtualizacao = uaLatam || uaApac;

				kpis = {
					receita:                     receitaBRL,
					cmv:                         cmvBRL,
					margemContribuicao:           margemBRL,
					margemContribuicaoPercentual: margemPct,
					contasReceber:               Number(arLatam.totalEmAberto ?? 0) + Number(arApac.totalEmAberto ?? 0) * fx,
					contasPagar:                 Number(apLatam.totalEmAberto ?? 0) + Number(apApac.totalEmAberto ?? 0) * fx,
					saldoBancario:               (await calcularTotalSaldoBRL(saldoLatam)) + (await calcularTotalSaldoBRL(saldoApac)),
					estoque:                     Number(estLatam.totalEstoque ?? 0),
					geracaoCaixa:                caixaBRL,
				};

				variacoes = {
					receita:   calcVariation(receitaBRL,  receitaPrevBRL),
					cmv:       calcVariation(cmvBRL,      cmvPrevBRL),
					margemRS:  calcVariation(margemBRL,   margemPrevBRL),
					margemPct: margemPct - (receitaPrevBRL > 0 ? (margemPrevBRL / receitaPrevBRL) * 100 : 0),
					caixa:     calcVariation(caixaBRL,    caixaPrevBRL),
				};

			} else {
				const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

				const [
					kpisFaturamento,
					kpisContasReceber,
					kpisContasPagar,
					kpisSaldo,
					kpisEstoque,
					kpisGeracaoCaixa,
					ua,
					kpisFaturamentoPrev,
					kpisGeracaoCaixaPrev,
				] = await Promise.all([
					buscarKpisFaturamento({ empresaId: empresaDb, ambiente, dataInicio, dataFim, filial }),
					buscarKpisContasReceber({ empresaId: empresaDb, ambiente, filial, dataInicio, dataFim }),
					buscarKpisContasPagar({ empresaId: empresaDb, ambiente, filial, dataInicio, dataFim }),
					buscarKpisSaldoBancario({ empresaId: empresaDb, ambiente, filial }),
					buscarKpisEstoque({ empresaId: empresaDb, ambiente, filial }),
					buscarKpisGeracaoCaixa({ empresaId: empresaDb, ambiente, dataInicio, dataFim, filial }),
					buscarUltimaAtualizacaoExecutivo({ empresaId: empresaDb ?? "LATAM", ambiente }),
					buscarKpisFaturamento({ empresaId: empresaDb, ambiente, dataInicio: prev.dataInicio, dataFim: prev.dataFim, filial }),
					buscarKpisGeracaoCaixa({ empresaId: empresaDb, ambiente, dataInicio: prev.dataInicio, dataFim: prev.dataFim, filial }),
				]);

				ultimaAtualizacao = ua;

				kpis = {
					receita:                     Number(kpisFaturamento.receita ?? 0),
					cmv:                         Number(kpisFaturamento.cmv ?? 0),
					margemContribuicao:           Number(kpisFaturamento.margemContribuicao ?? 0),
					margemContribuicaoPercentual: Number(kpisFaturamento.margemContribuicaoPercentual ?? 0),
					contasReceber:               Number(kpisContasReceber.totalEmAberto ?? 0),
					contasPagar:                 Number(kpisContasPagar.totalEmAberto ?? 0),
					saldoBancario:               await calcularTotalSaldoBRL(kpisSaldo),
					estoque:                     Number(kpisEstoque.totalEstoque ?? 0),
					geracaoCaixa:                Number(kpisGeracaoCaixa.geracaoCaixa ?? 0),
				};

				variacoes = {
					receita:   calcVariation(kpisFaturamento.receita,                    kpisFaturamentoPrev.receita),
					cmv:       calcVariation(kpisFaturamento.cmv,                        kpisFaturamentoPrev.cmv),
					margemRS:  calcVariation(kpisFaturamento.margemContribuicao,         kpisFaturamentoPrev.margemContribuicao),
					margemPct: Number(kpisFaturamento.margemContribuicaoPercentual ?? 0) - Number(kpisFaturamentoPrev.margemContribuicaoPercentual ?? 0),
					caixa:     calcVariation(kpisGeracaoCaixa.geracaoCaixa,              kpisGeracaoCaixaPrev.geracaoCaixa),
				};
			}

			return res.json({
				success: true,
				data: {
					ultimaAtualizacao: ultimaAtualizacao || new Date().toISOString(),
					fonte: "sap",
					ambiente,
					empresaId,
					periodo: { dataInicio, dataFim },
					periodoPrev: prev,
					empresas: ["LATAM", "APAC"],
					kpis,
					variacoes,
					observacao: "Dados reais de faturamento e contas a receber SAP via Service Layer.",
				},
			});
		} catch (error) {
			console.error("[executivo/dashboard] Erro:", error);

			return res.status(500).json({
				success: false,
				message: "Erro ao carregar dashboard executivo.",
				error: error.message,
			});
		}
	}
);

/**
 * POST /api/executivo/sync/faturamento
 * ------------------------------------------------------------
 * Body:
 * {
 *   "empresaId": "LATAM",
 *   "ambiente": "PRD",
 *   "dataInicio": "2026-01-01",
 *   "dataFim": "2026-05-01"
 * }
 */
router.post(
	"/sync/faturamento",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		let idRun = null;

		try {
			const { empresaId: empresaIdRaw, ambiente = "HML", dataInicio, dataFim } = req.body;

			if (!empresaIdRaw || !dataInicio || !dataFim) {
				return res.status(400).json({
					success: false,
					message: "Parâmetros obrigatórios: empresaId, dataInicio, dataFim",
				});
			}

			const empresaId = resolverEmpresaParaSync(empresaIdRaw);

			console.log("[executivo/sync] Iniciando faturamento:", {
				empresaId,
				ambiente,
				dataInicio,
				dataFim,
			});

			idRun = await criarSyncRun({
				empresaId,
				ambiente,
				rotina: "faturamento",
				dataInicio,
				dataFim,
			});

			const resultado = await extrairFaturamentoExecutivo({
				empresaId,
				ambiente,
				dataInicio,
				dataFim,
			});

			await limparFaturamentoPeriodo({
				empresaId,
				ambiente,
				dataInicio,
				dataFim,
			});

			const linhasInseridas = await inserirLinhasFaturamento({
				idRun,
				ambiente,
				linhas: resultado.linhas,
			});

			await finalizarSyncRunSucesso({
				idRun,
				totalPaginas: resultado.totalPaginas,
				totalDocumentos: resultado.totalDocumentos,
				totalLinhas: linhasInseridas,
			});

			console.log("[executivo/sync] Finalizado:", {
				idRun,
				empresaId,
				ambiente,
				totalPaginas: resultado.totalPaginas,
				totalDocumentos: resultado.totalDocumentos,
				linhasInseridas,
			});

			return res.json({
				success: true,
				data: {
					...resultado,
					idRun,
					linhasInseridas,
					linhas: [],
				},
			});
		} catch (error) {
			console.error("[executivo/sync/faturamento] Erro:", error);

			if (idRun) {
				await finalizarSyncRunErro({
					idRun,
					mensagemErro: error.message,
				});
			}

			return res.status(500).json({
				success: false,
				message: "Erro ao sincronizar faturamento executivo.",
				error: error.message,
			});
		}
	}
);
/**
 * GET /api/executivo/faturamento/detalhamento
 */
router.get(
	"/faturamento/detalhamento",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente = req.query.ambiente || "PRD";

			const periodoPadrao = getPeriodoMesAtual();

			const dataInicio = req.query.dataInicio || periodoPadrao.dataInicio;
			const dataFim    = req.query.dataFim    || periodoPadrao.dataFim;
			const limit = Number(req.query.limit || 500);

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const linhas = await buscarDetalhamentoReceita({
				empresaId: empresaDb,
				ambiente,
				dataInicio,
				dataFim,
				filial,
				limit,
			});

			return res.json({
				success: true,
				data: {
					totalLinhas: linhas.length,
					linhas,
				},
			});
		} catch (error) {
			console.error(
				"[executivo/faturamento/detalhamento] Erro:",
				error
			);

			return res.status(500).json({
				success: false,
				message: "Erro ao buscar detalhamento da receita.",
				error: error.message,
			});
		}
	}
);
/**
 * POST /api/executivo/sync/contas-receber
 * ------------------------------------------------------------
 * Body:
 * {
 *   "empresaId": "LATAM",
 *   "ambiente": "PRD"
 * }
 */
router.post(
	"/sync/contas-receber",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		let idRun = null;

		try {
			const { empresaId: empresaIdRaw, ambiente = "PRD" } = req.body;

			if (!empresaIdRaw) {
				return res.status(400).json({
					success: false,
					message: "Parâmetro obrigatório: empresaId",
				});
			}

			const empresaId = resolverEmpresaParaSync(empresaIdRaw);

			console.log("[executivo/sync/contas-receber] Iniciando:", { empresaId, ambiente });

			idRun = await criarSyncRun({
				empresaId,
				ambiente,
				rotina: "contas_receber",
				dataInicio: new Date().toISOString().split("T")[0],
				dataFim: new Date().toISOString().split("T")[0],
			});

			const resultado = await extrairContasReceberExecutivo({ empresaId, ambiente });

			await limparContasReceberEmpresa({ empresaId, ambiente });

			const titulosInseridos = await inserirContasReceber({
				titulos: resultado.titulos,
				ambiente,
			});

			await finalizarSyncRunSucesso({
				idRun,
				totalPaginas: resultado.paginas,
				totalDocumentos: resultado.totalDocumentos,
				totalLinhas: titulosInseridos,
			});

			console.log("[executivo/sync/contas-receber] Finalizado:", {
				idRun,
				empresaId,
				ambiente,
				totalDocumentos: resultado.totalDocumentos,
				titulosInseridos,
			});

			return res.json({
				success: true,
				data: {
					idRun,
					empresaId,
					ambiente,
					totalDocumentos: resultado.totalDocumentos,
					titulosInseridos,
				},
			});
		} catch (error) {
			console.error("[executivo/sync/contas-receber] Erro:", error);

			if (idRun) {
				await finalizarSyncRunErro({ idRun, mensagemErro: error.message });
			}

			return res.status(500).json({
				success: false,
				message: "Erro ao sincronizar contas a receber.",
				error: error.message,
			});
		}
	}
);

/**
 * GET /api/executivo/contas-receber/detalhamento
 */
router.get(
	"/contas-receber/detalhamento",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente = req.query.ambiente || "PRD";
			const statusVencimento = req.query.statusVencimento || null;
			const limit = Number(req.query.limit || 500);
			const dataInicio = req.query.dataInicio || null;
			const dataFim    = req.query.dataFim    || null;

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const titulos = await buscarDetalhamentoContasReceber({
				empresaId: empresaDb,
				ambiente,
				filial,
				statusVencimento,
				dataInicio,
				dataFim,
				limit,
			});

			return res.json({
				success: true,
				data: {
					totalTitulos: titulos.length,
					titulos,
				},
			});
		} catch (error) {
			console.error("[executivo/contas-receber/detalhamento] Erro:", error);

			return res.status(500).json({
				success: false,
				message: "Erro ao buscar detalhamento de contas a receber.",
				error: error.message,
			});
		}
	}
);

/**
 * POST /api/executivo/sync/contas-pagar
 */
router.post(
	"/sync/contas-pagar",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		let idRun = null;

		try {
			const { empresaId: empresaIdRaw, ambiente = "PRD" } = req.body;

			if (!empresaIdRaw) {
				return res.status(400).json({
					success: false,
					message: "Parâmetro obrigatório: empresaId",
				});
			}

			const empresaId = resolverEmpresaParaSync(empresaIdRaw);

			console.log("[executivo/sync/contas-pagar] Iniciando:", { empresaId, ambiente });

			idRun = await criarSyncRun({
				empresaId,
				ambiente,
				rotina: "contas_pagar",
				dataInicio: new Date().toISOString().split("T")[0],
				dataFim: new Date().toISOString().split("T")[0],
			});

			const resultado = await extrairContasPagarExecutivo({ empresaId, ambiente });

			await limparContasPagarEmpresa({ empresaId, ambiente });

			const titulosInseridos = await inserirContasPagar({
				titulos: resultado.titulos,
				ambiente,
			});

			await finalizarSyncRunSucesso({
				idRun,
				totalPaginas: resultado.paginas,
				totalDocumentos: resultado.totalDocumentos,
				totalLinhas: titulosInseridos,
			});

			console.log("[executivo/sync/contas-pagar] Finalizado:", {
				idRun,
				empresaId,
				ambiente,
				totalDocumentos: resultado.totalDocumentos,
				titulosInseridos,
			});

			return res.json({
				success: true,
				data: {
					idRun,
					empresaId,
					ambiente,
					totalDocumentos: resultado.totalDocumentos,
					titulosInseridos,
				},
			});
		} catch (error) {
			console.error("[executivo/sync/contas-pagar] Erro:", error);

			if (idRun) {
				await finalizarSyncRunErro({ idRun, mensagemErro: error.message });
			}

			return res.status(500).json({
				success: false,
				message: "Erro ao sincronizar contas a pagar.",
				error: error.message,
			});
		}
	}
);

/**
 * GET /api/executivo/contas-pagar/detalhamento
 */
router.get(
	"/contas-pagar/detalhamento",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente = req.query.ambiente || "PRD";
			const statusVencimento = req.query.statusVencimento || null;
			const limit = Number(req.query.limit || 500);
			const dataInicio = req.query.dataInicio || null;
			const dataFim    = req.query.dataFim    || null;

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const titulos = await buscarDetalhamentoContasPagar({
				empresaId: empresaDb,
				ambiente,
				filial,
				statusVencimento,
				dataInicio,
				dataFim,
				limit,
			});

			return res.json({
				success: true,
				data: {
					totalTitulos: titulos.length,
					titulos,
				},
			});
		} catch (error) {
			console.error("[executivo/contas-pagar/detalhamento] Erro:", error);

			return res.status(500).json({
				success: false,
				message: "Erro ao buscar detalhamento de contas a pagar.",
				error: error.message,
			});
		}
	}
);

/**
 * POST /api/executivo/sync/geracao-caixa
 * Body: { empresaId, ambiente, dataInicio, dataFim }
 */
router.post(
	"/sync/geracao-caixa",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		let idRun = null;

		try {
			const { empresaId: empresaIdRaw, ambiente = "PRD", dataInicio, dataFim } = req.body;

			if (!empresaIdRaw || !dataInicio || !dataFim) {
				return res.status(400).json({
					success: false,
					message: "Parâmetros obrigatórios: empresaId, dataInicio, dataFim",
				});
			}

			const empresaId = resolverEmpresaParaSync(empresaIdRaw);

			console.log("[executivo/sync/geracao-caixa] Iniciando:", { empresaId, ambiente, dataInicio, dataFim });

			idRun = await criarSyncRun({
				empresaId,
				ambiente,
				rotina: "geracao_caixa",
				dataInicio,
				dataFim,
			});

			const resultado = await extrairGeracaoCaixaExecutivo({ empresaId, ambiente, dataInicio, dataFim });

			await limparGeracaoCaixaPeriodo({ empresaId, ambiente, dataInicio, dataFim });

			const linhasInseridas = await inserirGeracaoCaixa({
				idRun,
				linhas: resultado.linhas.map((l) => ({ ...l, empresa_id: empresaId })),
				ambiente,
			});

			await finalizarSyncRunSucesso({
				idRun,
				totalPaginas: 1,
				totalDocumentos: resultado.totalEntradas + resultado.totalSaidas,
				totalLinhas: linhasInseridas,
			});

			console.log("[executivo/sync/geracao-caixa] Finalizado:", {
				idRun, empresaId, ambiente,
				totalEntradas: resultado.totalEntradas,
				totalSaidas: resultado.totalSaidas,
				linhasInseridas,
			});

			return res.json({
				success: true,
				data: {
					idRun,
					empresaId,
					ambiente,
					dataInicio,
					dataFim,
					totalEntradas: resultado.totalEntradas,
					totalSaidas: resultado.totalSaidas,
					linhasInseridas,
				},
			});
		} catch (error) {
			console.error("[executivo/sync/geracao-caixa] Erro:", error);
			if (idRun) await finalizarSyncRunErro({ idRun, mensagemErro: error.message });
			return res.status(500).json({ success: false, message: "Erro ao sincronizar geração de caixa.", error: error.message });
		}
	}
);

/**
 * GET /api/executivo/geracao-caixa/detalhamento
 */
router.get(
	"/geracao-caixa/detalhamento",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente  = req.query.ambiente  || "PRD";
			const limit     = Number(req.query.limit || 500);

			const periodoPadrao = getPeriodoMesAtual();
			const dataInicio = req.query.dataInicio || periodoPadrao.dataInicio;
			const dataFim    = req.query.dataFim    || periodoPadrao.dataFim;

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const linhas = await buscarDetalhamentoGeracaoCaixa({
				empresaId: empresaDb,
				ambiente,
				dataInicio,
				dataFim,
				filial,
				limit,
			});

			return res.json({
				success: true,
				data: { totalLinhas: linhas.length, linhas },
			});
		} catch (error) {
			console.error("[executivo/geracao-caixa/detalhamento] Erro:", error);
			return res.status(500).json({ success: false, message: "Erro ao buscar detalhamento de geração de caixa.", error: error.message });
		}
	}
);

/**
 * POST /api/executivo/sync/estoque
 */
router.post(
	"/sync/estoque",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		let idRun = null;

		try {
			const { empresaId: empresaIdRaw, ambiente = "PRD" } = req.body;

			if (!empresaIdRaw) {
				return res.status(400).json({
					success: false,
					message: "Parâmetro obrigatório: empresaId",
				});
			}

			const empresaId = resolverEmpresaParaSync(empresaIdRaw);

			if (empresaId === "APAC") {
				return res.json({
					success: true,
					data: { idRun: null, empresaId, ambiente, totalItens: 0, linhasInseridas: 0 },
					message: "APAC não possui estoque — sync ignorado.",
				});
			}

			console.log("[executivo/sync/estoque] Iniciando:", { empresaId, ambiente });

			idRun = await criarSyncRun({
				empresaId,
				ambiente,
				rotina: "estoque",
				dataInicio: new Date().toISOString().split("T")[0],
				dataFim: new Date().toISOString().split("T")[0],
			});

			const resultado = await extrairEstoqueExecutivo({ empresaId, ambiente });

			await limparEstoqueEmpresa({ empresaId, ambiente });

			const linhasInseridas = await inserirEstoque({
				linhas: resultado.linhas,
				ambiente,
			});

			await finalizarSyncRunSucesso({
				idRun,
				totalPaginas: 1,
				totalDocumentos: resultado.totalItens,
				totalLinhas: linhasInseridas,
			});

			console.log("[executivo/sync/estoque] Finalizado:", {
				idRun,
				empresaId,
				ambiente,
				totalItens: resultado.totalItens,
				linhasInseridas,
			});

			return res.json({
				success: true,
				data: {
					idRun,
					empresaId,
					ambiente,
					dataReferencia: resultado.dataReferencia,
					totalItens: resultado.totalItens,
					linhasInseridas,
				},
			});
		} catch (error) {
			console.error("[executivo/sync/estoque] Erro:", error);

			if (idRun) {
				await finalizarSyncRunErro({ idRun, mensagemErro: error.message });
			}

			return res.status(500).json({
				success: false,
				message: "Erro ao sincronizar estoque.",
				error: error.message,
			});
		}
	}
);

/**
 * GET /api/executivo/estoque/detalhamento
 */
router.get(
	"/estoque/detalhamento",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente = req.query.ambiente || "PRD";
			const limit = Number(req.query.limit || 500);

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const linhas = await buscarDetalhamentoEstoque({
				empresaId: empresaDb,
				ambiente,
				filial,
				limit,
			});

			return res.json({
				success: true,
				data: {
					totalLinhas: linhas.length,
					linhas,
				},
			});
		} catch (error) {
			console.error("[executivo/estoque/detalhamento] Erro:", error);

			return res.status(500).json({
				success: false,
				message: "Erro ao buscar detalhamento do estoque.",
				error: error.message,
			});
		}
	}
);

/**
 * POST /api/executivo/sync/saldo-bancario
 */
router.post(
	"/sync/saldo-bancario",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		let idRun = null;

		try {
			const { empresaId: empresaIdRaw, ambiente = "PRD" } = req.body;

			if (!empresaIdRaw) {
				return res.status(400).json({
					success: false,
					message: "Parâmetro obrigatório: empresaId",
				});
			}

			const empresaId = resolverEmpresaParaSync(empresaIdRaw);

			console.log("[executivo/sync/saldo-bancario] Iniciando:", { empresaId, ambiente });

			idRun = await criarSyncRun({
				empresaId,
				ambiente,
				rotina: "saldo_bancario",
				dataInicio: new Date().toISOString().split("T")[0],
				dataFim: new Date().toISOString().split("T")[0],
			});

			const resultado = await extrairSaldoBancarioExecutivo({ empresaId, ambiente });

			await limparSaldoBancarioEmpresa({ empresaId, ambiente });

			const contasInseridas = await inserirSaldoBancario({
				contas: resultado.contas,
				ambiente,
			});

			await finalizarSyncRunSucesso({
				idRun,
				totalPaginas: 1,
				totalDocumentos: resultado.totalContas,
				totalLinhas: contasInseridas,
			});

			console.log("[executivo/sync/saldo-bancario] Finalizado:", {
				idRun,
				empresaId,
				ambiente,
				totalContas: resultado.totalContas,
				contasInseridas,
			});

			return res.json({
				success: true,
				data: {
					idRun,
					empresaId,
					ambiente,
					dataReferencia: resultado.dataReferencia,
					totalContas: resultado.totalContas,
					contasInseridas,
				},
			});
		} catch (error) {
			console.error("[executivo/sync/saldo-bancario] Erro:", error);

			if (idRun) {
				await finalizarSyncRunErro({ idRun, mensagemErro: error.message });
			}

			return res.status(500).json({
				success: false,
				message: "Erro ao sincronizar saldo bancário.",
				error: error.message,
			});
		}
	}
);

/**
 * GET /api/executivo/saldo-bancario/detalhamento
 */
router.get(
	"/saldo-bancario/detalhamento",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente = req.query.ambiente || "PRD";

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const contas = await buscarDetalhamentoSaldoBancario({
				empresaId: empresaDb,
				ambiente,
				filial,
			});

			return res.json({
				success: true,
				data: {
					totalContas: contas.length,
					contas,
				},
			});
		} catch (error) {
			console.error("[executivo/saldo-bancario/detalhamento] Erro:", error);

			return res.status(500).json({
				success: false,
				message: "Erro ao buscar detalhamento do saldo bancário.",
				error: error.message,
			});
		}
	}
);

/**
 * GET /api/executivo/receita-mensal
 */
router.get(
	"/receita-mensal",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const ambiente = req.query.ambiente || "PRD";
			const periodoPadrao = getPeriodoMesAtual();
			const dataInicio = req.query.dataInicio || periodoPadrao.dataInicio;
			const dataFim    = req.query.dataFim    || periodoPadrao.dataFim;

			const meses = await buscarReceitaMensal({ ambiente, dataInicio, dataFim });

			return res.json({ success: true, data: { meses } });
		} catch (error) {
			console.error("[executivo/receita-mensal] Erro:", error);
			return res.status(500).json({ success: false, message: "Erro ao carregar receita mensal.", error: error.message });
		}
	}
);

/**
 * GET /api/executivo/aging-financeiro
 */
router.get(
	"/aging-financeiro",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente  = req.query.ambiente  || "PRD";

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const [agingAr, agingAp] = await Promise.all([
				buscarAgingContasReceber({ empresaId: empresaDb, ambiente, filial }),
				buscarAgingContasPagar({ empresaId: empresaDb, ambiente, filial }),
			]);

			const FAIXAS = ["Vencido", "0-30 dias", "31-60 dias", "61-90 dias", "90+ dias"];
			const arMap = Object.fromEntries(agingAr.map(r => [r.faixa, r.total]));
			const apMap = Object.fromEntries(agingAp.map(r => [r.faixa, r.total]));

			const faixas = FAIXAS.map(faixa => ({
				faixa,
				aReceber: Number(arMap[faixa] ?? 0),
				aPagar:   Number(apMap[faixa] ?? 0),
			}));

			return res.json({ success: true, data: { faixas } });
		} catch (error) {
			console.error("[executivo/aging-financeiro] Erro:", error);
			return res.status(500).json({ success: false, message: "Erro ao carregar aging financeiro.", error: error.message });
		}
	}
);

/**
 * GET /api/executivo/resumo-empresas
 */
router.get(
	"/resumo-empresas",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const ambiente = req.query.ambiente || "PRD";
			const periodoPadrao = getPeriodoMesAtual();
			const dataInicio = req.query.dataInicio || periodoPadrao.dataInicio;
			const dataFim    = req.query.dataFim    || periodoPadrao.dataFim;

			const [
				kpisFatLatam, kpisArLatam, kpisApLatam, kpisSaldoLatam, kpisEstoqueLatam,
				kpisFatApac,  kpisArApac,  kpisApApac,  kpisSaldoApac,  kpisEstoqueApac,
			] = await Promise.all([
				buscarKpisFaturamento({ empresaId: "LATAM", ambiente, dataInicio, dataFim }),
				buscarKpisContasReceber({ empresaId: "LATAM", ambiente, dataInicio, dataFim }),
				buscarKpisContasPagar({ empresaId: "LATAM", ambiente, dataInicio, dataFim }),
				buscarKpisSaldoBancario({ empresaId: "LATAM", ambiente }),
				buscarKpisEstoque({ empresaId: "LATAM", ambiente }),
				buscarKpisFaturamento({ empresaId: "APAC", ambiente, dataInicio, dataFim }),
				buscarKpisContasReceber({ empresaId: "APAC", ambiente, dataInicio, dataFim }),
				buscarKpisContasPagar({ empresaId: "APAC", ambiente, dataInicio, dataFim }),
				buscarKpisSaldoBancario({ empresaId: "APAC", ambiente }),
				buscarKpisEstoque({ empresaId: "APAC", ambiente }),
			]);

			const empresas = [
				{
					empresa: "AR70 LATAM",
					receita:       Number(kpisFatLatam.receita ?? 0),
					cmv:           Number(kpisFatLatam.cmv ?? 0),
					margemRS:      Number(kpisFatLatam.margemContribuicao ?? 0),
					margemPct:     Number(kpisFatLatam.margemContribuicaoPercentual ?? 0),
					contasReceber: Number(kpisArLatam.totalEmAberto ?? 0),
					contasPagar:   Number(kpisApLatam.totalEmAberto ?? 0),
					saldoBancario: await calcularTotalSaldoBRL(kpisSaldoLatam),
					estoque:       Number(kpisEstoqueLatam.totalEstoque ?? 0),
				},
				{
					empresa: "AR70 APAC",
					receita:       Number(kpisFatApac.receita ?? 0),
					cmv:           Number(kpisFatApac.cmv ?? 0),
					margemRS:      Number(kpisFatApac.margemContribuicao ?? 0),
					margemPct:     Number(kpisFatApac.margemContribuicaoPercentual ?? 0),
					contasReceber: Number(kpisArApac.totalEmAberto ?? 0),
					contasPagar:   Number(kpisApApac.totalEmAberto ?? 0),
					saldoBancario: await calcularTotalSaldoBRL(kpisSaldoApac),
					estoque:       Number(kpisEstoqueApac.totalEstoque ?? 0),
				},
			];

			return res.json({ success: true, data: { empresas } });
		} catch (error) {
			console.error("[executivo/resumo-empresas] Erro:", error);
			return res.status(500).json({ success: false, message: "Erro ao carregar resumo por empresa.", error: error.message });
		}
	}
);

/**
 * GET /api/executivo/top-skus
 */
router.get(
	"/top-skus",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente  = req.query.ambiente  || "PRD";
			const limit     = Number(req.query.limit || 20);

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const skus = await buscarTopSkus({ empresaId: empresaDb, ambiente, filial, limit });

			return res.json({ success: true, data: { totalSkus: skus.length, skus } });
		} catch (error) {
			console.error("[executivo/top-skus] Erro:", error);
			return res.status(500).json({ success: false, message: "Erro ao carregar top SKUs.", error: error.message });
		}
	}
);

/**
 * GET /api/executivo/caixa-projetado
 */
router.get(
	"/caixa-projetado",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const empresaId = req.query.empresaId || "LATAM";
			const ambiente  = req.query.ambiente  || "PRD";

			const { empresaDb, filial } = resolverFiltroEmpresa(empresaId);

			const [kpisSaldo, arSemanal, apSemanal] = await Promise.all([
				buscarKpisSaldoBancario({ empresaId: empresaDb, ambiente, filial }),
				buscarArFluxoSemanal({ empresaId: empresaDb, ambiente, filial }),
				buscarApFluxoSemanal({ empresaId: empresaDb, ambiente, filial }),
			]);

			let saldo = await calcularTotalSaldoBRL(kpisSaldo);
			const arMap = Object.fromEntries(arSemanal.map(r => [r.semana_num, r.entrada]));
			const apMap = Object.fromEntries(apSemanal.map(r => [r.semana_num, r.saida]));

			const semanas = [];
			for (let i = 1; i <= 12; i++) {
				saldo += (Number(arMap[i] ?? 0)) - (Number(apMap[i] ?? 0));
				semanas.push({ semana: `S${i}`, saldo });
			}

			return res.json({
				success: true,
				data: {
					saldoAtual: Number(kpisSaldo.totalSaldo ?? 0),
					semanas,
				},
			});
		} catch (error) {
			console.error("[executivo/caixa-projetado] Erro:", error);
			return res.status(500).json({ success: false, message: "Erro ao calcular caixa projetado.", error: error.message });
		}
	}
);

/**
 * GET /api/executivo/sync/status
 * Retorna o estado atual do sync executivo (running, queued, last run, errors)
 */
router.get(
	"/sync/status",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (_req, res) => {
		return res.json({ success: true, data: executiveSyncState });
	}
);

/**
 * POST /api/executivo/sync/all
 * Dispara o sync completo (todos os módulos, LATAM + APAC).
 * Se já estiver rodando, enfileira para execução ao término.
 */
router.post(
	"/sync/all",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (_req, res) => {
		try {
			const result = enqueueExecutiveSync("manual");
			return res.json({
				success: true,
				status: result, // 'started' | 'queued'
				message: result === "queued"
					? "Sync já em execução — sua requisição foi enfileirada."
					: "Sync iniciado em background.",
			});
		} catch (err) {
			return res.status(500).json({ success: false, message: err.message });
		}
	}
);

/**
 * GET /api/executivo/sync-runs
 * Retorna histórico de execuções para a tela de Monitor TI
 */
router.get(
	"/sync-runs",
	verifyToken,
	checkModulePermission("dashboard_executivo"),
	async (req, res) => {
		try {
			const limit = Math.min(Number(req.query.limit ?? 200), 1000);

			const [rows] = await db.promise().query(
				`SELECT
					id_run,
					empresa_id,
					ambiente,
					rotina,
					data_inicio,
					data_fim,
					status,
					total_paginas,
					total_documentos,
					total_linhas,
					mensagem_erro,
					iniciado_em,
					finalizado_em,
					TIMESTAMPDIFF(SECOND, iniciado_em, COALESCE(finalizado_em, NOW())) AS duracao_s
				FROM executive_sync_runs
				ORDER BY iniciado_em DESC
				LIMIT ?`,
				[limit]
			);

			return res.json({ success: true, data: rows });
		} catch (err) {
			console.error("[executivo/sync-runs] Erro:", err);
			return res.status(500).json({ success: false, message: "Erro ao buscar histórico de syncs.", error: err.message });
		}
	}
);

/* ----------------------------------------------------------
   GET /api/executivo/pvs-em-aberto
   Query params: dataInicio, dataFim (YYYY-MM-DD, default = mês atual)
   Lê do cache local (executivo_pvs) — populado pelo sync diário.
---------------------------------------------------------- */
router.get(
  "/pvs-em-aberto",
  verifyToken,
  checkModulePermission("dashboard_executivo"),
  async (req, res) => {
    try {
      const periodoPadrao = getPeriodoMesAtual();
      const dataInicio = req.query.dataInicio || periodoPadrao.dataInicio;
      const dataFim    = req.query.dataFim    || periodoPadrao.dataFim;

      const [rows] = await db.promise().query(
        `SELECT doc_num, doc_date, doc_due_date, card_code, card_name, doc_total, doc_currency
         FROM executivo_pvs
         WHERE doc_due_date >= ? AND doc_due_date <= ?
         ORDER BY doc_due_date ASC`,
        [dataInicio, dataFim]
      );

      const total = rows.reduce((s, r) => s + Number(r.doc_total ?? 0), 0);

      return res.json({
        success: true,
        data: {
          periodo: { dataInicio, dataFim },
          count: rows.length,
          total,
          pvs: rows.map((r) => ({
            docNum:      r.doc_num,
            docDate:     r.doc_date ? String(r.doc_date).split("T")[0] : null,
            docDueDate:  r.doc_due_date ? String(r.doc_due_date).split("T")[0] : null,
            cardCode:    r.card_code,
            cardName:    r.card_name,
            docTotal:    Number(r.doc_total ?? 0),
            docCurrency: r.doc_currency ?? "BRL",
          })),
        },
      });
    } catch (err) {
      console.error("[executivo/pvs-em-aberto]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  }
);

/* ----------------------------------------------------------
   POST /api/executivo/sync/pvs
   Trigger manual do sync de PVs em aberto (SAP → MySQL).
---------------------------------------------------------- */
router.post(
  "/sync/pvs",
  verifyToken,
  async (req, res) => {
    try {
      const result = await syncPvs();
      return res.json({ success: true, ...result });
    } catch (err) {
      console.error("[executivo/sync/pvs]", err.message);
      return res.status(502).json({ success: false, error: err.message });
    }
  }
);

/* ----------------------------------------------------------
   GET /api/executivo/cotacao-usd
---------------------------------------------------------- */
router.get("/cotacao-usd", async (_req, res) => {
  try {
    const result = await getCotacaoUSDHoje();
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error("❌ Cotação USD:", err.message);
    return res.status(500).json({ success: false, error: "Não foi possível obter a cotação do dólar." });
  }
});

/* ----------------------------------------------------------
   GET /api/executivo/conciliacao
   POST /api/executivo/conciliacao  { conciliado: boolean }
---------------------------------------------------------- */
router.get("/conciliacao", (_req, res) => {
  res.json({ success: true, conciliado: getConciliado() });
});

router.post(
  "/conciliacao",
  verifyToken,
  checkModulePermission("executivo"),
  (req, res) => {
    setConciliado(req.body.conciliado);
    res.json({ success: true, conciliado: getConciliado() });
  }
);

export default router;