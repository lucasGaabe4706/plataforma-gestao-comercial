import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Database, Loader2, RefreshCw, X } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

import { Badge } from "@/components/ui/badge";
import { DashboardFilters } from "@/components/dashboard/DashboardFilters";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { RevenueChart } from "@/components/dashboard/RevenueChart";
import { MarginChart } from "@/components/dashboard/MarginChart";
import { CompanyRevenueChart } from "@/components/dashboard/CompanyRevenueChart";
import { FinancialAgingChart } from "@/components/dashboard/FinancialAgingChart";
import { StockBySkuTable } from "@/components/dashboard/StockBySkuTable";
import { ProjectedCashChart } from "@/components/dashboard/ProjectedCashChart";
import { CompanySummaryTable } from "@/components/dashboard/CompanySummaryTable";
import { BusinessHealthAlerts } from "@/components/dashboard/BusinessHealthAlerts";
import { UnreconciledBanner } from "@/components/dashboard/UnreconciledBanner";

import {
	getKpis,
	type CompanyKey,
	type PeriodKey,
} from "@/data/executiveDashboardMock";

import {
	getDashboardExecutivo,
	getDetalhamentoReceita,
	getDetalhamentoContasReceber,
	getDetalhamentoContasPagar,
	getDetalhamentoSaldoBancario,
	getDetalhamentoEstoque,
	getDetalhamentoGeracaoCaixa,
	getPvsEmAberto,
	getCotacaoUSD,
	getConciliacao,
	postConciliacao,
	type DetalhamentoReceitaLinha,
	type ContasReceberTitulo,
	type ContasPagarTitulo,
	type SaldoBancarioConta,
	type EstoqueItem,
	type GeracaoCaixaLinha,
	type PvsEmAbertoResult,
} from "@/services/executivoService";

import { formatCurrency, formatMoeda } from "@/lib/format";
import { cn } from "@/lib/utils";

type DashboardKpis = {
	receita: number;
	cmv: number;
	margemContribuicao: number;
	margemContribuicaoPercentual: number;
	contasPagar: number;
	contasReceber: number;
	saldoBancario: number;
	estoque: number;
	geracaoCaixa: number;
};

function getPeriodoDatas(period: PeriodKey, customDates?: { dataInicio: string; dataFim: string } | null) {
	if (period === "personalizado" && customDates) return customDates;

	const hoje = new Date();
	const dataFim = hoje.toISOString().split("T")[0];

	const dataInicioDate = new Date(hoje);

	if (period === "hoje") {
		// mantém hoje
	} else if (period === "7d") {
		dataInicioDate.setDate(hoje.getDate() - 7);
	} else if (period === "3m") {
		dataInicioDate.setMonth(hoje.getMonth() - 3);
	} else if (period === "ano") {
		dataInicioDate.setMonth(0);
		dataInicioDate.setDate(1);
	} else {
		dataInicioDate.setDate(1);
	}

	return {
		dataInicio: dataInicioDate.toISOString().split("T")[0],
		dataFim,
	};
}

function formatDate(value: string | null) {
	if (!value) return "-";
	// Usar apenas a parte YYYY-MM-DD para evitar conversão UTC→local (1 dia antes)
	const [year, month, day] = (value.split("T")[0] ?? "").split("-").map(Number);
	if (!year || !month || !day) return "-";
	return new Date(year, month - 1, day).toLocaleDateString("pt-BR");
}

function formatMarginPercent(receita: number, margem: number) {
	if (!receita) return "0,00%";

	const percentual = (margem / receita) * 100;

	return `${percentual.toFixed(2).replace(".", ",")}%`;
}

