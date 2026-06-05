import { useState } from "react";
import {
	AlertTriangle,
	CheckCircle2,
	ChevronDown,
	ChevronUp,
	Loader2,
	Play,
	XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// ─── Tipos ────────────────────────────────────────────────────────────────────

type ParamType = "text" | "date" | "select";

type ParamDef = {
	key: string;
	label: string;
	type: ParamType;
	defaultValue: string;
	options?: { value: string; label: string }[];
	width?: "sm" | "md" | "lg";
};

type SyncDef = {
	id: string;
	label: string;
	description: string;
	group: string;
	buildRequest: (params: Record<string, string>) => { url: string; body?: object };
	params: ParamDef[];
	requiresAuth: boolean;
	warning?: string;
};

type RunResult = {
	ok: boolean;
	summary: string;
	raw?: object;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function today() {
	return new Date().toISOString().split("T")[0];
}
function yearStart() {
	return `${new Date().getFullYear()}-01-01`;
}

// ─── Definição dos syncs ──────────────────────────────────────────────────────

const SYNCS: SyncDef[] = [
	// ── Executive Dashboard ─────────────────────────────────────────────────────
	{
		id: "exec-all",
		label: "Sync Completo (LATAM + APAC)",
		description: "Executa todos os módulos em sequência para ambas as empresas. Se já estiver rodando, enfileira.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [],
		buildRequest: () => ({ url: "/api/executivo/sync/all", body: {} }),
	},
	{
		id: "exec-fat-latam",
		label: "Faturamento — LATAM",
		description: "Extrai notas fiscais e linhas de faturamento do SAP LATAM para o período selecionado.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [
			{ key: "dataInicio", label: "Data início", type: "date", defaultValue: yearStart(), width: "md" },
			{ key: "dataFim", label: "Data fim", type: "date", defaultValue: today(), width: "md" },
		],
		buildRequest: (p) => ({
			url: "/api/executivo/sync/faturamento",
			body: { empresaId: "LATAM", ambiente: "PRD", dataInicio: p.dataInicio, dataFim: p.dataFim },
		}),
	},
	{
		id: "exec-fat-apac",
		label: "Faturamento — APAC",
		description: "Extrai notas fiscais e linhas de faturamento do SAP APAC para o período selecionado.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [
			{ key: "dataInicio", label: "Data início", type: "date", defaultValue: yearStart(), width: "md" },
			{ key: "dataFim", label: "Data fim", type: "date", defaultValue: today(), width: "md" },
		],
		buildRequest: (p) => ({
			url: "/api/executivo/sync/faturamento",
			body: { empresaId: "APAC", ambiente: "PRD", dataInicio: p.dataInicio, dataFim: p.dataFim },
		}),
	},
	{
		id: "exec-ar-latam",
		label: "Contas a Receber — LATAM",
		description: "Sincroniza títulos A/R em aberto do SAP LATAM.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [],
		buildRequest: () => ({ url: "/api/executivo/sync/contas-receber", body: { empresaId: "LATAM", ambiente: "PRD" } }),
	},
	{
		id: "exec-ar-apac",
		label: "Contas a Receber — APAC",
		description: "Sincroniza títulos A/R em aberto do SAP APAC.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [],
		buildRequest: () => ({ url: "/api/executivo/sync/contas-receber", body: { empresaId: "APAC", ambiente: "PRD" } }),
	},
	{
		id: "exec-ap-latam",
		label: "Contas a Pagar — LATAM",
		description: "Sincroniza títulos A/P em aberto do SAP LATAM.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [],
		buildRequest: () => ({ url: "/api/executivo/sync/contas-pagar", body: { empresaId: "LATAM", ambiente: "PRD" } }),
	},
	{
		id: "exec-ap-apac",
		label: "Contas a Pagar — APAC",
		description: "Sincroniza títulos A/P em aberto do SAP APAC.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [],
		buildRequest: () => ({ url: "/api/executivo/sync/contas-pagar", body: { empresaId: "APAC", ambiente: "PRD" } }),
	},
	{
		id: "exec-saldo-latam",
		label: "Saldo Bancário — LATAM",
		description: "Extrai contas bancárias e aplicações do Plano de Contas SAP LATAM.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [],
		buildRequest: () => ({ url: "/api/executivo/sync/saldo-bancario", body: { empresaId: "LATAM", ambiente: "PRD" } }),
	},
	{
		id: "exec-saldo-apac",
		label: "Saldo Bancário — APAC",
		description: "Extrai contas bancárias e aplicações do Plano de Contas SAP APAC.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [],
		buildRequest: () => ({ url: "/api/executivo/sync/saldo-bancario", body: { empresaId: "APAC", ambiente: "PRD" } }),
	},
	{
		id: "exec-caixa-latam",
		label: "Geração de Caixa — LATAM",
		description: "Sincroniza recebimentos e pagamentos (IncomingPayments / OutgoingPayments) LATAM.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [
			{ key: "dataInicio", label: "Data início", type: "date", defaultValue: yearStart(), width: "md" },
			{ key: "dataFim", label: "Data fim", type: "date", defaultValue: today(), width: "md" },
		],
		buildRequest: (p) => ({
			url: "/api/executivo/sync/geracao-caixa",
			body: { empresaId: "LATAM", ambiente: "PRD", dataInicio: p.dataInicio, dataFim: p.dataFim },
		}),
	},
	{
		id: "exec-caixa-apac",
		label: "Geração de Caixa — APAC",
		description: "Sincroniza recebimentos e pagamentos (IncomingPayments / OutgoingPayments) APAC.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [
			{ key: "dataInicio", label: "Data início", type: "date", defaultValue: yearStart(), width: "md" },
			{ key: "dataFim", label: "Data fim", type: "date", defaultValue: today(), width: "md" },
		],
		buildRequest: (p) => ({
			url: "/api/executivo/sync/geracao-caixa",
			body: { empresaId: "APAC", ambiente: "PRD", dataInicio: p.dataInicio, dataFim: p.dataFim },
		}),
	},
	{
		id: "exec-estoque-latam",
		label: "Estoque — LATAM",
		description: "Sincroniza estoque em depósitos de terceiros (_TERCE) do SAP LATAM.",
		group: "Executive Dashboard",
		requiresAuth: true,
		params: [],
		buildRequest: () => ({ url: "/api/executivo/sync/estoque", body: { empresaId: "LATAM", ambiente: "PRD" } }),
	},

	// ── SAP Estoque ─────────────────────────────────────────────────────────────
	{
		id: "sap-instock-from-hub",
		label: "InStock → Auditoria",
		description: "Busca InStock do SAP e persiste na tabela sap_stock para trilha de auditoria.",
		group: "SAP Estoque",
		requiresAuth: false,
		params: [
			{ key: "warehouse", label: "Depósito", type: "text", defaultValue: "01", width: "sm" },
			{
				key: "includeZero",
				label: "Incluir zerados",
				type: "select",
				defaultValue: "true",
				options: [{ value: "true", label: "Sim" }, { value: "false", label: "Não" }],
				width: "sm",
			},
		],
		buildRequest: (p) => ({
			url: `/api/sap/sync/instock-from-hub?warehouse=${encodeURIComponent(p.warehouse)}&includeZero=${p.includeZero}`,
		}),
	},
	{
		id: "sap-instock-to-hub",
		label: "InStock → Hub (Disponível)",
		description: "Sincroniza InStock SAP → estoque_produtos.disponivel. Recalcula disponível deduzindo reservado e em negociação.",
		group: "SAP Estoque",
		requiresAuth: false,
		params: [
			{ key: "warehouse", label: "Depósito", type: "text", defaultValue: "01", width: "sm" },
		],
		buildRequest: (p) => ({
			url: `/api/sap/sync/instock-to-hub?warehouse=${encodeURIComponent(p.warehouse)}`,
		}),
	},
	{
		id: "sap-committed-to-hub",
		label: "Committed → Hub (Reservado)",
		description: "Sincroniza Committed SAP → estoque_produtos.reservado. Atualiza estoque reservado e loga alterações.",
		group: "SAP Estoque",
		requiresAuth: false,
		params: [
			{ key: "warehouse", label: "Depósito", type: "text", defaultValue: "01", width: "sm" },
		],
		buildRequest: (p) => ({
			url: `/api/sap/sync/committed-to-hub?warehouse=${encodeURIComponent(p.warehouse)}`,
		}),
	},
	{
		id: "sap-committed-from-hub",
		label: "Committed → Auditoria",
		description: "Busca Committed do SAP e persiste na tabela sap_committed para trilha de auditoria.",
		group: "SAP Estoque",
		requiresAuth: false,
		params: [
			{ key: "warehouse", label: "Depósito", type: "text", defaultValue: "01", width: "sm" },
			{
				key: "includeZero",
				label: "Incluir zerados",
				type: "select",
				defaultValue: "true",
				options: [{ value: "true", label: "Sim" }, { value: "false", label: "Não" }],
				width: "sm",
			},
		],
		buildRequest: (p) => ({
			url: `/api/sap/sync/committed-from-hub?warehouse=${encodeURIComponent(p.warehouse)}&includeZero=${p.includeZero}`,
		}),
	},

	// ── SAP Importações ─────────────────────────────────────────────────────────
	{
		id: "sap-importacoes",
		label: "Purchase Orders → Importações",
		description: "Sincroniza POs do SAP com a tabela de importações. Auto-fecha no Hub POs encerradas no SAP. Recalcula em_transito.",
		group: "SAP Importações",
		requiresAuth: false,
		params: [
			{ key: "prefix", label: "Prefixo", type: "text", defaultValue: "TS", width: "sm" },
			{
				key: "onlyOpen",
				label: "Só abertas",
				type: "select",
				defaultValue: "true",
				options: [{ value: "true", label: "Sim" }, { value: "false", label: "Não (todas)" }],
				width: "sm",
			},
		],
		buildRequest: (p) => ({
			url: `/api/sap-importacoes/sync/purchase-orders?prefix=${encodeURIComponent(p.prefix)}&onlyOpen=${p.onlyOpen}`,
		}),
	},

	// ── SAP Clientes ─────────────────────────────────────────────────────────────
	{
		id: "sap-clientes",
		label: "Business Partners → Clientes",
		description: "Sincroniza clientes (BusinessPartners) do SAP Service Layer com sap_clientes_cache.",
		group: "SAP Clientes",
		requiresAuth: false,
		params: [
			{ key: "pageSize", label: "Página", type: "text", defaultValue: "200", width: "sm" },
			{ key: "concurrency", label: "Threads", type: "text", defaultValue: "8", width: "sm" },
		],
		buildRequest: (p) => ({
			url: "/api/sap/sync/clientes",
			body: { pageSize: Number(p.pageSize), concurrency: Number(p.concurrency) },
		}),
	},

	// ── Fidelidade ───────────────────────────────────────────────────────────────
	{
		id: "fidelidade-sap",
		label: "A/R Invoices → Fidelidade",
		description: "Calcula e atualiza métricas de fidelidade (ticket médio, frequência, dias entre notas) a partir das notas SAP.",
		group: "Fidelidade",
		requiresAuth: false,
		params: [
			{ key: "pageSize", label: "Página", type: "text", defaultValue: "200", width: "sm" },
			{ key: "yearsBack", label: "Anos atrás", type: "text", defaultValue: "5", width: "sm" },
		],
		buildRequest: (p) => ({
			url: "/api/admin/fidelidade/sync-sap",
			body: { pageSize: Number(p.pageSize), yearsBack: Number(p.yearsBack) },
		}),
	},

	// ── Wallet ───────────────────────────────────────────────────────────────────
	{
		id: "wallet",
		label: "SAP Orders → Wallet",
		description: "Lê pedidos do SAP, aplica regras de validação e persiste em sap_wallet_orders.",
		group: "Wallet",
		requiresAuth: false,
		params: [],
		buildRequest: () => ({ url: "/api/sync/wallet" }),
	},
];

