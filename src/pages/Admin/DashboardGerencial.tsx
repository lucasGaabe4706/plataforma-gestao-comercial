// src/pages/Admin/DashboardGerencial.tsx
import { useEffect, useMemo, useState } from "react";
import {
	BarChart3,
	CheckCircle2,
	Clock,
	Eye,
	FileText,
	Loader2,
	RefreshCcw,
	Star,
	TrendingUp,
	UserRound,
	XCircle,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/apiFetch";
import { cn } from "@/lib/utils";

type PeriodoTipo = "7d" | "30d" | "custom";
type AbaAtiva = "indicadores" | "propostas" | "orcamentos" | "oportunidades";

type FunilOrcamentos = {
	total_orcamentos: number;
	com_favoritos: number;
	convertidos: number;
	rejeitados: number;
	propostas_fechadas: number;
	valor_fechado: number;
};

type Oportunidade = {
	id_item_orcamento: number;
	id_orcamento: number;
	numero_orcamento: string;
	id_produto: number;
	part_number: string | null;
	nome_produto: string;
	descricao: string | null;
	quantidade: number;
	preco_base: number;
	preco_vendedor: number | null;
	total_item: number;
	nome_cliente: string | null;
	cpf_cnpj: string | null;
	email_cliente: string | null;
	telefone_cliente: string | null;
	status: string;
	id_vendedor: number;
	nome_vendedor: string;
	criado_em: string;
};

type VendedorOportunidade = { id: number; nome: string };

type OrcamentoDetalhe = {
	id_orcamento: number;
	numero_orcamento: string;
	nome_cliente: string | null;
	cpf_cnpj: string | null;
	email_cliente: string | null;
	telefone_cliente: string | null;
	cep: string | null;
	logradouro: string | null;
	numero: string | null;
	complemento: string | null;
	bairro: string | null;
	cidade: string | null;
	uf: string | null;
	valor_total: number;
	observacoes: string | null;
	status: string;
	id_vendedor: number;
	nome_vendedor: string;
	criado_em: string;
	proposta_numero: string | null;
	proposta_id: number | null;
	itens: {
		id_item_orcamento: number;
		id_produto: number;
		part_number: string | null;
		nome_produto: string;
		descricao: string | null;
		quantidade: number;
		preco_base: number;
		preco_vendedor: number | null;
		total_item: number;
		favorito: number;
	}[];
};

type DashboardResponse = {
	periodo: {
		tipo: PeriodoTipo;
		label: string;
		dataInicio: string | null;
		dataFim: string | null;
	};
	resumo: {
		totalPropostas: number;
		aprovadas: number;
		recusadas: number;
		pendentes: number;
		expiradas: number;
		taxaConversao: number;
		valorTotalPropostas: number;
		valorTotalAprovadas: number;
	};
	porStatus: {
		status: string;
		quantidade: number;
		valorTotal: number;
	}[];
	porDia: {
		data: string;
		total: number;
		aprovadas: number;
		recusadas: number;
		pendentes: number;
	}[];
};

type VendedorGerencial = {
	id: number | null;
	nome: string | null;
	foto: string | null;
};

type RegistroGerencial = {
	id: number;
	numero: string | null;
	cliente: string | null;
	cpfCnpj: string | null;
	vendedor: VendedorGerencial | null;
	valorTotal: number;
	status: string;
	pdfPath: string | null;
	criadoEm: string;
	totalItens: number;
};

type VendedorResumo = {
	chave: string;
	id: number | null;
	nome: string;
	foto: string | null;
	totalRegistros: number;
	valorTotal: number;
};

function formatCurrency(value: number) {
	return new Intl.NumberFormat("pt-BR", {
		style: "currency",
		currency: "BRL",
	}).format(value || 0);
}

function formatPercent(value: number) {
	return `${Number(value || 0).toFixed(2).replace(".", ",")}%`;
}

function formatDate(value: string | null) {
	if (!value) return "-";
	return new Date(value).toLocaleDateString("pt-BR");
}

function formatStatus(status: string) {
	const labels: Record<string, string> = {
		ativa: "Ativa",
		em_aprovacao: "Em aprovação",
		em_negociacao: "Em negociação",
		aprovada_cliente: "Aprovada pelo cliente",
		rejeitada_cliente: "Rejeitada pelo cliente",
		rejeitada_gestor: "Rejeitada pelo gestor",
		para_faturar: "Para faturar",
		faturamento_enviado: "Faturamento enviado",
		expirada: "Expirada",
		gerado: "Gerado",
		cancelado: "Cancelado",
	};

	return labels[status] || status;
}

function getMaxChartValue(data: DashboardResponse["porDia"]) {
	const max = Math.max(...data.map((item) => item.total), 0);
	return max <= 0 ? 1 : max;
}

function getInitials(nome: string | null | undefined) {
	if (!nome) return "?";

	const partes = nome.trim().split(" ").filter(Boolean);

	if (partes.length === 1) {
		return partes[0].substring(0, 2).toUpperCase();
	}

	return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

function getVendedorChave(registro: RegistroGerencial) {
	const id = registro.vendedor?.id;

	if (id) return String(id);

	return registro.vendedor?.nome || "sem-vendedor";
}

function getVendedorNome(registro: RegistroGerencial) {
	return registro.vendedor?.nome || "Sem vendedor";
}

function getArquivoUrl(path: string | null) {
	if (!path) return null;

	if (path.startsWith("http://") || path.startsWith("https://")) {
		return path;
	}

	const baseUrl = import.meta.env.VITE_API_URL || "";

	return `${baseUrl}${path}`;
}

function montarResumoVendedores(registros: RegistroGerencial[]) {
	const mapa = new Map<string, VendedorResumo>();

	registros.forEach((registro) => {
		const chave = getVendedorChave(registro);
		const existente = mapa.get(chave);

		if (existente) {
			existente.totalRegistros += 1;
			existente.valorTotal += Number(registro.valorTotal || 0);
			return;
		}

		mapa.set(chave, {
			chave,
			id: registro.vendedor?.id || null,
			nome: getVendedorNome(registro),
			foto: registro.vendedor?.foto || null,
			totalRegistros: 1,
			valorTotal: Number(registro.valorTotal || 0),
		});
	});

	return Array.from(mapa.values()).sort(
		(a, b) => b.valorTotal - a.valorTotal
	);
}

export default function DashboardGerencial() {
	const [periodo, setPeriodo] = useState<PeriodoTipo>("30d");
	const [dataInicio, setDataInicio] = useState("");
	const [dataFim, setDataFim] = useState("");
	const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
	const [propostasLista, setPropostasLista] = useState<RegistroGerencial[]>([]);
	const [orcamentosLista, setOrcamentosLista] = useState<RegistroGerencial[]>([]);
	const [oportunidades, setOportunidades] = useState<Oportunidade[]>([]);
	const [vendedoresOportunidades, setVendedoresOportunidades] = useState<VendedorOportunidade[]>([]);
	const [vendedorOportunidadeSelecionado, setVendedorOportunidadeSelecionado] = useState<number | null>(null);
	const [funil, setFunil] = useState<FunilOrcamentos | null>(null);
	const [detalheOrcamento, setDetalheOrcamento] = useState<OrcamentoDetalhe | null>(null);
	const [loadingDetalhe, setLoadingDetalhe] = useState(false);
	const [abaAtiva, setAbaAtiva] = useState<AbaAtiva>("indicadores");
	const [vendedorPropostasSelecionado, setVendedorPropostasSelecionado] =
		useState("todos");
	const [vendedorOrcamentosSelecionado, setVendedorOrcamentosSelecionado] =
		useState("todos");
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");

	const maxChartValue = useMemo(() => {
		return getMaxChartValue(dashboard?.porDia || []);
	}, [dashboard]);

	const vendedoresPropostas = useMemo(() => {
		return montarResumoVendedores(propostasLista);
	}, [propostasLista]);

	const vendedoresOrcamentos = useMemo(() => {
		return montarResumoVendedores(orcamentosLista);
	}, [orcamentosLista]);

	const propostasFiltradas = useMemo(() => {
		if (vendedorPropostasSelecionado === "todos") return propostasLista;

		return propostasLista.filter(
			(proposta) => getVendedorChave(proposta) === vendedorPropostasSelecionado
		);
	}, [propostasLista, vendedorPropostasSelecionado]);

	const orcamentosFiltrados = useMemo(() => {
		if (vendedorOrcamentosSelecionado === "todos") return orcamentosLista;

		return orcamentosLista.filter(
			(orcamento) =>
				getVendedorChave(orcamento) === vendedorOrcamentosSelecionado
		);
	}, [orcamentosLista, vendedorOrcamentosSelecionado]);

	const oportunidadesFiltradas = useMemo(() => {
		if (!vendedorOportunidadeSelecionado) return oportunidades;
		return oportunidades.filter((op) => op.id_vendedor === vendedorOportunidadeSelecionado);
	}, [oportunidades, vendedorOportunidadeSelecionado]);

	function montarParametrosPeriodo() {
		const params = new URLSearchParams();
		params.set("periodo", periodo);

		if (periodo === "custom") {
			if (!dataInicio || !dataFim) {
				throw new Error("Informe a data inicial e a data final.");
			}

			params.set("dataInicio", dataInicio);
			params.set("dataFim", dataFim);
		}

		return params;
	}

	async function carregarDashboard() {
		const params = montarParametrosPeriodo();

		const data = await apiFetch(
			`/api/dashboard-gerencial/propostas?${params.toString()}`
		);

		setDashboard(data);
	}

	async function carregarPropostas() {
		const params = montarParametrosPeriodo();

		const response = await apiFetch(
			`/api/dashboard-gerencial/propostas/lista?${params.toString()}`
		);

		setPropostasLista(response.data || []);
	}

	async function carregarOrcamentos() {
		const params = montarParametrosPeriodo();

		const response = await apiFetch(
			`/api/dashboard-gerencial/orcamentos/lista?${params.toString()}`
		);

		setOrcamentosLista(response.data || []);
	}

	async function carregarOportunidades() {
		const params = montarParametrosPeriodo();

		const [resOp, resFunil] = await Promise.all([
			apiFetch(`/api/dashboard-gerencial/oportunidades?${params.toString()}`),
			apiFetch(`/api/dashboard-gerencial/funil-orcamentos?${params.toString()}`),
		]);

		setOportunidades(resOp.oportunidades || []);
		setVendedoresOportunidades(resOp.vendedores || []);
		setVendedorOportunidadeSelecionado(null);
		setFunil(resFunil.funil ?? null);
	}

	async function abrirDetalhe(idOrcamento: number) {
		setLoadingDetalhe(true);
		try {
			const data = await apiFetch(`/api/dashboard-gerencial/orcamento/${idOrcamento}`);
			setDetalheOrcamento(data.orcamento ?? null);
		} catch {
			setDetalheOrcamento(null);
		} finally {
			setLoadingDetalhe(false);
		}
	}

	async function carregarTudo() {
		try {
			setLoading(true);
			setError("");

			await Promise.all([
				carregarDashboard(),
				carregarPropostas(),
				carregarOrcamentos(),
				carregarOportunidades(),
			]);
		} catch (err) {
			console.error("Erro ao carregar dashboard gerencial:", err);

			setError(
				err instanceof Error
					? err.message
					: "Erro ao carregar dashboard gerencial."
			);
		} finally {
			setLoading(false);
		}
	}

	function visualizarArquivo(path: string | null) {
		const url = getArquivoUrl(path);

		if (!url) return;

		window.open(url, "_blank", "noopener,noreferrer");
	}

	useEffect(() => {
		if (periodo !== "custom") {
			carregarTudo();
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [periodo]);

	const resumo = dashboard?.resumo;

	return (
		<div className="min-h-screen bg-background">
			<div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
				<div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
					<div>
						<h1 className="text-2xl font-bold tracking-tight text-foreground">
							Dashboard gerencial
						</h1>
						<p className="mt-1 text-sm text-muted-foreground">
							Visão comercial por indicadores, vendedores, propostas e
							orçamentos.
						</p>
					</div>

					<Button
						type="button"
						variant="outline"
						onClick={carregarTudo}
						disabled={loading}
						className="w-full md:w-auto"
					>
						{loading ? (
							<Loader2 className="mr-2 h-4 w-4 animate-spin" />
						) : (
							<RefreshCcw className="mr-2 h-4 w-4" />
						)}
						Atualizar
					</Button>
				</div>

				<Card>
					<CardContent className="pt-6">
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-[220px_1fr_1fr_auto] md:items-end">
							<div className="flex flex-col gap-2">
								<label className="text-sm font-medium text-foreground">
									Período
								</label>
								<select
									value={periodo}
									onChange={(event) =>
										setPeriodo(event.target.value as PeriodoTipo)
									}
									className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring"
								>
									<option value="7d">Últimos 7 dias</option>
									<option value="30d">Últimos 30 dias</option>
									<option value="custom">Personalizado</option>
								</select>
							</div>

							<div className="flex flex-col gap-2">
								<label className="text-sm font-medium text-foreground">
									Data inicial
								</label>
								<input
									type="date"
									value={dataInicio}
									onChange={(event) => setDataInicio(event.target.value)}
									disabled={periodo !== "custom"}
									className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none disabled:bg-muted disabled:opacity-50"
								/>
							</div>

							<div className="flex flex-col gap-2">
								<label className="text-sm font-medium text-foreground">
									Data final
								</label>
								<input
									type="date"
									value={dataFim}
									onChange={(event) => setDataFim(event.target.value)}
									disabled={periodo !== "custom"}
									className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none disabled:bg-muted disabled:opacity-50"
								/>
							</div>

							<Button
								type="button"
								onClick={carregarTudo}
								disabled={loading}
								className="w-full md:w-auto"
							>
								Aplicar
							</Button>
						</div>

						{error && (
							<div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
								{error}
							</div>
						)}
					</CardContent>
				</Card>

				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						variant={abaAtiva === "indicadores" ? "default" : "outline"}
						onClick={() => setAbaAtiva("indicadores")}
					>
						Indicadores
					</Button>

					<Button
						type="button"
						variant={abaAtiva === "propostas" ? "default" : "outline"}
						onClick={() => setAbaAtiva("propostas")}
					>
						Propostas
					</Button>

					<Button
						type="button"
						variant={abaAtiva === "orcamentos" ? "default" : "outline"}
						onClick={() => setAbaAtiva("orcamentos")}
					>
						Orçamentos
					</Button>

					<Button
						type="button"
						variant={abaAtiva === "oportunidades" ? "default" : "outline"}
						onClick={() => setAbaAtiva("oportunidades")}
						className="gap-1.5"
					>
						<Star className="h-3.5 w-3.5" />
						Oportunidades
						{oportunidades.length > 0 && (
							<span className="ml-1 rounded-full bg-yellow-400 px-1.5 py-0.5 text-[10px] font-bold text-yellow-900">
								{oportunidades.length}
							</span>
						)}
					</Button>
				</div>

				{loading && !dashboard ? (
					<div className="flex min-h-[240px] items-center justify-center rounded-lg border bg-card">
						<div className="flex items-center gap-2 text-sm text-muted-foreground">
							<Loader2 className="h-4 w-4 animate-spin" />
							Carregando informações gerenciais...
						</div>
					</div>
				) : (
					<>
						{abaAtiva === "indicadores" && (
							<>
								<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
									<Card>
										<CardHeader className="flex flex-row items-center justify-between pb-2">
											<CardTitle className="text-sm font-medium text-muted-foreground">
												Total
											</CardTitle>
											<FileText className="h-4 w-4 text-muted-foreground" />
										</CardHeader>
										<CardContent>
											<div className="text-2xl font-bold">
												{resumo?.totalPropostas ?? 0}
											</div>
											<p className="text-xs text-muted-foreground">
												propostas cadastradas
											</p>
										</CardContent>
									</Card>

									<Card>
										<CardHeader className="flex flex-row items-center justify-between pb-2">
											<CardTitle className="text-sm font-medium text-muted-foreground">
												Aprovadas
											</CardTitle>
											<CheckCircle2 className="h-4 w-4 text-muted-foreground" />
										</CardHeader>
										<CardContent>
											<div className="text-2xl font-bold">
												{resumo?.aprovadas ?? 0}
											</div>
											<p className="text-xs text-muted-foreground">
												{formatCurrency(resumo?.valorTotalAprovadas ?? 0)}
											</p>
										</CardContent>
									</Card>

									<Card>
										<CardHeader className="flex flex-row items-center justify-between pb-2">
											<CardTitle className="text-sm font-medium text-muted-foreground">
												Recusadas
											</CardTitle>
											<XCircle className="h-4 w-4 text-muted-foreground" />
										</CardHeader>
										<CardContent>
											<div className="text-2xl font-bold">
												{resumo?.recusadas ?? 0}
											</div>
											<p className="text-xs text-muted-foreground">
												propostas recusadas
											</p>
										</CardContent>
									</Card>

									<Card>
										<CardHeader className="flex flex-row items-center justify-between pb-2">
											<CardTitle className="text-sm font-medium text-muted-foreground">
												Pendentes
											</CardTitle>
											<Clock className="h-4 w-4 text-muted-foreground" />
										</CardHeader>
										<CardContent>
											<div className="text-2xl font-bold">
												{resumo?.pendentes ?? 0}
											</div>
											<p className="text-xs text-muted-foreground">em andamento</p>
										</CardContent>
									</Card>

									<Card>
										<CardHeader className="flex flex-row items-center justify-between pb-2">
											<CardTitle className="text-sm font-medium text-muted-foreground">
												Conversão
											</CardTitle>
											<TrendingUp className="h-4 w-4 text-muted-foreground" />
										</CardHeader>
										<CardContent>
											<div className="text-2xl font-bold">
												{formatPercent(resumo?.taxaConversao ?? 0)}
											</div>
											<p className="text-xs text-muted-foreground">
												aprovadas sobre total
											</p>
										</CardContent>
									</Card>
								</div>

								<div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
									<Card>
										<CardHeader>
											<CardTitle className="flex items-center gap-2 text-base">
												<BarChart3 className="h-4 w-4" />
												Propostas por dia
											</CardTitle>
										</CardHeader>
										<CardContent>
											{dashboard?.porDia?.length ? (
												<div className="flex h-72 items-end gap-2 overflow-x-auto border-b border-border pb-2">
													{dashboard.porDia.map((item) => {
														const height = Math.max(
															8,
															(item.total / maxChartValue) * 240
														);

														return (
															<div
																key={item.data}
																className="flex min-w-14 flex-col items-center justify-end gap-2"
															>
																<div className="text-xs font-medium text-foreground">
																	{item.total}
																</div>
																<div
																	className="w-8 rounded-t-md bg-primary"
																	style={{ height }}
																	title={`${item.total} propostas`}
																/>
																<div className="text-[10px] text-muted-foreground">
																	{new Date(item.data).toLocaleDateString(
																		"pt-BR",
																		{
																			day: "2-digit",
																			month: "2-digit",
																		}
																	)}
																</div>
															</div>
														);
													})}
												</div>
											) : (
												<p className="text-sm text-muted-foreground">
													Nenhuma proposta encontrada no período.
												</p>
											)}
										</CardContent>
									</Card>

									<Card>
										<CardHeader>
											<CardTitle className="text-base">
												Distribuição por status
											</CardTitle>
										</CardHeader>
										<CardContent>
											<div className="space-y-3">
												{dashboard?.porStatus?.length ? (
													dashboard.porStatus.map((item) => (
														<div
															key={item.status}
															className="rounded-lg border border-border bg-muted/30 p-3"
														>
															<div className="flex items-center justify-between gap-3">
																<div>
																	<p className="text-sm font-medium text-foreground">
																		{formatStatus(item.status)}
																	</p>
																	<p className="text-xs text-muted-foreground">
																		{formatCurrency(item.valorTotal)}
																	</p>
																</div>

																<div className="text-lg font-bold text-foreground">
																	{item.quantidade}
																</div>
															</div>
														</div>
													))
												) : (
													<p className="text-sm text-muted-foreground">
														Nenhum status encontrado no período.
													</p>
												)}
											</div>
										</CardContent>
									</Card>
								</div>
							</>
						)}

						{abaAtiva === "propostas" && (
							<div className="space-y-6">
								<Card>
									<CardHeader>
										<CardTitle>Vendedores com propostas</CardTitle>
									</CardHeader>

									<CardContent>
										<div className="flex gap-4 overflow-x-auto pb-2">
											<button
												type="button"
												onClick={() => setVendedorPropostasSelecionado("todos")}
												className={`min-w-36 rounded-xl border p-4 text-left transition ${
													vendedorPropostasSelecionado === "todos"
														? "border-primary bg-primary text-primary-foreground"
														: "border-border bg-card hover:bg-accent"
												}`}
											>
												<div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-muted text-lg font-bold text-foreground">
													<UserRound className="h-7 w-7" />
												</div>
												<p className="font-semibold">Todos</p>
												<p className="text-xs opacity-80">
													{propostasLista.length} propostas
												</p>
												<p className="mt-1 text-xs opacity-80">
													{formatCurrency(
														propostasLista.reduce(
															(total, item) =>
																total + Number(item.valorTotal || 0),
															0
														)
													)}
												</p>
											</button>

											{vendedoresPropostas.map((vendedor) => {
												const fotoUrl = getArquivoUrl(vendedor.foto);
												const ativo =
													vendedorPropostasSelecionado === vendedor.chave;

												return (
													<button
														key={vendedor.chave}
														type="button"
														onClick={() =>
															setVendedorPropostasSelecionado(vendedor.chave)
														}
														className={`min-w-36 rounded-xl border p-4 text-left transition ${
															ativo
																? "border-primary bg-primary text-primary-foreground"
																: "border-border bg-card hover:bg-accent"
														}`}
													>
														{fotoUrl ? (
															<img
																src={fotoUrl}
																alt={vendedor.nome}
																className="mb-3 h-16 w-16 rounded-full object-cover"
															/>
														) : (
															<div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-muted text-lg font-bold text-foreground">
																{getInitials(vendedor.nome)}
															</div>
														)}

														<p className="truncate font-semibold">
															{vendedor.nome}
														</p>
														<p className="text-xs opacity-80">
															{vendedor.totalRegistros} propostas
														</p>
														<p className="mt-1 text-xs opacity-80">
															{formatCurrency(vendedor.valorTotal)}
														</p>
													</button>
												);
											})}
										</div>
									</CardContent>
								</Card>

								<div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
									{propostasFiltradas.length ? (
										propostasFiltradas.map((proposta) => (
											<Card key={proposta.id} className="overflow-hidden">
												<CardHeader>
													<div className="flex items-start justify-between gap-4">
														<div>
															<CardTitle className="text-base">
																{proposta.numero || `Proposta #${proposta.id}`}
															</CardTitle>
															<p className="mt-1 text-sm text-muted-foreground">
																{proposta.cliente || "Cliente não informado"}
															</p>
														</div>

														<span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground">
															{formatStatus(proposta.status)}
														</span>
													</div>
												</CardHeader>

												<CardContent className="space-y-4">
													<div className="grid grid-cols-2 gap-3 text-sm">
														<div>
															<p className="text-xs text-muted-foreground">Vendedor</p>
															<p className="font-medium">
																{getVendedorNome(proposta)}
															</p>
														</div>

														<div>
															<p className="text-xs text-muted-foreground">Data</p>
															<p className="font-medium">
																{formatDate(proposta.criadoEm)}
															</p>
														</div>

														<div>
															<p className="text-xs text-muted-foreground">Itens</p>
															<p className="font-medium">
																{proposta.totalItens}
															</p>
														</div>

														<div>
															<p className="text-xs text-muted-foreground">Valor</p>
															<p className="font-medium">
																{formatCurrency(proposta.valorTotal)}
															</p>
														</div>
													</div>

													<Button
														type="button"
														variant="outline"
														onClick={() => visualizarArquivo(proposta.pdfPath)}
														disabled={!proposta.pdfPath}
														className="w-full"
													>
														<Eye className="mr-2 h-4 w-4" />
														Visualizar proposta
													</Button>
												</CardContent>
											</Card>
										))
									) : (
										<Card className="lg:col-span-2 xl:col-span-3">
											<CardContent className="py-10 text-center text-sm text-muted-foreground">
												Nenhuma proposta encontrada para este vendedor no
												período.
											</CardContent>
										</Card>
									)}
								</div>
							</div>
						)}

						{abaAtiva === "orcamentos" && (
							<div className="space-y-6">
								<Card>
									<CardHeader>
										<CardTitle>Vendedores com orçamentos</CardTitle>
									</CardHeader>

									<CardContent>
										<div className="flex gap-4 overflow-x-auto pb-2">
											<button
												type="button"
												onClick={() => setVendedorOrcamentosSelecionado("todos")}
												className={`min-w-36 rounded-xl border p-4 text-left transition ${
													vendedorOrcamentosSelecionado === "todos"
														? "border-primary bg-primary text-primary-foreground"
														: "border-border bg-card hover:bg-accent"
												}`}
											>
												<div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-muted text-lg font-bold text-foreground">
													<UserRound className="h-7 w-7" />
												</div>
												<p className="font-semibold">Todos</p>
												<p className="text-xs opacity-80">
													{orcamentosLista.length} orçamentos
												</p>
												<p className="mt-1 text-xs opacity-80">
													{formatCurrency(
														orcamentosLista.reduce(
															(total, item) =>
																total + Number(item.valorTotal || 0),
															0
														)
													)}
												</p>
											</button>

											{vendedoresOrcamentos.map((vendedor) => {
												const fotoUrl = getArquivoUrl(vendedor.foto);
												const ativo =
													vendedorOrcamentosSelecionado === vendedor.chave;

												return (
													<button
														key={vendedor.chave}
														type="button"
														onClick={() =>
															setVendedorOrcamentosSelecionado(vendedor.chave)
														}
														className={`min-w-36 rounded-xl border p-4 text-left transition ${
															ativo
																? "border-primary bg-primary text-primary-foreground"
																: "border-border bg-card hover:bg-accent"
														}`}
													>
														{fotoUrl ? (
															<img
																src={fotoUrl}
																alt={vendedor.nome}
																className="mb-3 h-16 w-16 rounded-full object-cover"
															/>
														) : (
															<div className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-muted text-lg font-bold text-foreground">
																{getInitials(vendedor.nome)}
															</div>
														)}

														<p className="truncate font-semibold">
															{vendedor.nome}
														</p>
														<p className="text-xs opacity-80">
															{vendedor.totalRegistros} orçamentos
														</p>
														<p className="mt-1 text-xs opacity-80">
															{formatCurrency(vendedor.valorTotal)}
														</p>
													</button>
												);
											})}
										</div>
									</CardContent>
								</Card>

								<div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
									{orcamentosFiltrados.length ? (
										orcamentosFiltrados.map((orcamento) => (
											<Card key={orcamento.id} className="overflow-hidden">
												<CardHeader>
													<div className="flex items-start justify-between gap-4">
														<div>
															<CardTitle className="text-base">
																{orcamento.numero || `Orçamento #${orcamento.id}`}
															</CardTitle>
															<p className="mt-1 text-sm text-muted-foreground">
																{getVendedorNome(orcamento)}
															</p>
														</div>

														<span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground">
															{formatStatus(orcamento.status)}
														</span>
													</div>
												</CardHeader>

												<CardContent className="space-y-4">
													<div className="grid grid-cols-2 gap-3 text-sm">
														<div>
															<p className="text-xs text-muted-foreground">Vendedor</p>
															<p className="font-medium">
																{getVendedorNome(orcamento)}
															</p>
														</div>

														<div>
															<p className="text-xs text-muted-foreground">Data</p>
															<p className="font-medium">
																{formatDate(orcamento.criadoEm)}
															</p>
														</div>

														<div>
															<p className="text-xs text-muted-foreground">Itens</p>
															<p className="font-medium">
																{orcamento.totalItens}
															</p>
														</div>

														<div>
															<p className="text-xs text-muted-foreground">Valor</p>
															<p className="font-medium">
																{formatCurrency(orcamento.valorTotal)}
															</p>
														</div>
													</div>

													<Button
														type="button"
														variant="outline"
														onClick={() => visualizarArquivo(orcamento.pdfPath)}
														disabled={!orcamento.pdfPath}
														className="w-full"
													>
														<Eye className="mr-2 h-4 w-4" />
														Visualizar orçamento
													</Button>
												</CardContent>
											</Card>
										))
									) : (
										<Card className="lg:col-span-2 xl:col-span-3">
											<CardContent className="py-10 text-center text-sm text-muted-foreground">
												Nenhum orçamento encontrado para este vendedor no
												período.
											</CardContent>
										</Card>
									)}
								</div>
							</div>
						)}

						{abaAtiva === "oportunidades" && (
							<div className="space-y-6">
								{/* Funil de conversão */}
								<div>
									<h2 className="text-base font-semibold text-foreground mb-3">
										Funil de conversão — Orçamentos → Propostas → Fechamentos
									</h2>
									<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
										{[
											{ label: "Orçamentos", value: funil?.total_orcamentos ?? 0, sub: "no período", color: "text-foreground" },
											{ label: "Com favoritos", value: funil?.com_favoritos ?? 0, sub: "oportunidades", color: "text-yellow-600" },
											{ label: "Convertidos", value: funil?.convertidos ?? 0, sub: "viraram proposta", color: "text-blue-600" },
											{ label: "Rejeitados", value: funil?.rejeitados ?? 0, sub: "descartados", color: "text-red-500" },
											{ label: "Propostas fechadas", value: funil?.propostas_fechadas ?? 0, sub: "aprovadas/faturadas", color: "text-green-600" },
											{ label: "Receita gerada", value: formatCurrency(funil?.valor_fechado ?? 0), sub: "de propostas fechadas", color: "text-green-700", big: true },
										].map((item) => (
											<Card key={item.label}>
												<CardContent className="pt-4 pb-3">
													<p className="text-xs text-muted-foreground mb-1">{item.label}</p>
													<p className={`${item.big ? "text-lg" : "text-2xl"} font-bold ${item.color}`}>{item.value}</p>
													<p className="text-xs text-muted-foreground mt-0.5">{item.sub}</p>
												</CardContent>
											</Card>
										))}
									</div>
									{(funil?.convertidos ?? 0) > 0 && (
										<p className="mt-2 text-xs text-muted-foreground">
											Taxa de conversão:{" "}
											<strong>{formatPercent(((funil?.convertidos ?? 0) / Math.max(funil?.total_orcamentos ?? 1, 1)) * 100)}</strong> dos orçamentos viraram proposta
											{(funil?.propostas_fechadas ?? 0) > 0 && (
												<> · <strong>{formatPercent(((funil?.propostas_fechadas ?? 0) / Math.max(funil?.convertidos ?? 1, 1)) * 100)}</strong> das propostas foram fechadas</>
											)}
										</p>
									)}
								</div>

								{/* Filtro por vendedor */}
								{vendedoresOportunidades.length > 0 && (
									<div>
										<h2 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
											<UserRound className="h-4 w-4" />
											Filtrar por vendedor
										</h2>
										<div className="flex flex-wrap gap-2">
											<button
												type="button"
												onClick={() => setVendedorOportunidadeSelecionado(null)}
												className={cn(
													"rounded-full px-3 py-1 text-sm font-medium transition-colors border",
													vendedorOportunidadeSelecionado === null
														? "bg-primary text-primary-foreground border-primary"
														: "bg-background text-foreground border-border hover:border-foreground/50"
												)}
											>
												Todos ({oportunidades.length})
											</button>
											{vendedoresOportunidades.map((v) => {
												const count = oportunidades.filter((op) => op.id_vendedor === v.id).length;
												return (
													<button
														key={v.id}
														type="button"
														onClick={() => setVendedorOportunidadeSelecionado(v.id)}
														className={cn(
															"rounded-full px-3 py-1 text-sm font-medium transition-colors border",
															vendedorOportunidadeSelecionado === v.id
																? "bg-primary text-primary-foreground border-primary"
																: "bg-background text-foreground border-border hover:border-foreground/50"
														)}
													>
														{v.nome} ({count})
													</button>
												);
											})}
										</div>
									</div>
								)}

								{/* Itens favoritos */}
								<div className="flex items-center justify-between">
									<div>
										<h2 className="text-base font-semibold text-foreground flex items-center gap-2">
											<Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
											Melhores oportunidades
										</h2>
										<p className="text-sm text-muted-foreground">
											Produtos marcados como favoritos pelos clientes em orçamentos do período.
										</p>
									</div>
									<span className="text-sm text-muted-foreground">
										{oportunidadesFiltradas.length} item{oportunidadesFiltradas.length !== 1 ? "s" : ""}
									</span>
								</div>

								{oportunidadesFiltradas.length === 0 ? (
									<Card>
										<CardContent className="py-12 text-center text-sm text-muted-foreground">
											Nenhum produto favorito registrado no período.
										</CardContent>
									</Card>
								) : (
									<Card>
										<div className="overflow-x-auto">
											<table className="w-full min-w-[900px] text-sm">
												<thead>
													<tr className="border-b bg-muted text-left text-xs text-muted-foreground">
														<th className="px-4 py-3">Produto</th>
														<th className="px-4 py-3">Cliente</th>
														<th className="px-4 py-3">Vendedor</th>
														<th className="px-4 py-3 text-right">Qtd.</th>
														<th className="px-4 py-3 text-right">Valor unit.</th>
														<th className="px-4 py-3 text-right">Total</th>
														<th className="px-4 py-3">Orçamento</th>
														<th className="px-4 py-3">Data</th>
														<th className="px-4 py-3" />
													</tr>
												</thead>
												<tbody>
													{oportunidadesFiltradas.map((op) => {
														const precoUnit = op.preco_vendedor != null ? op.preco_vendedor : op.preco_base;
														return (
															<tr key={op.id_item_orcamento} className="border-b last:border-0 hover:bg-accent">
																<td className="px-4 py-3 font-medium max-w-[200px]">
																	<p className="truncate">{op.nome_produto}</p>
																	{op.part_number && (
																		<p className="text-xs text-muted-foreground">{op.part_number}</p>
																	)}
																</td>
																<td className="px-4 py-3 max-w-[160px]">
																	<p className="truncate font-medium">{op.nome_cliente || "—"}</p>
																	{op.telefone_cliente && (
																		<p className="text-xs text-muted-foreground">{op.telefone_cliente}</p>
																	)}
																</td>
																<td className="px-4 py-3 text-muted-foreground">
																	{op.nome_vendedor}
																</td>
																<td className="px-4 py-3 text-right tabular-nums">
																	{op.quantidade}
																</td>
																<td className="px-4 py-3 text-right tabular-nums">
																	{formatCurrency(precoUnit)}
																	{op.preco_vendedor != null && op.preco_vendedor !== op.preco_base && (
																		<p className="text-[10px] text-muted-foreground line-through">
																			{formatCurrency(op.preco_base)}
																		</p>
																	)}
																</td>
																<td className="px-4 py-3 text-right font-semibold tabular-nums">
																	{formatCurrency(op.total_item)}
																</td>
																<td className="px-4 py-3 text-xs">
																	<span className="text-muted-foreground">{op.numero_orcamento}</span>
																</td>
																<td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
																	{formatDate(op.criado_em)}
																</td>
																<td className="px-4 py-3">
																	<Button
																		size="sm"
																		variant="outline"
																		className="gap-1 text-xs h-7"
																		onClick={() => abrirDetalhe(op.id_orcamento)}
																	>
																		<Eye className="h-3 w-3" />
																		Detalhar
																	</Button>
																</td>
															</tr>
														);
													})}
												</tbody>
												<tfoot>
													<tr className="border-t bg-muted">
														<td colSpan={5} className="px-4 py-3 text-xs font-medium text-muted-foreground text-right">
															Total das oportunidades
														</td>
														<td className="px-4 py-3 text-right font-bold text-foreground tabular-nums">
															{formatCurrency(oportunidadesFiltradas.reduce((acc, op) => acc + Number(op.total_item), 0))}
														</td>
														<td colSpan={3} />
													</tr>
												</tfoot>
											</table>
										</div>
									</Card>
								)}
							</div>
						)}
					</>
				)}
			</div>

			{/* Dialog: Detalhe do orçamento */}
			<Dialog open={!!detalheOrcamento || loadingDetalhe} onOpenChange={(open) => { if (!open) setDetalheOrcamento(null); }}>
				<DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2">
							<FileText className="h-5 w-5 text-primary" />
							{loadingDetalhe ? "Carregando..." : `Orçamento ${detalheOrcamento?.numero_orcamento}`}
						</DialogTitle>
					</DialogHeader>

					{loadingDetalhe && (
						<div className="flex items-center justify-center py-12">
							<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
						</div>
					)}

					{!loadingDetalhe && detalheOrcamento && (
						<div className="space-y-5">
							{/* Status + proposta vinculada */}
							<div className="flex flex-wrap items-center gap-2">
								<Badge variant="outline">{formatStatus(detalheOrcamento.status)}</Badge>
								{detalheOrcamento.proposta_numero && (
									<Badge className="bg-green-100 text-green-700 border-green-200">
										Proposta: {detalheOrcamento.proposta_numero}
									</Badge>
								)}
								<span className="text-xs text-muted-foreground ml-auto">
									{formatDate(detalheOrcamento.criado_em)} · {detalheOrcamento.nome_vendedor}
								</span>
							</div>

							{/* Dados do cliente */}
							<div className="rounded-md border p-4 space-y-1 text-sm">
								<p className="font-semibold text-foreground">{detalheOrcamento.nome_cliente || "Cliente não informado"}</p>
								{detalheOrcamento.cpf_cnpj && <p className="text-muted-foreground">CPF/CNPJ: {detalheOrcamento.cpf_cnpj}</p>}
								{detalheOrcamento.email_cliente && <p className="text-muted-foreground">E-mail: {detalheOrcamento.email_cliente}</p>}
								{detalheOrcamento.telefone_cliente && <p className="text-muted-foreground">Telefone: {detalheOrcamento.telefone_cliente}</p>}
								{detalheOrcamento.logradouro && (
									<p className="text-muted-foreground">
										{detalheOrcamento.logradouro}
										{detalheOrcamento.numero ? `, ${detalheOrcamento.numero}` : ""}
										{detalheOrcamento.complemento ? ` — ${detalheOrcamento.complemento}` : ""}
										{detalheOrcamento.bairro ? `, ${detalheOrcamento.bairro}` : ""}
										{detalheOrcamento.cidade ? ` — ${detalheOrcamento.cidade}` : ""}
										{detalheOrcamento.uf ? `/${detalheOrcamento.uf}` : ""}
									</p>
								)}
							</div>

							{/* Itens */}
							<div className="rounded-md border overflow-x-auto">
								<table className="w-full text-sm">
									<thead className="bg-muted border-b">
										<tr className="text-xs text-muted-foreground">
											<th className="px-3 py-2 text-left">Produto</th>
											<th className="px-3 py-2 text-right">Qtd.</th>
											<th className="px-3 py-2 text-right">Preço unit.</th>
											<th className="px-3 py-2 text-right">Total</th>
											<th className="px-3 py-2 text-center">Fav.</th>
										</tr>
									</thead>
									<tbody>
										{detalheOrcamento.itens.map((item) => {
											const precoUnit = item.preco_vendedor ?? item.preco_base;
											return (
												<tr key={item.id_item_orcamento} className={cn("border-t text-sm", item.favorito ? "bg-yellow-50 dark:bg-yellow-900/20" : "")}>
													<td className="px-3 py-2">
														<p className="font-medium">{item.nome_produto}</p>
														{item.part_number && <p className="text-xs text-muted-foreground">{item.part_number}</p>}
													</td>
													<td className="px-3 py-2 text-right tabular-nums">{item.quantidade}</td>
													<td className="px-3 py-2 text-right tabular-nums">
														{formatCurrency(precoUnit)}
														{item.preco_vendedor != null && item.preco_vendedor !== item.preco_base && (
															<p className="text-[10px] text-muted-foreground line-through">{formatCurrency(item.preco_base)}</p>
														)}
													</td>
													<td className="px-3 py-2 text-right font-semibold tabular-nums">{formatCurrency(item.total_item)}</td>
													<td className="px-3 py-2 text-center">
														{item.favorito ? (
															<Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400 mx-auto" />
														) : (
															<span className="text-slate-300">—</span>
														)}
													</td>
												</tr>
											);
										})}
									</tbody>
									<tfoot>
										<tr className="border-t bg-muted">
											<td colSpan={3} className="px-3 py-2 text-xs font-medium text-muted-foreground text-right">Total</td>
											<td className="px-3 py-2 text-right font-bold tabular-nums">{formatCurrency(detalheOrcamento.valor_total)}</td>
											<td />
										</tr>
									</tfoot>
								</table>
							</div>

							{detalheOrcamento.observacoes && (
								<div className="rounded-md bg-muted border px-4 py-3 text-sm text-muted-foreground">
									<p className="text-xs font-medium text-muted-foreground mb-1">Observações</p>
									{detalheOrcamento.observacoes}
								</div>
							)}
						</div>
					)}
				</DialogContent>
			</Dialog>
		</div>
	);
}