const ExecutiveDashboardPage = () => {
	const [period, setPeriod] = useState<PeriodKey>("ano");
	const [selectedCompanies, setSelectedCompanies] = useState<CompanyKey[]>(["CONSOLIDADO"]);
	const [notConciliado, setNotConciliado] = useState(false);
	const conciliacaoPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const [customDates, setCustomDates] = useState<{ dataInicio: string; dataFim: string } | null>(null);

	const [cotacaoUSD, setCotacaoUSD] = useState<number | null>(null);

	const [ultimaAtualizacao, setUltimaAtualizacao] =
		useState("05/05/2026 08:00");
	const [fonteDados, setFonteDados] = useState<"mock" | "sap">("mock");
	const [kpisReais, setKpisReais] = useState<DashboardKpis | null>(null);
	const [variacoes, setVariacoes] = useState<Record<string, number> | null>(null);

	const [syncRunning, setSyncRunning] = useState(false);
	const [syncQueued, setSyncQueued] = useState(false);
	const [syncStep, setSyncStep] = useState<string | null>(null);
	const syncPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

	const [modalReceitaAberto, setModalReceitaAberto] = useState(false);
	const [loadingReceita, setLoadingReceita] = useState(false);
	const [erroReceita, setErroReceita] = useState("");
	const [linhasReceita, setLinhasReceita] = useState<
		DetalhamentoReceitaLinha[]
	>([]);

	const [modalCmvAberto, setModalCmvAberto] = useState(false);
	const [loadingCmv, setLoadingCmv] = useState(false);
	const [erroCmv, setErroCmv] = useState("");
	const [linhasCmv, setLinhasCmv] = useState<DetalhamentoReceitaLinha[]>([]);

	const [modalMargemAberto, setModalMargemAberto] = useState(false);
	const [loadingMargem, setLoadingMargem] = useState(false);
	const [erroMargem, setErroMargem] = useState("");
	const [linhasMargem, setLinhasMargem] = useState<DetalhamentoReceitaLinha[]>([]);

	const [modalContasPagarAberto, setModalContasPagarAberto] = useState(false);
	const [loadingContasPagar, setLoadingContasPagar] = useState(false);
	const [erroContasPagar, setErroContasPagar] = useState("");
	const [titulosContasPagar, setTitulosContasPagar] = useState<ContasPagarTitulo[]>([]);

	const [modalContasReceberAberto, setModalContasReceberAberto] = useState(false);
	const [loadingContasReceber, setLoadingContasReceber] = useState(false);
	const [erroContasReceber, setErroContasReceber] = useState("");
	const [titulosContasReceber, setTitulosContasReceber] = useState<ContasReceberTitulo[]>([]);

	const [modalSaldoAberto, setModalSaldoAberto] = useState(false);
	const [loadingSaldo, setLoadingSaldo] = useState(false);
	const [erroSaldo, setErroSaldo] = useState("");
	const [contasSaldo, setContasSaldo] = useState<SaldoBancarioConta[]>([]);

	const [modalEstoqueAberto, setModalEstoqueAberto] = useState(false);
	const [loadingEstoque, setLoadingEstoque] = useState(false);
	const [erroEstoque, setErroEstoque] = useState("");
	const [itensEstoque, setItensEstoque] = useState<EstoqueItem[]>([]);

	const [modalCaixaAberto, setModalCaixaAberto] = useState(false);
	const [loadingCaixa, setLoadingCaixa] = useState(false);
	const [erroCaixa, setErroCaixa] = useState("");
	const [linhasCaixa, setLinhasCaixa] = useState<GeracaoCaixaLinha[]>([]);

	const [modalPvsAberto, setModalPvsAberto] = useState(false);
	const [loadingPvs, setLoadingPvs] = useState(false);
	const [erroPvs, setErroPvs] = useState("");
	const [dadosPvs, setDadosPvs] = useState<PvsEmAbertoResult | null>(null);

	const effectiveCompany = useMemo<CompanyKey>(
		() => (selectedCompanies.length === 1 ? selectedCompanies[0] : "CONSOLIDADO"),
		[selectedCompanies]
	);

	const kpisMock = useMemo(() => getKpis(effectiveCompany, period), [effectiveCompany, period]);

	const kpis = useMemo(() => {
		if (!kpisReais) return kpisMock;

		return kpisMock.map((kpi) => {
			const v = variacoes;
			switch (kpi.key) {
				case "receita":
					return { ...kpi, value: Number(kpisReais.receita ?? 0), variation: v?.receita ?? kpi.variation };

				case "cmv":
					return { ...kpi, value: Number(kpisReais.cmv ?? 0), variation: v?.cmv ?? kpi.variation };

				case "margemRS":
					return { ...kpi, value: Number(kpisReais.margemContribuicao ?? 0), variation: v?.margemRS ?? kpi.variation };

				case "margemPct":
					return { ...kpi, value: Number(kpisReais.margemContribuicaoPercentual ?? 0), variation: v?.margemPct ?? kpi.variation };

				case "ap":
					return { ...kpi, value: Number(kpisReais.contasPagar ?? 0) };

				case "ar":
					return { ...kpi, value: Number(kpisReais.contasReceber ?? 0) };

				case "saldo":
					return { ...kpi, value: Number(kpisReais.saldoBancario ?? 0) };

				case "estoque":
					return { ...kpi, value: Number(kpisReais.estoque ?? 0) };

				case "caixa":
					return { ...kpi, value: Number(kpisReais.geracaoCaixa ?? 0), variation: v?.caixa ?? kpi.variation };

				default:
					return kpi;
			}
		});
	}, [kpisMock, kpisReais, variacoes]);

	async function carregarDetalhamentoFaturamento() {
		const { dataInicio, dataFim } = getPeriodoDatas(period, customDates);

		return getDetalhamentoReceita({
			empresaId: effectiveCompany,
			ambiente: "PRD",
			dataInicio,
			dataFim,
		});
	}

	async function abrirDetalhamentoReceita() {
		try {
			setModalReceitaAberto(true);
			setLoadingReceita(true);
			setErroReceita("");

			const response = await carregarDetalhamentoFaturamento();

			setLinhasReceita(response.linhas || []);
		} catch (error) {
			console.error("Erro ao carregar detalhamento do faturamento:", error);

			setErroReceita(
				error instanceof Error
					? error.message
					: "Erro ao carregar detalhamento do faturamento."
			);
		} finally {
			setLoadingReceita(false);
		}
	}

	async function abrirDetalhamentoCmv() {
		try {
			setModalCmvAberto(true);
			setLoadingCmv(true);
			setErroCmv("");

			const response = await carregarDetalhamentoFaturamento();

			setLinhasCmv(response.linhas || []);
		} catch (error) {
			console.error("Erro ao carregar detalhamento do CMV:", error);

			setErroCmv(
				error instanceof Error
					? error.message
					: "Erro ao carregar detalhamento do CMV."
			);
		} finally {
			setLoadingCmv(false);
		}
	}

	async function abrirDetalhamentoMargem() {
		try {
			setModalMargemAberto(true);
			setLoadingMargem(true);
			setErroMargem("");

			const response = await carregarDetalhamentoFaturamento();

			setLinhasMargem(response.linhas || []);
		} catch (error) {
			console.error("Erro ao carregar detalhamento da margem:", error);

			setErroMargem(
				error instanceof Error
					? error.message
					: "Erro ao carregar detalhamento da margem."
			);
		} finally {
			setLoadingMargem(false);
		}
	}

	async function abrirDetalhamentoContasPagar() {
		try {
			setModalContasPagarAberto(true);
			setLoadingContasPagar(true);
			setErroContasPagar("");

			const { dataInicio, dataFim } = getPeriodoDatas(period, customDates);
			const response = await getDetalhamentoContasPagar({
				empresaId: effectiveCompany,
				ambiente: "PRD",
				dataInicio,
				dataFim,
			});

			setTitulosContasPagar(response.titulos || []);
		} catch (error) {
			console.error("Erro ao carregar contas a pagar:", error);
			setErroContasPagar(
				error instanceof Error
					? error.message
					: "Erro ao carregar contas a pagar."
			);
		} finally {
			setLoadingContasPagar(false);
		}
	}

	async function abrirDetalhamentoCaixa() {
		try {
			setModalCaixaAberto(true);
			setLoadingCaixa(true);
			setErroCaixa("");

			const { dataInicio, dataFim } = getPeriodoDatas(period, customDates);
			const response = await getDetalhamentoGeracaoCaixa({
				empresaId: effectiveCompany,
				ambiente: "PRD",
				dataInicio,
				dataFim,
			});
			setLinhasCaixa(response.linhas || []);
		} catch (error) {
			console.error("Erro ao carregar geração de caixa:", error);
			setErroCaixa(error instanceof Error ? error.message : "Erro ao carregar geração de caixa.");
		} finally {
			setLoadingCaixa(false);
		}
	}

	async function abrirDetalhamentoEstoque() {
		try {
			setModalEstoqueAberto(true);
			setLoadingEstoque(true);
			setErroEstoque("");

			const response = await getDetalhamentoEstoque({
				empresaId: effectiveCompany,
				ambiente: "PRD",
			});

			setItensEstoque(response.linhas || []);
		} catch (error) {
			console.error("Erro ao carregar estoque:", error);
			setErroEstoque(
				error instanceof Error
					? error.message
					: "Erro ao carregar estoque."
			);
		} finally {
			setLoadingEstoque(false);
		}
	}

	async function abrirDetalhamentoSaldoBancario() {
		try {
			setModalSaldoAberto(true);
			setLoadingSaldo(true);
			setErroSaldo("");

			const response = await getDetalhamentoSaldoBancario({
				empresaId: effectiveCompany,
				ambiente: "PRD",
			});

			setContasSaldo(response.contas || []);
		} catch (error) {
			console.error("Erro ao carregar saldo bancário:", error);
			setErroSaldo(
				error instanceof Error
					? error.message
					: "Erro ao carregar saldo bancário."
			);
		} finally {
			setLoadingSaldo(false);
		}
	}

	async function abrirDetalhamentoContasReceber() {
		try {
			setModalContasReceberAberto(true);
			setLoadingContasReceber(true);
			setErroContasReceber("");

			const { dataInicio, dataFim } = getPeriodoDatas(period, customDates);
			const response = await getDetalhamentoContasReceber({
				empresaId: effectiveCompany,
				ambiente: "PRD",
				dataInicio,
				dataFim,
			});

			setTitulosContasReceber(response.titulos || []);
		} catch (error) {
			console.error("Erro ao carregar contas a receber:", error);
			setErroContasReceber(
				error instanceof Error
					? error.message
					: "Erro ao carregar contas a receber."
			);
		} finally {
			setLoadingContasReceber(false);
		}
	}

	const stopSyncPoll = useCallback(() => {
		if (syncPollRef.current) {
			clearInterval(syncPollRef.current);
			syncPollRef.current = null;
		}
	}, []);

	const startSyncPoll = useCallback(() => {
		stopSyncPoll();
		syncPollRef.current = setInterval(async () => {
			try {
				const token = localStorage.getItem("token");
				const res = await fetch("/api/executivo/sync/status", {
					headers: token ? { Authorization: `Bearer ${token}` } : {},
				});
				if (!res.ok) return;
				const json = await res.json();
				const s = json.data;
				setSyncRunning(s.isRunning);
				setSyncQueued(s.isQueued);
				setSyncStep(s.currentStep);
				if (!s.isRunning && !s.isQueued) stopSyncPoll();
			} catch {
				// silencia — não crítico
			}
		}, 4_000);
	}, [stopSyncPoll]);

	async function triggerSync() {
		try {
			const token = localStorage.getItem("token");
			await fetch("/api/executivo/sync/all", {
				method: "POST",
				headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
			});
			setSyncRunning(true);
			setSyncQueued(false);
			startSyncPoll();
		} catch {
			// silencia
		}
	}

	useEffect(() => {
		async function carregarDashboardExecutivo() {
			try {
				const { dataInicio, dataFim } = getPeriodoDatas(period, customDates);
				const fmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

				if (selectedCompanies.length <= 1) {
					const empresaId = selectedCompanies[0] ?? "CONSOLIDADO";
					const data = await getDashboardExecutivo({ empresaId, ambiente: "PRD", dataInicio, dataFim });
					setFonteDados(data.fonte);
					setKpisReais(data.kpis);
					setVariacoes(data.variacoes ?? null);
					setUltimaAtualizacao(fmt.format(new Date(data.ultimaAtualizacao)));
				} else {
					const results = await Promise.all(
						selectedCompanies.map((c) =>
							getDashboardExecutivo({ empresaId: c, ambiente: "PRD", dataInicio, dataFim })
						)
					);
					const totalReceita = results.reduce((s, r) => s + (r.kpis?.receita ?? 0), 0);
					const totalMargem = results.reduce((s, r) => s + (r.kpis?.margemContribuicao ?? 0), 0);
					const aggKpis: DashboardKpis = {
						receita: totalReceita,
						cmv: results.reduce((s, r) => s + (r.kpis?.cmv ?? 0), 0),
						margemContribuicao: totalMargem,
						margemContribuicaoPercentual: totalReceita > 0 ? (totalMargem / totalReceita) * 100 : 0,
						contasPagar: results.reduce((s, r) => s + (r.kpis?.contasPagar ?? 0), 0),
						contasReceber: results.reduce((s, r) => s + (r.kpis?.contasReceber ?? 0), 0),
						saldoBancario: results.reduce((s, r) => s + (r.kpis?.saldoBancario ?? 0), 0),
						estoque: results.reduce((s, r) => s + (r.kpis?.estoque ?? 0), 0),
						geracaoCaixa: results.reduce((s, r) => s + (r.kpis?.geracaoCaixa ?? 0), 0),
					};
					setFonteDados(results.some((r) => r.fonte === "sap") ? "sap" : "mock");
					setKpisReais(aggKpis);
					setVariacoes(null);
					const mostRecent = results.map((r) => r.ultimaAtualizacao).sort().pop();
					setUltimaAtualizacao(mostRecent ? fmt.format(new Date(mostRecent)) : "-");
				}
			} catch (error) {
				console.error("Erro ao carregar dashboard executivo:", error);
				setFonteDados("mock");
				setKpisReais(null);
				setVariacoes(null);
			}
		}

		carregarDashboardExecutivo();
	}, [selectedCompanies, period, customDates]);

	useEffect(() => {
		if (selectedCompanies.length !== 1 || selectedCompanies[0] !== "APAC") {
			setCotacaoUSD(null);
			return;
		}
		getCotacaoUSD()
			.then(({ cotacao }) => setCotacaoUSD(cotacao))
			.catch(() => setCotacaoUSD(5.80));
	}, [selectedCompanies]);

	useEffect(() => {
		const { dataInicio, dataFim } = getPeriodoDatas(period, customDates);
		setDadosPvs(null);
		setLoadingPvs(true);
		setErroPvs("");
		getPvsEmAberto({ dataInicio, dataFim })
			.then(setDadosPvs)
			.catch((e) => setErroPvs(e.message ?? "Erro ao carregar PVs."))
			.finally(() => setLoadingPvs(false));
	}, [period, customDates]);

	function abrirModalPvs() {
		setModalPvsAberto(true);
	}

	useEffect(() => {
		getConciliacao().then(setNotConciliado).catch(() => {});
		conciliacaoPollRef.current = setInterval(() => {
			getConciliacao().then(setNotConciliado).catch(() => {});
		}, 30_000);
		return () => {
			if (conciliacaoPollRef.current) clearInterval(conciliacaoPollRef.current);
		};
	}, []);

	useEffect(() => () => stopSyncPoll(), [stopSyncPoll]);

	return (
		<div className="flex flex-col min-h-screen bg-background">
			{notConciliado && <UnreconciledBanner />}
			<Header showUser />

			<main className="flex-1 container mx-auto space-y-6 px-6 py-8">
				{/* Cabeçalho da página */}
				<div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
					<div>
						<div className="flex items-center gap-3">
							<div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary shadow-sm">
								<Activity className="h-5 w-5 text-primary-foreground" />
							</div>
							<div>
								<h1 className="text-2xl font-semibold tracking-tight">Executive Dashboard</h1>
								<p className="text-sm text-muted-foreground">Visão consolidada financeira e operacional</p>
							</div>
						</div>
						<div className="mt-3 flex flex-wrap items-center gap-2">
							<Badge variant="outline" className="gap-1.5 border-warning/40 bg-warning/10 text-warning">
								<Database className="h-3 w-3" />
								{fonteDados === "mock" ? "Dados simulados" : "Dados SAP"}
							</Badge>
							<span className="text-xs text-muted-foreground">Última atualização: {ultimaAtualizacao}</span>
						</div>
					</div>

					<div className="flex items-center gap-3">
						<button
							type="button"
							onClick={() => { const next = !notConciliado; setNotConciliado(next); postConciliacao(next).catch(() => {}); }}
							title={notConciliado ? "Marcar SAP como conciliado" : "Marcar SAP como não conciliado"}
							className={cn(
								"flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs transition-colors",
								notConciliado
									? "border-warning/60 bg-warning/15 text-warning"
									: "border-success/60 bg-success/10 text-success hover:bg-success/15"
							)}
						>
							{notConciliado ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
							{notConciliado ? "Não conciliado" : "Conciliado"}
						</button>

						<button
							type="button"
							onClick={triggerSync}
							disabled={syncRunning || syncQueued}
							title={syncQueued ? "Sync na fila" : syncRunning ? `Sincronizando: ${syncStep ?? "..."}` : "Sincronizar dados agora"}
							className="flex items-center gap-1.5 rounded-md border border-border/60 bg-card/50 px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
						>
							{syncRunning || syncQueued ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
							{syncQueued ? "Na fila" : syncRunning ? "Sincronizando..." : "Atualizar dados"}
						</button>

						<DashboardFilters
							period={period}
							customDates={customDates}
							selectedCompanies={selectedCompanies}
							onPeriodChange={setPeriod}
							onCustomDatesChange={setCustomDates}
							onCompaniesChange={setSelectedCompanies}
						/>
					</div>
				</div>
				<CompanySummaryTable period={period} />

				<section>
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-3">
						{kpis.map((k) => (
							<KpiCard
								key={k.key}
								kpi={k}
								cotacaoUSD={k.key !== "saldo" ? (cotacaoUSD ?? undefined) : undefined}
								warningBorder={notConciliado && ["ap", "ar", "saldo", "caixa"].includes(k.key)}
								onClick={
									k.key === "receita"
										? abrirDetalhamentoReceita
										: k.key === "cmv"
											? abrirDetalhamentoCmv
											: k.key === "margemRS"
												? abrirDetalhamentoMargem
												: k.key === "ar"
													? abrirDetalhamentoContasReceber
													: k.key === "ap"
														? abrirDetalhamentoContasPagar
														: k.key === "saldo"
															? abrirDetalhamentoSaldoBancario
															: k.key === "estoque"
																? abrirDetalhamentoEstoque
																: k.key === "caixa"
																	? abrirDetalhamentoCaixa
																	: undefined
								}
								clickHint={
									k.key === "receita"
										? "Clique para ver as notas"
										: k.key === "cmv"
											? "Clique para ver o custo"
											: k.key === "margemRS"
												? "Clique para ver a margem"
												: k.key === "ar"
													? "Clique para ver os títulos"
													: k.key === "ap"
														? "Clique para ver os títulos"
														: k.key === "saldo"
															? "Clique para ver as contas"
															: k.key === "estoque"
																? "Clique para ver os itens"
																: k.key === "caixa"
																	? "Clique para ver os pagamentos"
																	: undefined
								}
							/>
						))}
					</div>
				</section>

				{/* PVs a Faturar no Período */}
				<section>
					<button
						type="button"
						onClick={abrirModalPvs}
						disabled={loadingPvs}
						className="w-full rounded-xl border bg-card px-6 py-4 text-left shadow-sm transition-colors hover:bg-muted/30 disabled:cursor-default"
					>
						<div className="flex items-center justify-between">
							<div>
								<p className="text-sm font-medium text-muted-foreground">PVs a Faturar no Período</p>
								<p className="text-xs text-muted-foreground mt-0.5">
									Pedidos de venda em aberto com data de faturamento no período selecionado
								</p>
							</div>
							{!loadingPvs && dadosPvs && (
								<span className="text-xs text-muted-foreground border rounded-md px-2 py-1">
									{dadosPvs.count} PV{dadosPvs.count !== 1 ? "s" : ""} · Ver detalhes →
								</span>
							)}
						</div>
						<div className="mt-3 flex items-end gap-6">
							{loadingPvs ? (
								<div className="h-8 w-48 animate-pulse rounded bg-muted" />
							) : erroPvs ? (
								<p className="text-sm text-destructive">{erroPvs}</p>
							) : (
								<>
									<div>
										<p className="text-2xl font-bold">{formatCurrency(dadosPvs?.total ?? 0)}</p>
										<p className="text-xs text-muted-foreground">valor total dos PVs</p>
									</div>
									<div>
										<p className="text-2xl font-bold text-amber-600">{dadosPvs?.count ?? 0}</p>
										<p className="text-xs text-muted-foreground">pedidos em aberto</p>
									</div>
								</>
							)}
						</div>
					</button>
				</section>

				<section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
					<div className="lg:col-span-2">
						<RevenueChart company={effectiveCompany} period={period} />
					</div>
					<CompanyRevenueChart period={period} />
				</section>

				<section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
					<MarginChart company={effectiveCompany} period={period} />
					<FinancialAgingChart company={effectiveCompany} warningBorder={notConciliado} />
				</section>

				<section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
					<div className="lg:col-span-2">
						<ProjectedCashChart company={effectiveCompany} />
					</div>
					<BusinessHealthAlerts kpisReais={kpisReais} />
				</section>

				<section className="grid grid-cols-1 gap-6">
					{effectiveCompany !== "APAC" && <StockBySkuTable company={effectiveCompany} />}
				</section>

			</main>
			<Footer />

			{modalReceitaAberto && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
					<div className="flex max-h-[85vh] w-full max-w-6xl flex-col rounded-xl border bg-background shadow-2xl">
						<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
							<div>
								<h2 className="text-lg font-semibold">
									Detalhamento do Faturamento Bruto
								</h2>
								<p className="text-sm text-muted-foreground">
									Notas e linhas que compõem o faturamento bruto no período
									selecionado.
								</p>
							</div>

							<button
								type="button"
								onClick={() => setModalReceitaAberto(false)}
								className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
							>
								<X className="h-5 w-5" />
							</button>
						</div>

						<div className="border-b px-6 py-3 text-sm text-muted-foreground">
							Empresa: <strong>{effectiveCompany}</strong> · Total de linhas:{" "}
							<strong>{linhasReceita.length}</strong>
						</div>

						<div className="overflow-auto p-6">
							{loadingReceita ? (
								<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
									<Loader2 className="h-4 w-4 animate-spin" />
									Carregando notas...
								</div>
							) : erroReceita ? (
								<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
									{erroReceita}
								</div>
							) : linhasReceita.length === 0 ? (
								<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
									Nenhuma linha encontrada para o período selecionado.
								</div>
							) : (
								<table className="w-full min-w-[1100px] text-sm">
									<thead>
										<tr className="border-b bg-muted/60 text-left">
											<th className="px-3 py-3">Tipo</th>
											<th className="px-3 py-3">NF</th>
											<th className="px-3 py-3">Data</th>
											<th className="px-3 py-3">Cliente</th>
											<th className="px-3 py-3">Part Number</th>
											<th className="px-3 py-3">Descrição</th>
											<th className="px-3 py-3 text-right">Qtd</th>
											<th className="px-3 py-3 text-right">Faturamento</th>
											<th className="px-3 py-3 text-right">Margem</th>
										</tr>
									</thead>

									<tbody>
										{linhasReceita.map((linha) => (
											<tr
												key={linha.id}
												className="border-b hover:bg-muted/40"
											>
												<td className="px-3 py-3">
													{linha.tipoDocumento}
												</td>
												<td className="px-3 py-3">
													{linha.numeroNF || linha.docNum || "-"}
												</td>
												<td className="px-3 py-3">
													{formatDate(linha.dataEmissao)}
												</td>
												<td className="max-w-[220px] truncate px-3 py-3">
													{linha.cliente || "-"}
												</td>
												<td className="px-3 py-3">
													{linha.partNumber || "-"}
												</td>
												<td className="max-w-[260px] truncate px-3 py-3">
													{linha.descricao || "-"}
												</td>
												<td className="px-3 py-3 text-right">
													{Number(linha.quantidade || 0).toLocaleString(
														"pt-BR"
													)}
												</td>
												<td className="px-3 py-3 text-right font-medium">
													{formatCurrency(linha.receitaBruta || 0)}
												</td>
												<td className="px-3 py-3 text-right">
													{formatCurrency(linha.margemContribuicao || 0)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							)}
						</div>
					</div>
				</div>
			)}

			{modalCmvAberto && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
					<div className="flex max-h-[85vh] w-full max-w-6xl flex-col rounded-xl border bg-background shadow-2xl">
						<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
							<div>
								<h2 className="text-lg font-semibold">Detalhamento do CMV</h2>
								<p className="text-sm text-muted-foreground">
									Custos das mercadorias vendidas no período selecionado.
								</p>
							</div>

							<button
								type="button"
								onClick={() => setModalCmvAberto(false)}
								className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
							>
								<X className="h-5 w-5" />
							</button>
						</div>

						<div className="border-b px-6 py-3 text-sm text-muted-foreground">
							Empresa: <strong>{effectiveCompany}</strong> · Total de linhas:{" "}
							<strong>{linhasCmv.length}</strong>
						</div>

						<div className="overflow-auto p-6">
							{loadingCmv ? (
								<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
									<Loader2 className="h-4 w-4 animate-spin" />
									Carregando custos...
								</div>
							) : erroCmv ? (
								<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
									{erroCmv}
								</div>
							) : linhasCmv.length === 0 ? (
								<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
									Nenhuma linha encontrada para o período selecionado.
								</div>
							) : (
								<table className="w-full min-w-[1100px] text-sm">
									<thead>
										<tr className="border-b bg-muted/60 text-left">
											<th className="px-3 py-3">Tipo</th>
											<th className="px-3 py-3">NF</th>
											<th className="px-3 py-3">Data</th>
											<th className="px-3 py-3">Cliente</th>
											<th className="px-3 py-3">Part Number</th>
											<th className="px-3 py-3">Descrição</th>
											<th className="px-3 py-3 text-right">Qtd</th>
											<th className="px-3 py-3 text-right">Faturamento</th>
											<th className="px-3 py-3 text-right">CMV</th>
										</tr>
									</thead>

									<tbody>
										{linhasCmv.map((linha) => (
											<tr
												key={linha.id}
												className="border-b hover:bg-muted/40"
											>
												<td className="px-3 py-3">
													{linha.tipoDocumento}
												</td>
												<td className="px-3 py-3">
													{linha.numeroNF || linha.docNum || "-"}
												</td>
												<td className="px-3 py-3">
													{formatDate(linha.dataEmissao)}
												</td>
												<td className="max-w-[220px] truncate px-3 py-3">
													{linha.cliente || "-"}
												</td>
												<td className="px-3 py-3">
													{linha.partNumber || "-"}
												</td>
												<td className="max-w-[260px] truncate px-3 py-3">
													{linha.descricao || "-"}
												</td>
												<td className="px-3 py-3 text-right">
													{Number(linha.quantidade || 0).toLocaleString(
														"pt-BR"
													)}
												</td>
												<td className="px-3 py-3 text-right">
													{formatCurrency(linha.receitaBruta || 0)}
												</td>
												<td className="px-3 py-3 text-right font-medium">
													{formatCurrency(linha.custoTotal || 0)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							)}
						</div>
					</div>
				</div>
			)}

			{modalMargemAberto && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
					<div className="flex max-h-[85vh] w-full max-w-6xl flex-col rounded-xl border bg-background shadow-2xl">
						<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
							<div>
								<h2 className="text-lg font-semibold">
									Detalhamento da Margem de Contribuição
								</h2>
								<p className="text-sm text-muted-foreground">
									Margem por nota, cliente e produto no período selecionado.
								</p>
							</div>

							<button
								type="button"
								onClick={() => setModalMargemAberto(false)}
								className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
							>
								<X className="h-5 w-5" />
							</button>
						</div>

						<div className="border-b px-6 py-3 text-sm text-muted-foreground">
							Empresa: <strong>{effectiveCompany}</strong> · Total de linhas:{" "}
							<strong>{linhasMargem.length}</strong>
						</div>

						<div className="overflow-auto p-6">
							{loadingMargem ? (
								<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
									<Loader2 className="h-4 w-4 animate-spin" />
									Carregando margem...
								</div>
							) : erroMargem ? (
								<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
									{erroMargem}
								</div>
							) : linhasMargem.length === 0 ? (
								<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
									Nenhuma linha encontrada para o período selecionado.
								</div>
							) : (
								<table className="w-full min-w-[1200px] text-sm">
									<thead>
										<tr className="border-b bg-muted/60 text-left">
											<th className="px-3 py-3">NF</th>
											<th className="px-3 py-3">Data</th>
											<th className="px-3 py-3">Cliente</th>
											<th className="px-3 py-3">Part Number</th>
											<th className="px-3 py-3">Descrição</th>
											<th className="px-3 py-3 text-right">Faturamento</th>
											<th className="px-3 py-3 text-right">CMV</th>
											<th className="px-3 py-3 text-right">Margem</th>
											<th className="px-3 py-3 text-right">Margem %</th>
										</tr>
									</thead>

									<tbody>
										{linhasMargem.map((linha) => (
											<tr
												key={linha.id}
												className="border-b hover:bg-muted/40"
											>
												<td className="px-3 py-3">
													{linha.numeroNF || linha.docNum || "-"}
												</td>
												<td className="px-3 py-3">
													{formatDate(linha.dataEmissao)}
												</td>
												<td className="max-w-[220px] truncate px-3 py-3">
													{linha.cliente || "-"}
												</td>
												<td className="px-3 py-3">
													{linha.partNumber || "-"}
												</td>
												<td className="max-w-[260px] truncate px-3 py-3">
													{linha.descricao || "-"}
												</td>
												<td className="px-3 py-3 text-right">
													{formatCurrency(linha.receitaBruta || 0)}
												</td>
												<td className="px-3 py-3 text-right">
													{formatCurrency(linha.custoTotal || 0)}
												</td>
												<td className="px-3 py-3 text-right font-medium">
													{formatCurrency(linha.margemContribuicao || 0)}
												</td>
												<td className="px-3 py-3 text-right">
													{formatMarginPercent(
														Number(linha.receitaBruta || 0),
														Number(linha.margemContribuicao || 0)
													)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							)}
						</div>
					</div>
				</div>
			)}

			{modalContasPagarAberto && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
					<div className="flex max-h-[85vh] w-full max-w-5xl flex-col rounded-xl border bg-background shadow-2xl">
						<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
							<div>
								<h2 className="text-lg font-semibold">
									Contas a Pagar em Aberto
								</h2>
								<p className="text-sm text-muted-foreground">
									Títulos em aberto no SAP para a empresa selecionada.
								</p>
							</div>

							<button
								type="button"
								onClick={() => setModalContasPagarAberto(false)}
								className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
							>
								<X className="h-5 w-5" />
							</button>
						</div>

						<div className="border-b px-6 py-3 text-sm text-muted-foreground">
							Empresa: <strong>{effectiveCompany}</strong> · Total de títulos:{" "}
							<strong>{titulosContasPagar.length}</strong>
						</div>

						<div className="overflow-auto p-6">
							{loadingContasPagar ? (
								<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
									<Loader2 className="h-4 w-4 animate-spin" />
									Carregando títulos...
								</div>
							) : erroContasPagar ? (
								<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
									{erroContasPagar}
								</div>
							) : titulosContasPagar.length === 0 ? (
								<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
									Nenhum título em aberto encontrado.
								</div>
							) : (
								<table className="w-full min-w-[900px] text-sm">
									<thead>
										<tr className="border-b bg-muted/60 text-left">
											<th className="px-3 py-3">NF</th>
											<th className="px-3 py-3">Emissão</th>
											<th className="px-3 py-3">Vencimento</th>
											<th className="px-3 py-3">Fornecedor</th>
											<th className="px-3 py-3 text-right">Valor Doc.</th>
											<th className="px-3 py-3 text-right">Valor Pago</th>
											<th className="px-3 py-3 text-right">Saldo</th>
											<th className="px-3 py-3 text-right">Dias</th>
											<th className="px-3 py-3">Status</th>
										</tr>
									</thead>

									<tbody>
										{titulosContasPagar.map((titulo) => (
											<tr
												key={titulo.id}
												className="border-b hover:bg-muted/40"
											>
												<td className="px-3 py-3">
													{titulo.numeroNF || titulo.docNum || "-"}
												</td>
												<td className="px-3 py-3">
													{formatDate(titulo.dataEmissao)}
												</td>
												<td className="px-3 py-3">
													{formatDate(titulo.dataVencimento)}
												</td>
												<td className="max-w-[220px] truncate px-3 py-3">
													{titulo.fornecedor || "-"}
												</td>
												<td className="px-3 py-3 text-right">
													{formatCurrency(titulo.valorDocumento)}
												</td>
												<td className="px-3 py-3 text-right">
													{formatCurrency(titulo.valorPago)}
												</td>
												<td className="px-3 py-3 text-right font-medium">
													{formatCurrency(titulo.saldoEmAberto)}
												</td>
												<td className="px-3 py-3 text-right">
													{titulo.diasEmAberto > 0 ? titulo.diasEmAberto : "-"}
												</td>
												<td className="px-3 py-3">
													<span
														className={
															titulo.statusVencimento === "vencido"
																? "rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
																: titulo.statusVencimento === "vence_hoje"
																	? "rounded-md bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning"
																	: "rounded-md bg-success/10 px-2 py-0.5 text-xs font-medium text-success"
														}
													>
														{titulo.statusVencimento === "vencido"
															? "Vencido"
															: titulo.statusVencimento === "vence_hoje"
																? "Vence hoje"
																: "A vencer"}
													</span>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							)}
						</div>
					</div>
				</div>
			)}

			{modalContasReceberAberto && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
					<div className="flex max-h-[85vh] w-full max-w-5xl flex-col rounded-xl border bg-background shadow-2xl">
						<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
							<div>
								<h2 className="text-lg font-semibold">
									Contas a Receber em Aberto
								</h2>
								<p className="text-sm text-muted-foreground">
									Títulos em aberto no SAP para o período selecionado.
								</p>
							</div>

							<button
								type="button"
								onClick={() => setModalContasReceberAberto(false)}
								className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
							>
								<X className="h-5 w-5" />
							</button>
						</div>

						<div className="border-b px-6 py-3 text-sm text-muted-foreground">
							Empresa: <strong>{effectiveCompany}</strong> · Total de títulos:{" "}
							<strong>{titulosContasReceber.length}</strong>
						</div>

						<div className="overflow-auto p-6">
							{loadingContasReceber ? (
								<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
									<Loader2 className="h-4 w-4 animate-spin" />
									Carregando títulos...
								</div>
							) : erroContasReceber ? (
								<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
									{erroContasReceber}
								</div>
							) : titulosContasReceber.length === 0 ? (
								<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
									Nenhum título em aberto encontrado.
								</div>
							) : (
								<table className="w-full min-w-[900px] text-sm">
									<thead>
										<tr className="border-b bg-muted/60 text-left">
											<th className="px-3 py-3">NF</th>
											<th className="px-3 py-3">Emissão</th>
											<th className="px-3 py-3">Vencimento</th>
											<th className="px-3 py-3">Cliente</th>
											<th className="px-3 py-3 text-right">Valor Doc.</th>
											<th className="px-3 py-3 text-right">Valor Pago</th>
											<th className="px-3 py-3 text-right">Saldo</th>
											<th className="px-3 py-3 text-right">Dias</th>
											<th className="px-3 py-3">Status</th>
										</tr>
									</thead>

									<tbody>
										{titulosContasReceber.map((titulo) => (
											<tr
												key={titulo.id}
												className="border-b hover:bg-muted/40"
											>
												<td className="px-3 py-3">
													{titulo.numeroNF || titulo.docNum || "-"}
												</td>
												<td className="px-3 py-3">
													{formatDate(titulo.dataEmissao)}
												</td>
												<td className="px-3 py-3">
													{formatDate(titulo.dataVencimento)}
												</td>
												<td className="max-w-[220px] truncate px-3 py-3">
													{titulo.cliente || "-"}
												</td>
												<td className="px-3 py-3 text-right">
													{formatCurrency(titulo.valorDocumento)}
												</td>
												<td className="px-3 py-3 text-right">
													{formatCurrency(titulo.valorPago)}
												</td>
												<td className="px-3 py-3 text-right font-medium">
													{formatCurrency(titulo.saldoEmAberto)}
												</td>
												<td className="px-3 py-3 text-right">
													{titulo.diasEmAberto > 0 ? titulo.diasEmAberto : "-"}
												</td>
												<td className="px-3 py-3">
													<span
														className={
															titulo.statusVencimento === "vencido"
																? "rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
																: titulo.statusVencimento === "vence_hoje"
																	? "rounded-md bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning"
																	: "rounded-md bg-success/10 px-2 py-0.5 text-xs font-medium text-success"
														}
													>
														{titulo.statusVencimento === "vencido"
															? "Vencido"
															: titulo.statusVencimento === "vence_hoje"
																? "Vence hoje"
																: "A vencer"}
													</span>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							)}
						</div>
					</div>
				</div>
			)}
		{modalCaixaAberto && (
			<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
				<div className="flex max-h-[85vh] w-full max-w-5xl flex-col rounded-xl border bg-background shadow-2xl">
					<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
						<div>
							<h2 className="text-lg font-semibold">Geração de Caixa</h2>
							<p className="text-sm text-muted-foreground">
								Recebimentos de clientes (entradas) e pagamentos a fornecedores (saídas) no período.
							</p>
						</div>
						<button type="button" onClick={() => setModalCaixaAberto(false)}
							className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground">
							<X className="h-5 w-5" />
						</button>
					</div>

					<div className="border-b px-6 py-3 text-sm text-muted-foreground">
						Empresa: <strong>{effectiveCompany}</strong>
						{" "}· Entradas: <strong className="text-success">{formatCurrency(linhasCaixa.filter(l => l.tipo === "entrada").reduce((s, l) => s + l.valorTotal, 0))}</strong>
						{" "}· Saídas: <strong className="text-destructive">{formatCurrency(linhasCaixa.filter(l => l.tipo === "saida").reduce((s, l) => s + l.valorTotal, 0))}</strong>
					</div>

					<div className="overflow-auto p-6">
						{loadingCaixa ? (
							<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
								<Loader2 className="h-4 w-4 animate-spin" />
								Carregando pagamentos...
							</div>
						) : erroCaixa ? (
							<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{erroCaixa}</div>
						) : linhasCaixa.length === 0 ? (
							<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">Nenhum pagamento encontrado no período.</div>
						) : (
							<table className="w-full min-w-[750px] text-sm">
								<thead>
									<tr className="border-b bg-muted/60 text-left">
										<th className="px-3 py-3">Tipo</th>
										<th className="px-3 py-3">Doc</th>
										<th className="px-3 py-3">Data</th>
										<th className="px-3 py-3">Parceiro</th>
										<th className="px-3 py-3">Filial</th>
										<th className="px-3 py-3 text-right">Valor</th>
									</tr>
								</thead>
								<tbody>
									{linhasCaixa.map((linha) => (
										<tr key={linha.id} className="border-b hover:bg-muted/40">
											<td className="px-3 py-3">
												<span className={linha.tipo === "entrada"
													? "rounded-md bg-success/10 px-2 py-0.5 text-xs font-medium text-success"
													: "rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"}>
													{linha.tipo === "entrada" ? "Entrada" : "Saída"}
												</span>
											</td>
											<td className="px-3 py-3">{linha.docNum ?? linha.docEntry}</td>
											<td className="px-3 py-3">{formatDate(linha.docDate)}</td>
											<td className="max-w-[200px] truncate px-3 py-3">{linha.cardName || "-"}</td>
											<td className="max-w-[160px] truncate px-3 py-3">{linha.filial || "-"}</td>
											<td className={"px-3 py-3 text-right font-medium " + (linha.tipo === "entrada" ? "text-success" : "text-destructive")}>
												{linha.tipo === "saida" ? "-" : ""}{formatCurrency(linha.valorTotal)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						)}
					</div>
				</div>
			</div>
		)}

		{modalEstoqueAberto && (
			<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
				<div className="flex max-h-[85vh] w-full max-w-5xl flex-col rounded-xl border bg-background shadow-2xl">
					<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
						<div>
							<h2 className="text-lg font-semibold">Estoque por Depósito</h2>
							<p className="text-sm text-muted-foreground">
								Itens com estoque positivo extraídos do SAP, ordenados por valor.
							</p>
						</div>

						<button
							type="button"
							onClick={() => setModalEstoqueAberto(false)}
							className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
						>
							<X className="h-5 w-5" />
						</button>
					</div>

					<div className="border-b px-6 py-3 text-sm text-muted-foreground">
						Empresa: <strong>{effectiveCompany}</strong> · Total de linhas:{" "}
						<strong>{itensEstoque.length}</strong>
					</div>

					<div className="overflow-auto p-6">
						{loadingEstoque ? (
							<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
								<Loader2 className="h-4 w-4 animate-spin" />
								Carregando itens...
							</div>
						) : erroEstoque ? (
							<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
								{erroEstoque}
							</div>
						) : itensEstoque.length === 0 ? (
							<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
								Nenhum item em estoque encontrado.
							</div>
						) : (
							<table className="w-full min-w-[800px] text-sm">
								<thead>
									<tr className="border-b bg-muted/60 text-left">
										<th className="px-3 py-3">Cód. Item</th>
										<th className="px-3 py-3">Descrição</th>
										<th className="px-3 py-3">Depósito</th>
										<th className="px-3 py-3">Filial</th>
										<th className="px-3 py-3 text-right">Qtd</th>
										<th className="px-3 py-3 text-right">Preço Médio</th>
										<th className="px-3 py-3 text-right">Valor Total</th>
									</tr>
								</thead>

								<tbody>
									{itensEstoque.map((item) => (
										<tr key={item.id} className="border-b hover:bg-muted/40">
											<td className="px-3 py-3 font-mono text-xs">{item.itemCode}</td>
											<td className="max-w-[250px] truncate px-3 py-3">{item.itemName || "-"}</td>
											<td className="px-3 py-3">{item.deposito || "-"}</td>
											<td className="max-w-[180px] truncate px-3 py-3">{item.filial || "-"}</td>
											<td className="px-3 py-3 text-right">{Number(item.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}</td>
											<td className="px-3 py-3 text-right">{formatCurrency(item.precoMedio)}</td>
											<td className="px-3 py-3 text-right font-medium">{formatCurrency(item.valorTotal)}</td>
										</tr>
									))}
								</tbody>
							</table>
						)}
					</div>
				</div>
			</div>
		)}

		{modalSaldoAberto && (
			<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
				<div className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-xl border bg-background shadow-2xl">
					<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
						<div>
							<h2 className="text-lg font-semibold">Saldo Bancário (Hoje)</h2>
							<p className="text-sm text-muted-foreground">
								Contas bancárias e aplicações financeiras extraídas do SAP.
							</p>
						</div>

						<button
							type="button"
							onClick={() => setModalSaldoAberto(false)}
							className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
						>
							<X className="h-5 w-5" />
						</button>
					</div>

					<div className="border-b px-6 py-3 text-sm text-muted-foreground">
						Empresa: <strong>{effectiveCompany}</strong> · Total de contas:{" "}
						<strong>{contasSaldo.length}</strong>
					</div>

					<div className="overflow-auto p-6">
						{loadingSaldo ? (
							<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
								<Loader2 className="h-4 w-4 animate-spin" />
								Carregando contas...
							</div>
						) : erroSaldo ? (
							<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
								{erroSaldo}
							</div>
						) : contasSaldo.length === 0 ? (
							<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
								Nenhuma conta encontrada.
							</div>
						) : (
							<table className="w-full min-w-[700px] text-sm">
								<thead>
									<tr className="border-b bg-muted/60 text-left">
										<th className="px-3 py-3">Cód. Conta</th>
										<th className="px-3 py-3">Descrição</th>
										<th className="px-3 py-3">Filial</th>
										<th className="px-3 py-3">Moeda</th>
										<th className="px-3 py-3 text-right">Saldo</th>
										<th className="px-3 py-3">Referência</th>
									</tr>
								</thead>

								<tbody>
									{contasSaldo.map((conta) => (
										<tr key={conta.id} className="border-b hover:bg-muted/40">
											<td className="px-3 py-3 font-mono text-xs">{conta.acctCode}</td>
											<td className="max-w-[220px] truncate px-3 py-3">{conta.acctName || "-"}</td>
											<td className="max-w-[200px] truncate px-3 py-3">{conta.filial || "-"}</td>
											<td className="px-3 py-3">
												<span className="rounded px-1.5 py-0.5 text-xs font-medium bg-muted">
													{conta.moeda || "BRL"}
												</span>
											</td>
											<td className="px-3 py-3 text-right font-medium">
												{formatMoeda(conta.saldo, conta.moeda || "BRL")}
											</td>
											<td className="px-3 py-3">{formatDate(conta.dataReferencia)}</td>
										</tr>
									))}
								</tbody>
							</table>
						)}
					</div>
				</div>
			</div>
		)}

		{modalPvsAberto && (
			<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
				<div className="flex max-h-[85vh] w-full max-w-5xl flex-col rounded-xl border bg-background shadow-2xl">
					<div className="flex items-start justify-between gap-4 border-b px-6 py-4">
						<div>
							<h2 className="text-lg font-semibold">PVs a Faturar no Período</h2>
							<p className="text-sm text-muted-foreground">
								Pedidos de venda em aberto com data de faturamento no período selecionado
								{dadosPvs && ` — ${dadosPvs.count} pedido(s) · ${formatCurrency(dadosPvs.total)}`}
							</p>
						</div>
						<button
							type="button"
							onClick={() => setModalPvsAberto(false)}
							className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
						>
							<X className="h-5 w-5" />
						</button>
					</div>

					<div className="overflow-auto p-6">
						{loadingPvs ? (
							<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
								<Loader2 className="h-4 w-4 animate-spin" />
								Carregando pedidos...
							</div>
						) : erroPvs ? (
							<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
								{erroPvs}
							</div>
						) : !dadosPvs || dadosPvs.pvs.length === 0 ? (
							<div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
								Nenhum PV em aberto encontrado no período.
							</div>
						) : (
							<table className="w-full min-w-[700px] text-sm">
								<thead>
									<tr className="border-b bg-muted/60 text-left">
										<th className="px-3 py-3">PV Nº</th>
										<th className="px-3 py-3">Cliente</th>
										<th className="px-3 py-3">Cód. Cliente</th>
										<th className="px-3 py-3">Data do PV</th>
										<th className="px-3 py-3">Data Faturamento</th>
										<th className="px-3 py-3">Moeda</th>
										<th className="px-3 py-3 text-right">Valor Total</th>
									</tr>
								</thead>
								<tbody>
									{dadosPvs.pvs.map((pv) => (
										<tr key={pv.docNum} className="border-b hover:bg-muted/40">
											<td className="px-3 py-3 font-mono text-xs font-medium">{pv.docNum}</td>
											<td className="max-w-[240px] truncate px-3 py-3">{pv.cardName || "-"}</td>
											<td className="px-3 py-3 font-mono text-xs text-muted-foreground">{pv.cardCode}</td>
											<td className="px-3 py-3 text-muted-foreground">{formatDate(pv.docDate)}</td>
											<td className="px-3 py-3">{formatDate(pv.docDueDate)}</td>
											<td className="px-3 py-3">
												<span className="rounded px-1.5 py-0.5 text-xs font-medium bg-muted">
													{pv.docCurrency}
												</span>
											</td>
											<td className="px-3 py-3 text-right font-medium">
												{formatMoeda(pv.docTotal, pv.docCurrency)}
											</td>
										</tr>
									))}
								</tbody>
								<tfoot>
									<tr className="border-t bg-muted/30 font-semibold">
										<td colSpan={6} className="px-3 py-3 text-right text-muted-foreground">
											Total ({dadosPvs.pvs.length} PV{dadosPvs.pvs.length !== 1 ? "s" : ""})
										</td>
										<td className="px-3 py-3 text-right">{formatCurrency(dadosPvs.total)}</td>
									</tr>
								</tfoot>
							</table>
						)}
					</div>
				</div>
			</div>
		)}

		</div>
	);
};

export default ExecutiveDashboardPage;