// ─── Utilitários ──────────────────────────────────────────────────────────────

const GROUPS = [...new Set(SYNCS.map((s) => s.group))];

function summarizeResult(data: unknown): string {
	if (!data || typeof data !== "object") return "Concluído";
	const d = data as Record<string, unknown>;

	const parts: string[] = [];
	if (d.data && typeof d.data === "object") {
		const inner = d.data as Record<string, unknown>;
		if (inner.totalLinhas != null)    parts.push(`${Number(inner.totalLinhas).toLocaleString("pt-BR")} linhas`);
		if (inner.totalDocumentos != null) parts.push(`${Number(inner.totalDocumentos).toLocaleString("pt-BR")} docs`);
		if (inner.linhasInseridas != null) parts.push(`${Number(inner.linhasInseridas).toLocaleString("pt-BR")} linhas inseridas`);
		if (inner.titulosInseridos != null) parts.push(`${Number(inner.titulosInseridos).toLocaleString("pt-BR")} títulos`);
		if (inner.status != null)          parts.push(String(inner.status));
		if (inner.message != null)         parts.push(String(inner.message));
	}
	if (d.status === "queued")   return "Enfileirado — será executado ao término do sync atual";
	if (d.status === "started")  return "Iniciado em background";
	if (d.message)               parts.push(String(d.message));
	if (d.meta && typeof d.meta === "object") {
		const m = d.meta as Record<string, unknown>;
		if (m.updated != null) parts.push(`${m.updated} atualizados`);
		if (m.inserted != null) parts.push(`${m.inserted} inseridos`);
	}
	return parts.length > 0 ? parts.join(" · ") : "Concluído";
}

