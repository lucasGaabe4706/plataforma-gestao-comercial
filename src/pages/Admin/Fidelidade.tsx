import { useEffect, useMemo, useState } from "react";
import {
	Search,
	Edit,
	Upload,
	Percent,
	Users,
	FileSpreadsheet,
	ChevronLeft,
	ChevronRight,
} from "lucide-react";

const PAGE_SIZE = 40;

import { Input } from "@/components/ui/input";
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
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

interface LoyaltyClient {
	card_code: string;
	card_name: string;
	qtd_notas: number;
	penultima_nota: string | null;
	ultima_nota: string | null;
	dias_entre_notas: number | null;
	valor_total: number;
	ticket_medio: number;
	loyalty_percentage: number;
	override_percentage: number | null;
	updated_at?: string | null;
}

const formatMoney = (value: number | string | null | undefined) => {
	const numeric = Number(value || 0);
	return numeric.toLocaleString("pt-BR", {
		style: "currency",
		currency: "BRL",
	});
};

const formatPercent = (value: number | string | null | undefined) => {
	const numeric = Number(value || 0) * 100;
	return `${numeric.toLocaleString("pt-BR", {
		minimumFractionDigits: 0,
		maximumFractionDigits: 2,
	})}%`;
};

const formatDate = (date: string | null | undefined) => {
	if (!date) return "—";
	const parsed = new Date(date);
	if (Number.isNaN(parsed.getTime())) return "—";

	return parsed.toLocaleDateString("pt-BR", {
		timeZone: "UTC",
	});
};

const calculateAutoLoyalty = (valorTotal: number) => {
	if (valorTotal === 0) return 0;
	if (valorTotal < 100000) return 0.01;
	if (valorTotal < 200000) return 0.02;
	if (valorTotal < 500000) return 0.03;
	return 0.04;
};

