import { useCallback, useEffect, useRef, useState } from "react";
import {
	AlertTriangle,
	CheckCircle2,
	ChevronLeft,
	ChevronRight,
	Clock,
	Loader2,
	RefreshCw,
	ServerCrash,
	Wifi,
	WifiOff,
	XCircle,
} from "lucide-react";

const PAGE_SIZE = 20;
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const API = "/api/executivo";

type SyncStatus = "success" | "partial" | "error" | "iniciado" | null;

type SyncState = {
	isRunning: boolean;
	isQueued: boolean;
	triggeredBy: "cron" | "manual" | null;
	startedAt: string | null;
	lastRunAt: string | null;
	lastStatus: SyncStatus;
	lastError: string | null;
	currentStep: string | null;
	stepErrors: { empresa: string; rotina: string; error: string }[];
};

type SyncRun = {
	id_run: number;
	empresa_id: string;
	ambiente: string;
	rotina: string;
	data_inicio: string;
	data_fim: string;
	status: "iniciado" | "sucesso" | "erro";
	total_paginas: number;
	total_documentos: number;
	total_linhas: number;
	mensagem_erro: string | null;
	iniciado_em: string;
	finalizado_em: string | null;
	duracao_s: number | null;
};

function statusBadge(status: SyncRun["status"]) {
	if (status === "sucesso")
		return <Badge className="gap-1 bg-success/15 text-success border-success/30"><CheckCircle2 className="h-3 w-3" />Sucesso</Badge>;
	if (status === "erro")
		return <Badge className="gap-1 bg-destructive/15 text-destructive border-destructive/30"><XCircle className="h-3 w-3" />Erro</Badge>;
	return <Badge className="gap-1 bg-warning/15 text-warning border-warning/30"><Loader2 className="h-3 w-3 animate-spin" />Rodando</Badge>;
}

function rotinaLabel(r: string) {
	const map: Record<string, string> = {
		faturamento: "Faturamento",
		contas_receber: "Contas a Receber",
		contas_pagar: "Contas a Pagar",
		saldo_bancario: "Saldo Bancário",
		geracao_caixa: "Geração de Caixa",
		estoque: "Estoque",
	};
	return map[r] ?? r;
}

function fmt(dt: string | null) {
	if (!dt) return "—";
	return new Intl.DateTimeFormat("pt-BR", {
		day: "2-digit",
		month: "2-digit",
		year: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	}).format(new Date(dt));
}

function fmtDuration(s: number | null) {
	if (s == null) return "—";
	if (s < 60) return `${s}s`;
	return `${Math.floor(s / 60)}m ${s % 60}s`;
}