// ─── Componente SyncCard ──────────────────────────────────────────────────────

function SyncCard({ sync }: { sync: SyncDef }) {
	const [params, setParams] = useState<Record<string, string>>(
		Object.fromEntries(sync.params.map((p) => [p.key, p.defaultValue]))
	);
	const [running, setRunning] = useState(false);
	const [result, setResult] = useState<RunResult | null>(null);
	const [expanded, setExpanded] = useState(false);

	async function run() {
		setRunning(true);
		setResult(null);
		try {
			const { url, body } = sync.buildRequest(params);
			const headers: Record<string, string> = { "Content-Type": "application/json" };
			if (sync.requiresAuth) {
				const token = localStorage.getItem("token");
				if (token) headers["Authorization"] = `Bearer ${token}`;
			}
			const res = await fetch(url, {
				method: "POST",
				headers,
				body: body !== undefined ? JSON.stringify(body) : undefined,
			});
			const json = await res.json().catch(() => ({}));
			if (!res.ok || json.success === false) {
				setResult({ ok: false, summary: json.message || json.error || `HTTP ${res.status}`, raw: json });
			} else {
				setResult({ ok: true, summary: summarizeResult(json), raw: json });
			}
		} catch (err) {
			setResult({ ok: false, summary: err instanceof Error ? err.message : "Erro desconhecido" });
		} finally {
			setRunning(false);
		}
	}

	const widthClass = { sm: "w-28", md: "w-36", lg: "w-52" } as const;

	return (
		<div
			className={cn(
				"rounded-xl border bg-card transition-colors",
				result?.ok === false && "border-destructive/30 bg-destructive/5",
				result?.ok === true && "border-success/30",
			)}
		>
			<div className="flex items-start gap-3 p-4">
				{/* Info */}
				<div className="flex-1 min-w-0">
					<div className="flex items-center gap-2 flex-wrap">
						<p className="text-sm font-medium leading-tight">{sync.label}</p>
						{sync.requiresAuth && (
							<span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">JWT</span>
						)}
					</div>
					<p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">{sync.description}</p>

					{/* Params */}
					{sync.params.length > 0 && (
						<div className="mt-3 flex flex-wrap gap-2">
							{sync.params.map((p) => (
								<label key={p.key} className="flex flex-col gap-0.5">
									<span className="text-[10px] text-muted-foreground uppercase tracking-wide">{p.label}</span>
									{p.type === "select" ? (
										<select
											value={params[p.key]}
											onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
											className={cn(
												"h-7 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring",
												widthClass[p.width ?? "md"]
											)}
										>
											{p.options!.map((o) => (
												<option key={o.value} value={o.value}>{o.label}</option>
											))}
										</select>
									) : (
										<input
											type={p.type === "date" ? "date" : "text"}
											value={params[p.key]}
											onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
											className={cn(
												"h-7 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-1 focus:ring-ring",
												widthClass[p.width ?? "md"]
											)}
										/>
									)}
								</label>
							))}
						</div>
					)}

					{/* Result */}
					{result && (
						<div
							className={cn(
								"mt-3 flex items-start gap-2 rounded-md px-3 py-2 text-xs",
								result.ok
									? "bg-success/10 text-success"
									: "bg-destructive/10 text-destructive"
							)}
						>
							{result.ok
								? <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
								: <XCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />}
							<span className="leading-relaxed">{result.summary}</span>
							{result.raw && (
								<button
									type="button"
									onClick={() => setExpanded((v) => !v)}
									className="ml-auto shrink-0 opacity-60 hover:opacity-100"
									title="Ver resposta completa"
								>
									{expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
								</button>
							)}
						</div>
					)}
					{expanded && result?.raw && (
						<pre className="mt-1 max-h-40 overflow-auto rounded-md bg-muted/60 p-2 text-[10px] text-muted-foreground">
							{JSON.stringify(result.raw, null, 2)}
						</pre>
					)}
				</div>

				{/* Run button */}
				<Button
					size="sm"
					onClick={run}
					disabled={running}
					className="shrink-0 gap-1.5"
				>
					{running
						? <Loader2 className="h-3.5 w-3.5 animate-spin" />
						: <Play className="h-3.5 w-3.5" />}
					{running ? "Rodando..." : "Rodar"}
				</Button>
			</div>
		</div>
	);
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function SyncControlPanel() {
	const [search, setSearch] = useState("");

	const filtered = SYNCS.filter(
		(s) =>
			s.label.toLowerCase().includes(search.toLowerCase()) ||
			s.description.toLowerCase().includes(search.toLowerCase()) ||
			s.group.toLowerCase().includes(search.toLowerCase())
	);

	const filteredGroups = GROUPS.filter((g) => filtered.some((s) => s.group === g));

	return (
		<div className="space-y-6">
			{/* Header */}
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h1 className="text-xl font-semibold text-foreground">Painel de Controle — Syncs</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						{SYNCS.length} syncs disponíveis · Execute manualmente qualquer integração SAP
					</p>
				</div>
				<div className="flex items-center gap-2">
					<AlertTriangle className="h-4 w-4 text-warning shrink-0" />
					<p className="text-xs text-warning">
						Syncs de estoque sobrescrevem dados em produção. Use com cuidado.
					</p>
				</div>
			</div>

			{/* Busca */}
			<input
				type="text"
				placeholder="Filtrar syncs..."
				value={search}
				onChange={(e) => setSearch(e.target.value)}
				className="h-9 w-full max-w-sm rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
			/>

			{/* Grupos */}
			{filteredGroups.map((group) => {
				const groupSyncs = filtered.filter((s) => s.group === group);

				return (
					<section key={group}>
						<div className="mb-3 flex items-center gap-3">
							<h2 className="text-sm font-semibold text-foreground">{group}</h2>
							<span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
								{groupSyncs.length}
							</span>
							<div className="flex-1 border-t border-border/60" />
						</div>
						<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
							{groupSyncs.map((sync) => (
								<SyncCard key={sync.id} sync={sync} />
							))}
						</div>
					</section>
				);
			})}

			{filteredGroups.length === 0 && (
				<div className="rounded-xl border py-12 text-center text-sm text-muted-foreground">
					Nenhum sync encontrado para "<strong>{search}</strong>".
				</div>
			)}
		</div>
	);
}
