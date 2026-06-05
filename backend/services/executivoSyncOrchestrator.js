// backend/services/executivoSyncOrchestrator.js
// Orquestrador: chamado pelo cron (server.js) e pelo endpoint /sync/all
// Chama os services diretamente — sem round-trip HTTP, sem dependência de auth

import { executiveSyncState } from "./executiveSyncQueue.js";

import { extrairFaturamentoExecutivo }   from "./sapExecutiveFaturamentoService.js";
import { extrairContasReceberExecutivo } from "./sapExecutiveContasReceberService.js";
import { extrairContasPagarExecutivo }   from "./sapExecutiveContasPagarService.js";
import { extrairSaldoBancarioExecutivo } from "./sapExecutiveSaldoBancarioService.js";
import { extrairEstoqueExecutivo }       from "./sapExecutiveEstoqueService.js";
import { extrairGeracaoCaixaExecutivo }  from "./sapExecutiveGeracaoCaixaService.js";

import {
	criarSyncRun,
	finalizarSyncRunSucesso,
	finalizarSyncRunErro,
	inserirLinhasFaturamento,
	limparFaturamentoPeriodo,
} from "./executivoFaturamentoRepository.js";

import {
	limparContasReceberEmpresa,
	inserirContasReceber,
} from "./executivoContasReceberRepository.js";

import {
	limparContasPagarEmpresa,
	inserirContasPagar,
} from "./executivoContasPagarRepository.js";

import {
	limparSaldoBancarioEmpresa,
	inserirSaldoBancario,
} from "./executivoSaldoBancarioRepository.js";

import {
	limparEstoqueEmpresa,
	inserirEstoque,
} from "./executivoEstoqueRepository.js";

import {
	limparGeracaoCaixaPeriodo,
	inserirGeracaoCaixa,
} from "./executivoGeracaoCaixaRepository.js";

import { syncPvs } from "./executivoPvsService.js";

const AMBIENTE = "PRD";

function getDateRange() {
	const hoje = new Date();
	return {
		dataInicio: `${hoje.getFullYear()}-01-01`,
		dataFim:    hoje.toISOString().split("T")[0],
	};
}

async function runStep(empresa, rotina, fn) {
	executiveSyncState.currentStep = `${rotina} (${empresa})`;
	try {
		await fn();
		console.log(`✅ Executivo sync: ${rotina} (${empresa})`);
	} catch (err) {
		console.error(`❌ Executivo sync: ${rotina} (${empresa}):`, err.message);
		executiveSyncState.stepErrors.push({ empresa, rotina, error: err.message });
	}
}