function getAuthHeader() {
	const token = localStorage.getItem("token");
	return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function SyncMonitor() {
	const [state, setState] = useState<SyncState | null>(null);
	const [runs, setRuns] = useState<SyncRun[]>([]);
	const [loadingRuns, setLoadingRuns] = useState(true);
	const [triggerando, setTriggerando] = useState(false);
	const [connected, setConnected] = useState(true);
	const [lastPoll, setLastPoll] = useState<Date | null>(null);
	const [page, setPage] = useState(1);

	const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

	const fetchStatus = useCallback(async () => {
		try {
			const res = await fetch(`${API}/sync/status`, { headers: getAuthHeader() });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const json = await res.json();
			setState(json.data);
			setConnected(true);
			setLastPoll(new Date());
		} catch {
			setConnected(false);
		}
	}, []);

	const fetchRuns = useCallback(async () => {
		try {
			setLoadingRuns(true);
			const res = await fetch(`${API}/sync-runs?limit=150`, { headers: getAuthHeader() });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const json = await res.json();
			setRuns(json.data ?? []);
		} finally {
			setLoadingRuns(false);
		}
	}, []);

	useEffect(() => {
		fetchStatus();
		fetchRuns();

		intervalRef.current = setInterval(() => {
			fetchStatus();
			// Recarrega runs a cada 2 polls (30s) pra não sobrecarregar
			if (Math.random() < 0.5) fetchRuns();
		}, 15_000);

		return () => {
			if (intervalRef.current) clearInterval(intervalRef.current);
		};
	}, [fetchStatus, fetchRuns]);

	async function triggerSync() {
		setTriggerando(true);
		try {
			await fetch(`${API}/sync/all`, {
				method: "POST",
				headers: { "Content-Type": "application/json", ...getAuthHeader() },
			});
			await fetchStatus();
		} finally {
			setTriggerando(false);
		}
	}

	const errorsThisRun = state?.stepErrors ?? [];
	const hasErrors = runs.some((r) => r.status === "erro");

	const totalPages = Math.max(1, Math.ceil(runs.length / PAGE_SIZE));
	const safePage   = Math.min(page, totalPages);
	const runsPagina = runs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

	return (
		<div className="space-y-6">
			{/* Header */}
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div>
					<h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
						<ServerCrash className="h-5 w-5 text-primary" />
						Monitor de Sync — Executive Dashboard
					</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						Agendado diariamente às <strong>06:00</strong> · LATAM + APAC · {connected
							? <span className="inline-flex items-center gap-1 text-success"><Wifi className="h-3 w-3" />Online · atualiza a cada 15s</span>
							: <span className="inline-flex items-center gap-1 text-destructive"><WifiOff className="h-3 w-3" />Sem conexão</span>}
					</p>
					{lastPoll && (
						<p className="mt-0.5 text-xs text-muted-foreground">
							Último poll: {fmt(lastPoll.toISOString())}
						</p>
					)}
				</div>

				<div className="flex gap-2">
					<Button variant="outline" size="sm" onClick={() => { fetchStatus(); fetchRuns(); }} className="gap-1.5">
						<RefreshCw className="h-3.5 w-3.5" />
						Atualizar
					</Button>
					<Button
						size="sm"
						onClick={triggerSync}
						disabled={triggerando || state?.isRunning === true}
						className="gap-1.5"
					>
						{triggerando || state?.isRunning
							? <Loader2 className="h-3.5 w-3.5 animate-spin" />
							: <RefreshCw className="h-3.5 w-3.5" />}
						{state?.isQueued ? "Na fila" : state?.isRunning ? "Sincronizando..." : "Rodar agora"}
					</Button>
				</div>
			</div>

			{/* Status atual */}
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<StatusCard
					label="Estado"
					value={
						state?.isRunning
							? "Executando"
							: state?.isQueued
							? "Na fila"
							: state?.lastStatus === "success"
							? "Sucesso"
							: state?.lastStatus === "partial"
							? "Parcial"
							: state?.lastStatus === "error"
							? "Erro"
							: "Aguardando"
					}
					color={
						state?.isRunning || state?.isQueued
							? "warning"
							: state?.lastStatus === "success"
							? "success"
							: state?.lastStatus === "partial"
							? "warning"
							: state?.lastStatus === "error"
							? "danger"
							: "muted"
					}
					icon={
						state?.isRunning
							? <Loader2 className="h-4 w-4 animate-spin" />
							: state?.lastStatus === "success"
							? <CheckCircle2 className="h-4 w-4" />
							: state?.lastStatus === "error" || state?.lastStatus === "partial"
							? <AlertTriangle className="h-4 w-4" />
							: <Clock className="h-4 w-4" />
					}
				/>
				<StatusCard label="Etapa atual" value={state?.currentStep ?? "—"} color="muted" />
				<StatusCard label="Última execução" value={fmt(state?.lastRunAt ?? null)} color="muted" />
				<StatusCard
					label="Disparado por"
					value={state?.triggeredBy === "cron" ? "Cron (06:00)" : state?.triggeredBy === "manual" ? "Manual" : "—"}
					color="muted"
				/>
			</div>

			{/* Erros da execução atual */}
			{errorsThisRun.length > 0 && (
				<div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 space-y-2">
					<p className="text-sm font-medium text-destructive flex items-center gap-2">
						<XCircle className="h-4 w-4" />
						{errorsThisRun.length} etapa(s) com erro na execução atual
					</p>
					{errorsThisRun.map((e, i) => (
						<div key={i} className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
							<span className="font-medium">{e.rotina} ({e.empresa})</span>
							<span className="text-destructive/70"> — {e.error}</span>
						</div>
					))}
				</div>
			)}

			{/* Aviso se há erros no histórico recente */}
			{!state?.isRunning && hasErrors && errorsThisRun.length === 0 && (
				<div className="rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning flex items-center gap-2">
					<AlertTriangle className="h-4 w-4 shrink-0" />
					Há execuções com erro no histórico recente. Verifique a tabela abaixo.
				</div>
			)}

			{/* Tabela de histórico */}
			<div className="rounded-xl border bg-card">
				<div className="flex items-center justify-between border-b px-5 py-3">
					<p className="text-sm font-medium">Histórico de execuções</p>
					<p className="text-xs text-muted-foreground">
						{totalPages > 1
							? `${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, runs.length)} de ${runs.length} registros`
							: `${runs.length} registros`}
					</p>
				</div>

				{loadingRuns ? (
					<div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
						<Loader2 className="h-4 w-4 animate-spin" />
						Carregando...
					</div>
				) : runs.length === 0 ? (
					<div className="py-12 text-center text-sm text-muted-foreground">
						Nenhuma execução registrada.
					</div>
				) : (
					<div className="overflow-auto">
						<table className="w-full min-w-[900px] text-sm">
							<thead>
								<tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
									<th className="px-4 py-3">#</th>
									<th className="px-4 py-3">Empresa</th>
									<th className="px-4 py-3">Rotina</th>
									<th className="px-4 py-3">Status</th>
									<th className="px-4 py-3 text-right">Docs</th>
									<th className="px-4 py-3 text-right">Linhas</th>
									<th className="px-4 py-3 text-right">Duração</th>
									<th className="px-4 py-3">Iniciado em</th>
									<th className="px-4 py-3">Erro</th>
								</tr>
							</thead>
							<tbody>
								{runsPagina.map((run) => (
									<tr
										key={run.id_run}
										className={cn(
											"border-b last:border-0 hover:bg-muted/30",
											run.status === "erro" && "bg-destructive/5",
										)}
									>
										<td className="px-4 py-2.5 text-muted-foreground text-xs">{run.id_run}</td>
										<td className="px-4 py-2.5 font-medium">{run.empresa_id}</td>
										<td className="px-4 py-2.5">{rotinaLabel(run.rotina)}</td>
										<td className="px-4 py-2.5">{statusBadge(run.status)}</td>
										<td className="px-4 py-2.5 text-right tabular-nums">{run.total_documentos.toLocaleString("pt-BR")}</td>
										<td className="px-4 py-2.5 text-right tabular-nums">{run.total_linhas.toLocaleString("pt-BR")}</td>
										<td className="px-4 py-2.5 text-right text-muted-foreground">{fmtDuration(run.duracao_s)}</td>
										<td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">{fmt(run.iniciado_em)}</td>
										<td className="px-4 py-2.5 max-w-[280px]">
											{run.mensagem_erro ? (
												<span className="text-xs text-destructive line-clamp-2" title={run.mensagem_erro}>
													{run.mensagem_erro}
												</span>
											) : (
												<span className="text-xs text-muted-foreground">—</span>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}

				{totalPages > 1 && (
					<div className="flex items-center justify-between border-t px-5 py-3">
						<p className="text-xs text-muted-foreground">
							{(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, runs.length)} de {runs.length} registros
						</p>
						<div className="flex items-center gap-1">
							<Button
								variant="outline" size="sm" className="h-7 w-7 p-0"
								disabled={safePage === 1}
								onClick={() => setPage((p) => p - 1)}
							>
								<ChevronLeft className="h-3.5 w-3.5" />
							</Button>
							<span className="px-2 text-xs">{safePage} / {totalPages}</span>
							<Button
								variant="outline" size="sm" className="h-7 w-7 p-0"
								disabled={safePage === totalPages}
								onClick={() => setPage((p) => p + 1)}
							>
								<ChevronRight className="h-3.5 w-3.5" />
							</Button>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}

function StatusCard({
	label,
	value,
	color,
	icon,
}: {
	label: string;
	value: string;
	color: "success" | "warning" | "danger" | "muted";
	icon?: React.ReactNode;
}) {
	const colorMap = {
		success: "text-success",
		warning: "text-warning",
		danger: "text-destructive",
		muted: "text-foreground",
	};

	return (
		<div className="rounded-xl border bg-card px-4 py-3">
			<p className="text-xs text-muted-foreground">{label}</p>
			<p className={cn("mt-1 text-sm font-semibold flex items-center gap-1.5 truncate", colorMap[color])}>
				{icon}
				{value}
			</p>
		</div>
	);
}