const Fidelidade = () => {
	const { toast } = useToast();

	const [loading, setLoading] = useState(true);
	const [searchQuery, setSearchQuery] = useState("");
	const [page, setPage] = useState(1);

	const [clients, setClients] = useState<LoyaltyClient[]>([]);
	const [dialogOpen, setDialogOpen] = useState(false);
	const [importDialogOpen, setImportDialogOpen] = useState(false);

	const [editingClient, setEditingClient] = useState<LoyaltyClient | null>(
		null,
	);
	const [overrideInput, setOverrideInput] = useState("");

	const [importFile, setImportFile] = useState<File | null>(null);
	const [saving, setSaving] = useState(false);
	const [importing, setImporting] = useState(false);

	const fetchClients = async () => {
		try {
			setLoading(true);

			const res = await fetch(`${API}/api/admin/fidelidade/clientes`);

			if (!res.ok) {
				throw new Error("Falha ao buscar clientes de fidelidade.");
			}

			const data = await res.json();

			const mapped: LoyaltyClient[] = Array.isArray(data)
				? data.map((item: any) => ({
						card_code: item.card_code,
						card_name: item.card_name,
						qtd_notas: Number(item.qtd_notas || 0),
						penultima_nota: item.penultima_nota || null,
						ultima_nota: item.ultima_nota || null,
						dias_entre_notas:
							item.dias_entre_notas !== null &&
							item.dias_entre_notas !== undefined
								? Number(item.dias_entre_notas)
								: null,
						valor_total: Number(item.valor_total || 0),
						ticket_medio: Number(item.ticket_medio || 0),
						loyalty_percentage: Number(item.loyalty_percentage || 0),
						override_percentage:
							item.override_percentage !== null &&
							item.override_percentage !== undefined
								? Number(item.override_percentage)
								: null,
						updated_at: item.updated_at || null,
					}))
				: [];

			setClients(mapped);
		} catch (error) {
			console.error(error);
			toast({
				title: "Erro ao carregar fidelidade",
				description: "Não foi possível buscar os clientes.",
				variant: "destructive",
			});
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchClients();
	}, []);

	const handleSaveOverride = async () => {
		if (!editingClient) return;

		const parsed = Number(String(overrideInput).replace(",", "."));

		if (Number.isNaN(parsed)) {
			toast({
				title: "Valor inválido",
				description: "Informe um número válido para a fidelidade.",
				variant: "destructive",
			});
			return;
		}

		if (parsed < 0 || parsed > 4) {
			toast({
				title: "Fora do limite",
				description: "A fidelidade manual deve ficar entre 0% e 4%.",
				variant: "destructive",
			});
			return;
		}

		try {
			setSaving(true);

			const res = await fetch(
				`${API}/api/admin/fidelidade/${encodeURIComponent(editingClient.card_code)}`,
				{
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						override_percentage: parsed / 100,
					}),
				},
			);

			if (!res.ok) {
				throw new Error("Falha ao salvar override.");
			}

			toast({
				title: "Fidelidade atualizada",
				description: `Cliente ${editingClient.card_name} atualizado com sucesso.`,
			});

			setDialogOpen(false);
			setEditingClient(null);
			setOverrideInput("");
			fetchClients();
		} catch (error) {
			console.error(error);
			toast({
				title: "Erro ao salvar",
				description: "Não foi possível atualizar a fidelidade manual.",
				variant: "destructive",
			});
		} finally {
			setSaving(false);
		}
	};

	const handleImportSpreadsheet = async () => {
		if (!importFile) {
			toast({
				title: "Nenhum arquivo selecionado",
				description: "Escolha uma planilha antes de importar.",
				variant: "destructive",
			});
			return;
		}

		try {
			setImporting(true);

			const formData = new FormData();
			formData.append("file", importFile);

			const res = await fetch(`${API}/api/admin/fidelidade/import`, {
				method: "POST",
				body: formData,
			});

			if (!res.ok) {
				throw new Error("Falha ao importar planilha.");
			}

			const result = await res.json();

			toast({
				title: "Importação concluída",
				description:
					result?.message ||
					"A planilha de fidelidade foi processada com sucesso.",
			});

			setImportDialogOpen(false);
			setImportFile(null);
			fetchClients();
		} catch (error) {
			console.error(error);
			toast({
				title: "Erro na importação",
				description: "Não foi possível processar a planilha enviada.",
				variant: "destructive",
			});
		} finally {
			setImporting(false);
		}
	};

	const filteredClients = useMemo(() => {
		const query = searchQuery.trim().toLowerCase();

		if (!query) return clients;

		return clients.filter((client) => {
			return (
				client.card_code.toLowerCase().includes(query) ||
				client.card_name.toLowerCase().includes(query)
			);
		});
	}, [clients, searchQuery]);

	const totalClientes = filteredClients.length;
	const totalPages = Math.max(1, Math.ceil(filteredClients.length / PAGE_SIZE));
	const safePage = Math.min(page, totalPages);
	const clientesPaginados = filteredClients.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

	const clientesComOverride = filteredClients.filter(
		(client) => client.override_percentage !== null,
	).length;

	const fidelidadeMedia =
		filteredClients.length > 0
			? filteredClients.reduce((acc, client) => {
					const applied =
						client.override_percentage !== null
							? client.override_percentage
							: client.loyalty_percentage;
					return acc + Number(applied || 0);
				}, 0) / filteredClients.length
			: 0;

	if (loading) {
		return (
			<div className="flex justify-center items-center h-64">
				<p className="animate-pulse text-muted-foreground">
					Carregando clientes de fidelidade...
				</p>
			</div>
		);
	}

	return (
		<div className="space-y-6">
			<header className="space-y-1">
				<h1 className="text-3xl font-bold">Fidelidade de Clientes</h1>
				<p className="text-muted-foreground">
					Gerencie a fidelidade comercial e a importação da base do Alexandre.
				</p>
			</header>

			<section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
				<Card>
					<CardHeader className="pb-2">
						<CardTitle className="text-sm font-medium flex items-center gap-2">
							<Users className="h-4 w-4" />
							Clientes listados
						</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-2xl font-bold">{totalClientes}</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="pb-2">
						<CardTitle className="text-sm font-medium flex items-center gap-2">
							<Percent className="h-4 w-4" />
							Fidelidade média
						</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-2xl font-bold">
							{formatPercent(fidelidadeMedia)}
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="pb-2">
						<CardTitle className="text-sm font-medium flex items-center gap-2">
							<Edit className="h-4 w-4" />
							Overrides manuais
						</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-2xl font-bold">{clientesComOverride}</p>
					</CardContent>
				</Card>

				<Card className="border-dashed">
					<CardContent className="h-full flex items-center justify-center p-6">
						<Button
							className="w-full"
							onClick={() => setImportDialogOpen(true)}
						>
							<Upload className="mr-2 h-4 w-4" />
							Importar Planilha
						</Button>
					</CardContent>
				</Card>
			</section>

			<section className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
				<div className="relative w-full md:max-w-md">
					<Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
					<Input
						placeholder="Buscar por código SAP ou nome do cliente..."
						value={searchQuery}
						onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
						className="pl-10"
					/>
				</div>

				<div className="flex gap-2">
					<Button variant="outline" onClick={fetchClients}>
						Atualizar Lista
					</Button>

					<Button onClick={() => setImportDialogOpen(true)}>
						<FileSpreadsheet className="mr-2 h-4 w-4" />
						Importar Excel
					</Button>
				</div>
			</section>

			<Card>
				<CardHeader>
					<CardTitle>Clientes e Fidelidade</CardTitle>
				</CardHeader>

				<CardContent>
					{filteredClients.length === 0 ? (
						<div className="py-12 text-center text-muted-foreground">
							Nenhum cliente encontrado.
						</div>
					) : (
						<div className="overflow-x-auto">
							<table className="w-full min-w-[1200px] text-sm">
								<thead>
									<tr className="border-b text-left">
										<th className="py-3 pr-4 font-medium">Código SAP</th>
										<th className="py-3 pr-4 font-medium">Cliente</th>
										<th className="py-3 pr-4 font-medium">Qtd. Notas</th>
										<th className="py-3 pr-4 font-medium">Penúltima Nota</th>
										<th className="py-3 pr-4 font-medium">Última Nota</th>
										<th className="py-3 pr-4 font-medium">Dias Entre Notas</th>
										<th className="py-3 pr-4 font-medium">Valor Total</th>
										<th className="py-3 pr-4 font-medium">Ticket Médio</th>
										<th className="py-3 pr-4 font-medium">Auto</th>
										<th className="py-3 pr-4 font-medium">Manual</th>
										<th className="py-3 pr-4 font-medium">Aplicada</th>
										<th className="py-3 pr-4 font-medium text-right">Ações</th>
									</tr>
								</thead>

								<tbody>
									{clientesPaginados.map((client) => {
										const autoLoyalty = calculateAutoLoyalty(
											client.valor_total,
										);
										const appliedLoyalty =
											client.override_percentage !== null
												? client.override_percentage
												: client.loyalty_percentage;

										return (
											<tr
												key={client.card_code}
												className="border-b align-middle"
											>
												<td className="py-3 pr-4 font-medium">
													{client.card_code}
												</td>
												<td className="py-3 pr-4">{client.card_name}</td>
												<td className="py-3 pr-4">{client.qtd_notas}</td>
												<td className="py-3 pr-4">
													{formatDate(client.penultima_nota)}
												</td>
												<td className="py-3 pr-4">
													{formatDate(client.ultima_nota)}
												</td>
												<td className="py-3 pr-4">
													{client.dias_entre_notas ?? "—"}
												</td>
												<td className="py-3 pr-4">
													{formatMoney(client.valor_total)}
												</td>
												<td className="py-3 pr-4">
													{formatMoney(client.ticket_medio)}
												</td>
												<td className="py-3 pr-4">
													{formatPercent(autoLoyalty)}
												</td>
												<td className="py-3 pr-4">
													{client.override_percentage !== null
														? formatPercent(client.override_percentage)
														: "—"}
												</td>
												<td className="py-3 pr-4 font-semibold text-primary">
													{formatPercent(appliedLoyalty)}
												</td>
												<td className="py-3 pr-4 text-right">
													<Button
														variant="outline"
														size="sm"
														onClick={() => {
															setEditingClient(client);
															setOverrideInput(
																client.override_percentage !== null
																	? String(
																			client.override_percentage * 100,
																		).replace(".", ",")
																	: String(
																			client.loyalty_percentage * 100,
																		).replace(".", ","),
															);
															setDialogOpen(true);
														}}
													>
														<Edit className="mr-2 h-3 w-3" />
														Editar
													</Button>
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					)}

					{totalPages > 1 && (
						<div className="flex items-center justify-between pt-3 border-t mt-2">
							<p className="text-xs text-muted-foreground">
								{(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredClients.length)} de {filteredClients.length} clientes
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
				</CardContent>
			</Card>

			<Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>Editar Fidelidade</DialogTitle>
						<DialogDescription>
							Defina um override manual entre 0% e 4% para este cliente.
						</DialogDescription>
					</DialogHeader>

					{editingClient && (
						<div className="grid gap-4 py-2">
							<div>
								<Label>Cliente</Label>
								<p className="font-semibold">{editingClient.card_name}</p>
								<p className="text-sm text-muted-foreground">
									Código SAP: {editingClient.card_code}
								</p>
							</div>

							<div>
								<Label>Valor Total</Label>
								<p>{formatMoney(editingClient.valor_total)}</p>
							</div>

							<div>
								<Label>Fidelidade Automática</Label>
								<p>{formatPercent(editingClient.loyalty_percentage)}</p>
							</div>

							<div className="grid gap-2">
								<Label htmlFor="override_percentage">
									Fidelidade Manual (%)
								</Label>
								<Input
									id="override_percentage"
									type="number"
									min="0"
									max="4"
									step="0.01"
									value={overrideInput}
									onChange={(e) => setOverrideInput(e.target.value)}
									placeholder="Ex.: 3"
								/>
								<p className="text-xs text-muted-foreground">
									Informe o valor em porcentagem. Ex.: 3 = 3%.
								</p>
							</div>
						</div>
					)}

					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => {
								setDialogOpen(false);
								setEditingClient(null);
								setOverrideInput("");
							}}
						>
							Cancelar
						</Button>

						<Button onClick={handleSaveOverride} disabled={saving}>
							{saving ? "Salvando..." : "Salvar"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>Importar Planilha de Fidelidade</DialogTitle>
						<DialogDescription>
							Envie a planilha do Alexandre para atualizar os dados em massa.
						</DialogDescription>
					</DialogHeader>

					<div className="grid gap-4 py-2">
						<div className="grid gap-2">
							<Label htmlFor="spreadsheet">Arquivo</Label>
							<Input
								id="spreadsheet"
								type="file"
								accept=".xlsx,.xls,.csv"
								onChange={(e) => {
									const file = e.target.files?.[0] || null;
									setImportFile(file);
								}}
							/>
						</div>

						<div className="rounded-md border p-3 text-sm text-muted-foreground">
							Formato esperado:
							<div className="mt-2 space-y-1 text-xs">
								<p>Coluna A → Código do cliente</p>
								<p>Coluna B → Nome do cliente</p>
								<p>Coluna C → Qtd. notas emitidas</p>
								<p>Coluna D → Penúltima nota</p>
								<p>Coluna E → Última nota</p>
								<p>Coluna F → Dias entre notas</p>
								<p>Coluna G → Valor total</p>
								<p>Coluna H → Ticket médio</p>
							</div>
						</div>
					</div>

					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => {
								setImportDialogOpen(false);
								setImportFile(null);
							}}
						>
							Cancelar
						</Button>

						<Button onClick={handleImportSpreadsheet} disabled={importing}>
							{importing ? "Importando..." : "Importar"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
};

export default Fidelidade;