export async function runAllExecutiveSyncs() {
	const { dataInicio, dataFim } = getDateRange();
	const hoje = new Date().toISOString().split("T")[0];

	console.log(`[executivo/orchestrator] Iniciando sync completo | período: ${dataInicio} → ${dataFim}`);

	for (const empresa of ["LATAM", "APAC"]) {

		// ── Faturamento ──────────────────────────────────────────
		await runStep(empresa, "faturamento", async () => {
			let idRun = null;
			try {
				idRun = await criarSyncRun({ empresaId: empresa, ambiente: AMBIENTE, rotina: "faturamento", dataInicio, dataFim });
				const r = await extrairFaturamentoExecutivo({ empresaId: empresa, ambiente: AMBIENTE, dataInicio, dataFim });
				await limparFaturamentoPeriodo({ empresaId: empresa, ambiente: AMBIENTE, dataInicio, dataFim });
				const n = await inserirLinhasFaturamento({ idRun, ambiente: AMBIENTE, linhas: r.linhas });
				await finalizarSyncRunSucesso({ idRun, totalPaginas: r.totalPaginas, totalDocumentos: r.totalDocumentos, totalLinhas: n });
			} catch (err) {
				if (idRun) await finalizarSyncRunErro({ idRun, mensagemErro: err.message }).catch(() => {});
				throw err;
			}
		});

		// ── Contas a Receber ─────────────────────────────────────
		await runStep(empresa, "contas-receber", async () => {
			let idRun = null;
			try {
				idRun = await criarSyncRun({ empresaId: empresa, ambiente: AMBIENTE, rotina: "contas_receber", dataInicio: hoje, dataFim: hoje });
				const r = await extrairContasReceberExecutivo({ empresaId: empresa, ambiente: AMBIENTE });
				await limparContasReceberEmpresa({ empresaId: empresa, ambiente: AMBIENTE });
				const n = await inserirContasReceber({ titulos: r.titulos, ambiente: AMBIENTE });
				await finalizarSyncRunSucesso({ idRun, totalPaginas: r.paginas, totalDocumentos: r.totalDocumentos, totalLinhas: n });
			} catch (err) {
				if (idRun) await finalizarSyncRunErro({ idRun, mensagemErro: err.message }).catch(() => {});
				throw err;
			}
		});

		// ── Contas a Pagar ───────────────────────────────────────
		await runStep(empresa, "contas-pagar", async () => {
			let idRun = null;
			try {
				idRun = await criarSyncRun({ empresaId: empresa, ambiente: AMBIENTE, rotina: "contas_pagar", dataInicio: hoje, dataFim: hoje });
				const r = await extrairContasPagarExecutivo({ empresaId: empresa, ambiente: AMBIENTE });
				await limparContasPagarEmpresa({ empresaId: empresa, ambiente: AMBIENTE });
				const n = await inserirContasPagar({ titulos: r.titulos, ambiente: AMBIENTE });
				await finalizarSyncRunSucesso({ idRun, totalPaginas: r.paginas, totalDocumentos: r.totalDocumentos, totalLinhas: n });
			} catch (err) {
				if (idRun) await finalizarSyncRunErro({ idRun, mensagemErro: err.message }).catch(() => {});
				throw err;
			}
		});

		// ── Saldo Bancário ───────────────────────────────────────
		await runStep(empresa, "saldo-bancario", async () => {
			let idRun = null;
			try {
				idRun = await criarSyncRun({ empresaId: empresa, ambiente: AMBIENTE, rotina: "saldo_bancario", dataInicio: hoje, dataFim: hoje });
				const r = await extrairSaldoBancarioExecutivo({ empresaId: empresa, ambiente: AMBIENTE });
				await limparSaldoBancarioEmpresa({ empresaId: empresa, ambiente: AMBIENTE });
				const n = await inserirSaldoBancario({ contas: r.contas, ambiente: AMBIENTE });
				await finalizarSyncRunSucesso({ idRun, totalPaginas: 1, totalDocumentos: r.contas.length, totalLinhas: n });
			} catch (err) {
				if (idRun) await finalizarSyncRunErro({ idRun, mensagemErro: err.message }).catch(() => {});
				throw err;
			}
		});

		// ── Geração de Caixa ─────────────────────────────────────
		await runStep(empresa, "geracao-caixa", async () => {
			let idRun = null;
			try {
				idRun = await criarSyncRun({ empresaId: empresa, ambiente: AMBIENTE, rotina: "geracao_caixa", dataInicio, dataFim });
				const r = await extrairGeracaoCaixaExecutivo({ empresaId: empresa, ambiente: AMBIENTE, dataInicio, dataFim });
				await limparGeracaoCaixaPeriodo({ empresaId: empresa, ambiente: AMBIENTE, dataInicio, dataFim });
				const linhas = r.linhas.map((l) => ({ ...l, empresa_id: empresa }));
				const n = await inserirGeracaoCaixa({ idRun, linhas, ambiente: AMBIENTE });
				await finalizarSyncRunSucesso({ idRun, totalPaginas: 1, totalDocumentos: r.totalEntradas + r.totalSaidas, totalLinhas: n });
			} catch (err) {
				if (idRun) await finalizarSyncRunErro({ idRun, mensagemErro: err.message }).catch(() => {});
				throw err;
			}
		});

		// ── Estoque (LATAM only) ──────────────────────────────────
		if (empresa === "LATAM") {
			await runStep(empresa, "estoque", async () => {
				let idRun = null;
				try {
					idRun = await criarSyncRun({ empresaId: empresa, ambiente: AMBIENTE, rotina: "estoque", dataInicio: hoje, dataFim: hoje });
					const r = await extrairEstoqueExecutivo({ empresaId: empresa, ambiente: AMBIENTE });
					await limparEstoqueEmpresa({ empresaId: empresa, ambiente: AMBIENTE });
					const n = await inserirEstoque({ linhas: r.linhas, ambiente: AMBIENTE });
					await finalizarSyncRunSucesso({ idRun, totalPaginas: 1, totalDocumentos: r.totalItens, totalLinhas: n });
				} catch (err) {
					if (idRun) await finalizarSyncRunErro({ idRun, mensagemErro: err.message }).catch(() => {});
					throw err;
				}
			});
		}
	}

	// ── PVs em Aberto (único, independente de empresa) ──────────
	await runStep("GERAL", "pvs-em-aberto", async () => {
		await syncPvs();
	});

	console.log(`[executivo/orchestrator] Concluído | erros: ${executiveSyncState.stepErrors.length}`);
}
