import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
	AlertTriangle,
	ChevronDown,
	ChevronUp,
	FileText,
	Loader2,
	Plus,
	Star,
	Trash2,
	TrendingUp,
	XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/apiFetch";
import { useProposal } from "@/context/ProposalContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ItemOrcamento = {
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
};

type Orcamento = {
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
	pdf_path: string | null;
	status: "gerado" | "cancelado" | "rejeitado" | "convertido";
	criado_em: string;
	itens: ItemOrcamento[];
};

type AbaFiltro = "ativos" | "rejeitados" | "todos";

function formatCurrency(value: number) {
	return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);
}

function formatDate(dt: string) {
	return new Date(dt).toLocaleDateString("pt-BR");
}

function StatusBadge({ status }: { status: Orcamento["status"] }) {
	if (status === "gerado")
		return <Badge className="bg-blue-100 text-blue-700 border-blue-200">Ativo</Badge>;
	if (status === "rejeitado")
		return <Badge className="bg-red-100 text-red-700 border-red-200">Rejeitado</Badge>;
	if (status === "convertido")
		return <Badge className="bg-green-100 text-green-700 border-green-200">Convertido</Badge>;
	return <Badge variant="secondary">Cancelado</Badge>;
}

export default function MeusOrcamentosTab() {
	const navigate = useNavigate();
	const { resetProposal, setClientData, setSelectedProducts, setOrigemOrcamentoId } = useProposal();

	const [orcamentos, setOrcamentos] = useState<Orcamento[]>([]);
	const [carregando, setCarregando] = useState(true);
	const [aba, setAba] = useState<AbaFiltro>("ativos");
	const [expandido, setExpandido] = useState<number | null>(null);
	const [rejeitando, setRejeitando] = useState<number | null>(null);
	const [confirmDialog, setConfirmDialog] = useState<Orcamento | null>(null);
	const [deleteOrcConfirm, setDeleteOrcConfirm] = useState<Orcamento | null>(null);
	const [deletandoOrc, setDeletandoOrc] = useState(false);

	const carregar = useCallback(async () => {
		setCarregando(true);
		try {
			const data = await apiFetch("/api/orcamentos/meus");
			setOrcamentos(data.orcamentos ?? []);
		} catch {
			toast.error("Erro ao carregar orçamentos.");
		} finally {
			setCarregando(false);
		}
	}, []);

	useEffect(() => { carregar(); }, [carregar]);

	const lista = orcamentos.filter((o) => {
		if (aba === "ativos") return o.status === "gerado";
		if (aba === "rejeitados") return o.status === "rejeitado" || o.status === "cancelado";
		return true;
	});

	async function rejeitar(orc: Orcamento) {
		setRejeitando(orc.id_orcamento);
		try {
			const data = await apiFetch(`/api/orcamentos/${orc.id_orcamento}/rejeitar`, { method: "PATCH" });
			if (!data?.ok) throw new Error(data?.error || "Erro ao rejeitar.");
			toast.success(`Orçamento ${orc.numero_orcamento} rejeitado.`);
			setOrcamentos((prev) =>
				prev.map((o) => o.id_orcamento === orc.id_orcamento ? { ...o, status: "rejeitado" } : o)
			);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Erro ao rejeitar.");
		} finally {
			setRejeitando(null);
			setConfirmDialog(null);
		}
	}

	async function excluirOrcamento(orc: Orcamento) {
		setDeletandoOrc(true);
		try {
			const data = await apiFetch(`/api/orcamentos/${orc.id_orcamento}`, { method: "DELETE" });
			if (!data?.ok) throw new Error(data?.error || "Erro ao excluir.");
			toast.success(`Orçamento ${orc.numero_orcamento} excluído.`);
			setOrcamentos((prev) => prev.filter((o) => o.id_orcamento !== orc.id_orcamento));
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Erro ao excluir orçamento.");
		} finally {
			setDeletandoOrc(false);
			setDeleteOrcConfirm(null);
		}
	}

	function transformarEmProposta(orc: Orcamento) {
		resetProposal();
		setOrigemOrcamentoId(orc.id_orcamento);

		setClientData({
			cpfCnpj: (orc.cpf_cnpj ?? "").replace(/\D/g, ""),
			nomeRazaoSocial: orc.nome_cliente ?? "",
			telefone: (orc.telefone_cliente ?? "").replace(/\D/g, ""),
			email: orc.email_cliente ?? "",
			cep: (orc.cep ?? "").replace(/\D/g, ""),
			endereco: orc.logradouro ?? "",
			numero: orc.numero ?? "",
			complemento: orc.complemento ?? "",
			bairro: orc.bairro ?? "",
			cidade: orc.cidade ?? "",
			uf: orc.uf ?? "",
			pagamento: "",
			condicao: "",
			modalidade: "",
			frete: "",
			frete_status: "definido",
			frete_valor: 0,
			observacoes: orc.observacoes ?? "",
			payment_method_code: "",
			billing_range_id: null,
			possui_inscricao_estadual: false,
			card_code: null,
		});

		setSelectedProducts(
			orc.itens.map((item) => ({
				id: item.id_produto,
				Nome: item.nome_produto,
				Descricao: item.descricao ?? "",
				PartNumber: item.part_number ?? "",
				Imagem: "",
				Etiquetas: [],
				quantidade: item.quantidade,
				valorUnitario: item.preco_vendedor ?? item.preco_base,
				prazo: "",
				total: item.total_item,
				precoBase: item.preco_base,
				precoMinimo: 0,
			}))
		);

		toast.success(`${orc.itens.length} produto(s) e dados do cliente carregados. Revise e prossiga normalmente.`);
		navigate("/comercial/propostas/produtos");
	}

	const totalAtivos = orcamentos.filter((o) => o.status === "gerado").length;
	const totalRejeitados = orcamentos.filter((o) => o.status === "rejeitado" || o.status === "cancelado").length;
	const totalConvertidos = orcamentos.filter((o) => o.status === "convertido").length;

	return (
		<div className="space-y-6">
			{/* Cabeçalho da aba */}
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div>
					<h2 className="text-xl font-semibold flex items-center gap-2">
						<FileText className="h-5 w-5 text-primary" />
						Meus Orçamentos
					</h2>
					<p className="mt-1 text-sm text-muted-foreground">
						Acompanhe, rejeite ou transforme seus orçamentos em propostas comerciais.
					</p>
				</div>
				<Button onClick={() => navigate("/orcamentos")} className="gap-1.5 shrink-0">
					<Plus className="h-4 w-4" />
					Novo orçamento
				</Button>
			</div>

			{/* KPIs */}
			<div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
				<Card>
					<CardContent className="pt-4">
						<p className="text-xs text-muted-foreground">Total</p>
						<p className="text-2xl font-bold">{orcamentos.length}</p>
					</CardContent>
				</Card>
				<Card>
					<CardContent className="pt-4">
						<p className="text-xs text-muted-foreground">Ativos</p>
						<p className="text-2xl font-bold text-blue-600">{totalAtivos}</p>
					</CardContent>
				</Card>
				<Card>
					<CardContent className="pt-4">
						<p className="text-xs text-muted-foreground">Convertidos</p>
						<p className="text-2xl font-bold text-green-600">{totalConvertidos}</p>
					</CardContent>
				</Card>
				<Card>
					<CardContent className="pt-4">
						<p className="text-xs text-muted-foreground">Rejeitados</p>
						<p className="text-2xl font-bold text-red-500">{totalRejeitados}</p>
					</CardContent>
				</Card>
			</div>

			{/* Filtro de abas */}
			<div className="flex gap-2">
				{(["ativos", "rejeitados", "todos"] as AbaFiltro[]).map((a) => (
					<Button
						key={a}
						variant={aba === a ? "default" : "outline"}
						size="sm"
						onClick={() => setAba(a)}
					>
						{a === "ativos" ? "Ativos" : a === "rejeitados" ? "Rejeitados/Cancelados" : "Todos"}
					</Button>
				))}
			</div>

			{/* Lista */}
			{carregando ? (
				<div className="flex items-center justify-center gap-2 py-20 text-muted-foreground text-sm">
					<Loader2 className="h-4 w-4 animate-spin" />
					Carregando...
				</div>
			) : lista.length === 0 ? (
				<Card>
					<CardContent className="py-16 text-center text-sm text-muted-foreground">
						Nenhum orçamento encontrado.
					</CardContent>
				</Card>
			) : (
				<div className="space-y-3">
					{lista.map((orc) => {
						const aberto = expandido === orc.id_orcamento;
						const favoritosCount = orc.itens.filter((i) => i.favorito).length;

						return (
							<Card
								key={orc.id_orcamento}
								className={cn(
									"overflow-hidden transition-shadow",
									(orc.status === "rejeitado" || orc.status === "cancelado") && "opacity-70"
								)}
							>
								<CardHeader className="pb-3">
									<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
										<div className="space-y-0.5">
											<CardTitle className="text-base flex items-center gap-2">
												{orc.numero_orcamento}
												<StatusBadge status={orc.status} />
												{favoritosCount > 0 && (
													<span className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-700 border border-yellow-200">
														<Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
														{favoritosCount} favorito{favoritosCount > 1 ? "s" : ""}
													</span>
												)}
											</CardTitle>
											<p className="text-sm text-muted-foreground">
												{orc.nome_cliente || "Cliente não informado"}
												{orc.telefone_cliente && <span className="ml-2 text-xs">· {orc.telefone_cliente}</span>}
											</p>
										</div>

										<div className="flex flex-col items-end gap-1 shrink-0">
											<p className="text-lg font-bold">{formatCurrency(orc.valor_total)}</p>
											<p className="text-xs text-muted-foreground">{formatDate(orc.criado_em)} · {orc.itens.length} item{orc.itens.length !== 1 ? "s" : ""}</p>
										</div>
									</div>
								</CardHeader>

								<CardContent className="space-y-3 pt-0">
									<button
										type="button"
										onClick={() => setExpandido(aberto ? null : orc.id_orcamento)}
										className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
									>
										{aberto ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
										{aberto ? "Ocultar itens" : "Ver itens"}
									</button>

									{aberto && (
										<div className="rounded-md border overflow-x-auto">
											<table className="w-full text-xs">
												<thead className="bg-muted/50">
													<tr>
														<th className="p-2 text-left">Produto</th>
														<th className="p-2 text-left">PN</th>
														<th className="p-2 text-right">Qtd.</th>
														<th className="p-2 text-right">Preço unit.</th>
														<th className="p-2 text-right">Total</th>
														<th className="p-2 text-center">Fav.</th>
													</tr>
												</thead>
												<tbody>
													{orc.itens.map((item) => {
														const precoUnit = item.preco_vendedor ?? item.preco_base;
														return (
															<tr key={item.id_item_orcamento} className={cn("border-t", item.favorito && "bg-yellow-50 dark:bg-yellow-950/20")}>
																<td className="p-2 font-medium">{item.nome_produto}</td>
																<td className="p-2 text-muted-foreground">{item.part_number || "—"}</td>
																<td className="p-2 text-right tabular-nums">{item.quantidade}</td>
																<td className="p-2 text-right tabular-nums">
																	{formatCurrency(precoUnit)}
																	{item.preco_vendedor != null && item.preco_vendedor !== item.preco_base && (
																		<p className="text-[10px] text-muted-foreground line-through">{formatCurrency(item.preco_base)}</p>
																	)}
																</td>
																<td className="p-2 text-right font-semibold tabular-nums">{formatCurrency(item.total_item)}</td>
																<td className="p-2 text-center">
																	{item.favorito ? (
																		<Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400 mx-auto" />
																	) : (
																		<span className="text-muted-foreground">—</span>
																	)}
																</td>
															</tr>
														);
													})}
												</tbody>
											</table>
										</div>
									)}

									{orc.status === "gerado" && (
										<div className="flex flex-wrap gap-2 pt-1">
											<Button
												size="sm"
												onClick={() => transformarEmProposta(orc)}
												className="gap-1.5"
											>
												<TrendingUp className="h-3.5 w-3.5" />
												Transformar em proposta
											</Button>
											<Button
												size="sm"
												variant="outline"
												className="gap-1.5 text-destructive hover:bg-destructive/10 border-destructive/30"
												onClick={() => setConfirmDialog(orc)}
												disabled={rejeitando === orc.id_orcamento}
											>
												{rejeitando === orc.id_orcamento
													? <Loader2 className="h-3.5 w-3.5 animate-spin" />
													: <XCircle className="h-3.5 w-3.5" />}
												Rejeitar
											</Button>
											<Button
												size="sm"
												variant="outline"
												className="gap-1.5 text-destructive hover:bg-destructive/10 border-destructive/30"
												onClick={() => setDeleteOrcConfirm(orc)}
											>
												<Trash2 className="h-3.5 w-3.5" />
												Excluir
											</Button>
										</div>
									)}

									{(orc.status === "rejeitado" || orc.status === "cancelado" || orc.status === "convertido") && (
										<div className="flex flex-wrap gap-2 pt-1">
											<Button
												size="sm"
												variant="outline"
												className="gap-1.5 text-destructive hover:bg-destructive/10 border-destructive/30"
												onClick={() => setDeleteOrcConfirm(orc)}
											>
												<Trash2 className="h-3.5 w-3.5" />
												Excluir
											</Button>
										</div>
									)}
								</CardContent>
							</Card>
						);
					})}
				</div>
			)}

			{/* Confirmação de exclusão */}
			<Dialog open={!!deleteOrcConfirm} onOpenChange={(open) => { if (!open) setDeleteOrcConfirm(null); }}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2">
							<Trash2 className="h-5 w-5 text-destructive" />
							Excluir orçamento
						</DialogTitle>
						<DialogDescription>
							Tem certeza que deseja excluir o orçamento{" "}
							<strong>{deleteOrcConfirm?.numero_orcamento}</strong>? Esta ação é permanente.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setDeleteOrcConfirm(null)} disabled={deletandoOrc}>
							Cancelar
						</Button>
						<Button
							variant="destructive"
							disabled={deletandoOrc}
							onClick={() => deleteOrcConfirm && excluirOrcamento(deleteOrcConfirm)}
						>
							{deletandoOrc ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
							Excluir orçamento
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* Confirmação de rejeição */}
			<Dialog open={!!confirmDialog} onOpenChange={(open) => { if (!open) setConfirmDialog(null); }}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2">
							<AlertTriangle className="h-5 w-5 text-destructive" />
							Rejeitar orçamento
						</DialogTitle>
						<DialogDescription>
							Tem certeza que deseja rejeitar o orçamento{" "}
							<strong>{confirmDialog?.numero_orcamento}</strong>?
							{(confirmDialog?.itens.filter((i) => i.favorito).length ?? 0) > 0 && (
								<span className="mt-2 block rounded-md bg-yellow-50 border border-yellow-200 px-3 py-2 text-yellow-700 text-xs">
									Este orçamento possui itens favoritos — eles serão removidos das oportunidades do dashboard gerencial.
								</span>
							)}
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={() => setConfirmDialog(null)}>
							Cancelar
						</Button>
						<Button
							variant="destructive"
							onClick={() => confirmDialog && rejeitar(confirmDialog)}
							disabled={rejeitando !== null}
						>
							{rejeitando !== null ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
							Confirmar rejeição
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
