// src/pages/Orcamentos.tsx

import { useEffect, useMemo, useState } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { Star, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 15;

type ProdutoOrcamento = {
	id_produto: number;
	part_number: string | null;
	nome: string;
	descricao: string | null;
	preco_base: number | string;
};

type ItemOrcamento = {
	id_produto: number;
	part_number: string | null;
	nome: string;
	descricao: string | null;
	preco_base: number;
	preco_vendedor: number | null;
	preco_vendedor_texto: string;
	quantidade: number;
	total_item: number;
	favorito: boolean;
};

type ClienteOrcamento = {
	cpf_cnpj: string;
	nome_cliente: string;
	email_cliente: string;
	telefone_cliente: string;
	cep: string;
	logradouro: string;
	numero: string;
	complemento: string;
	bairro: string;
	cidade: string;
	uf: string;
	observacoes: string;
	data_validade: string;
};

// ─── Mask utilities ───────────────────────────────────────────────────────────

function maskCpfCnpj(v: string): string {
	const d = v.replace(/\D/g, "").slice(0, 14);
	if (d.length <= 3) return d;
	if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
	if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
	if (d.length <= 11)
		return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
	// CNPJ (12–14 digits)
	if (d.length <= 12)
		return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
	if (d.length <= 13)
		return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
	return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

function maskCep(v: string): string {
	const d = v.replace(/\D/g, "").slice(0, 8);
	if (d.length <= 5) return d;
	return `${d.slice(0, 5)}-${d.slice(5)}`;
}

function maskPhone(v: string): string {
	const d = v.replace(/\D/g, "").slice(0, 11);
	if (d.length === 0) return "";
	if (d.length <= 2) return `(${d}`;
	if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
	if (d.length <= 10)
		return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
	return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

// Aceita qualquer formato copiado do Excel ou digitado manualmente:
// "R$ 1.234,56"  →  1234.56
// "1.234,56"     →  1234.56
// "1,234.56"     →  1234.56
// "1234.56"      →  1234.56
// "1234,56"      →  1234.56
function parseCurrencyInput(raw: string): number | null {
	if (!raw.trim()) return null;
	let v = raw.replace(/R\$\s*/g, "").replace(/\s/g, "").trim();
	const lastDot = v.lastIndexOf(".");
	const lastComma = v.lastIndexOf(",");
	if (lastDot !== -1 && lastComma !== -1) {
		// Ambos presentes: o separador que aparece por último é o decimal
		if (lastComma > lastDot) {
			v = v.replace(/\./g, "").replace(",", "."); // pt-BR: 1.234,56
		} else {
			v = v.replace(/,/g, ""); // en-US: 1,234.56
		}
	} else if (lastComma !== -1) {
		v = v.replace(",", "."); // sem ponto, vírgula = decimal
	}
	// se só tiver ponto (ou nenhum separador), parseFloat lida direto
	const num = parseFloat(v);
	return isNaN(num) || num < 0 ? null : num;
}

// ─── Formatação ───────────────────────────────────────────────────────────────

function formatCurrency(value: number) {
	return new Intl.NumberFormat("pt-BR", {
		style: "currency",
		currency: "BRL",
	}).format(value);
}

// ─── Estado inicial ───────────────────────────────────────────────────────────

const clienteInicial: ClienteOrcamento = {
	cpf_cnpj: "",
	nome_cliente: "",
	email_cliente: "",
	telefone_cliente: "",
	cep: "",
	logradouro: "",
	numero: "",
	complemento: "",
	bairro: "",
	cidade: "",
	uf: "",
	observacoes: "",
	data_validade: "",
};

// ─── Componente ───────────────────────────────────────────────────────────────

export default function Orcamentos() {
	const [produtos, setProdutos] = useState<ProdutoOrcamento[]>([]);
	const [busca, setBusca] = useState("");
	const [carregando, setCarregando] = useState(true);
	const [gerando, setGerando] = useState(false);
	const [buscandoCliente, setBuscandoCliente] = useState(false);
	const [camposComErro, setCamposComErro] = useState<Set<keyof ClienteOrcamento>>(new Set());
	const [itensOrcamento, setItensOrcamento] = useState<ItemOrcamento[]>([]);
	const [cliente, setCliente] = useState<ClienteOrcamento>(clienteInicial);
	const [page, setPage] = useState(1);

	useEffect(() => {
		async function carregarProdutos() {
			try {
				setCarregando(true);
				const data = await apiFetch("/api/orcamentos/produtos");
				if (!data?.ok) throw new Error(data?.error || "Erro ao carregar produtos");
				setProdutos(data.produtos || []);
			} catch (error) {
				console.error("Erro ao carregar produtos do orçamento:", error);
				toast.error("Erro ao carregar produtos.");
			} finally {
				setCarregando(false);
			}
		}
		carregarProdutos();
	}, []);

	const produtosFiltrados = useMemo(() => {
		const termo = busca.trim().toLowerCase();
		return produtos.filter((p) =>
			(p.part_number || "").toLowerCase().includes(termo) ||
			(p.nome || "").toLowerCase().includes(termo) ||
			(p.descricao || "").toLowerCase().includes(termo)
		);
	}, [produtos, busca]);

	const totalPages = Math.max(1, Math.ceil(produtosFiltrados.length / PAGE_SIZE));
	const safePage = Math.min(page, totalPages);
	const produtosPaginados = produtosFiltrados.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

	const totalGeral = useMemo(
		() => itensOrcamento.reduce((acc, item) => acc + item.total_item, 0),
		[itensOrcamento]
	);

	// ─── Lookups ────────────────────────────────────────────────────────────────

	async function buscarClientePorDocumento(digits: string) {
		if (digits.length !== 11 && digits.length !== 14) return;
		setBuscandoCliente(true);
		try {
			const data = await apiFetch(`/api/clientes/documento/${digits}`);
			if (data?.ok && data?.found && data?.cliente) {
				const c = data.cliente;
				setCliente((prev) => ({
					...prev,
					nome_cliente: c.nome || prev.nome_cliente,
					email_cliente: c.email || prev.email_cliente,
					telefone_cliente: c.telefone ? maskPhone(c.telefone) : prev.telefone_cliente,
					cep: c.cep ? maskCep(c.cep) : prev.cep,
					logradouro: c.logradouro || prev.logradouro,
					numero: c.numero || prev.numero,
					complemento: c.complemento || prev.complemento,
					bairro: c.bairro || prev.bairro,
					cidade: c.cidade || prev.cidade,
					uf: c.uf || prev.uf,
				}));
				toast.success("Dados do cliente preenchidos automaticamente.");
			}
		} catch {
			// falha silenciosa — o usuário preenche manualmente
		} finally {
			setBuscandoCliente(false);
		}
	}

	async function buscarCep(digits: string) {
		if (digits.length !== 8) return;
		try {
			const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
			const text = await res.text();
			const data = JSON.parse(text);
			if (data.erro) {
				toast.error("CEP não encontrado.");
				return;
			}
			setCliente((prev) => ({
				...prev,
				logradouro: data.logradouro ?? "",
				bairro: data.bairro ?? "",
				cidade: data.localidade ?? "",
				uf: data.uf ?? "",
			}));
		} catch (e) {
			console.error("[buscarCep]", e);
			toast.error("Erro ao consultar CEP.");
		}
	}

	// ─── Handlers do cliente ────────────────────────────────────────────────────

	function limparErro(campo: keyof ClienteOrcamento) {
		setCamposComErro((prev) => {
			if (!prev.has(campo)) return prev;
			const next = new Set(prev);
			next.delete(campo);
			return next;
		});
	}

	function setField(campo: keyof ClienteOrcamento, valor: string) {
		setCliente((prev) => ({ ...prev, [campo]: valor }));
		limparErro(campo);
	}

	function handleCpfCnpj(raw: string) {
		const masked = maskCpfCnpj(raw);
		setCliente((prev) => ({ ...prev, cpf_cnpj: masked }));
		limparErro("cpf_cnpj");
		const digits = masked.replace(/\D/g, "");
		if (digits.length === 11 || digits.length === 14) {
			buscarClientePorDocumento(digits);
		}
	}

	function handleCep(raw: string) {
		const masked = maskCep(raw);
		setCliente((prev) => ({ ...prev, cep: masked }));
		limparErro("cep");
		const digits = masked.replace(/\D/g, "");
		if (digits.length === 8) buscarCep(digits);
	}

	// ─── Orçamento ──────────────────────────────────────────────────────────────

	function adicionarAoOrcamento(produto: ProdutoOrcamento) {
		const precoBase = Number(produto.preco_base) || 0;
		setItensOrcamento((prev) => {
			const existente = prev.find((i) => i.id_produto === produto.id_produto);
			if (existente) {
				return prev.map((item) => {
					if (item.id_produto !== produto.id_produto) return item;
					const qtd = item.quantidade + 1;
					return { ...item, quantidade: qtd, total_item: (item.preco_vendedor ?? item.preco_base) * qtd };
				});
			}
			return [
				...prev,
				{
					id_produto: produto.id_produto,
					part_number: produto.part_number,
					nome: produto.nome,
					descricao: produto.descricao,
					preco_base: precoBase,
					preco_vendedor: null,
					preco_vendedor_texto: "",
					quantidade: 1,
					total_item: precoBase,
					favorito: false,
				},
			];
		});
		toast.success("Produto adicionado ao orçamento.");
	}

	function alterarQuantidade(idProduto: number, quantidade: number) {
		if (!quantidade || quantidade < 1) return;
		setItensOrcamento((prev) =>
			prev.map((item) => {
				if (item.id_produto !== idProduto) return item;
				return { ...item, quantidade, total_item: (item.preco_vendedor ?? item.preco_base) * quantidade };
			})
		);
	}

	function alterarPrecoVendedor(idProduto: number, texto: string) {
		const precoVendedor = parseCurrencyInput(texto);
		setItensOrcamento((prev) =>
			prev.map((item) => {
				if (item.id_produto !== idProduto) return item;
				const preco = precoVendedor != null && precoVendedor > 0 ? precoVendedor : item.preco_base;
				return {
					...item,
					preco_vendedor_texto: texto,
					preco_vendedor: precoVendedor,
					total_item: preco * item.quantidade,
				};
			})
		);
	}

	function toggleFavorito(idProduto: number) {
		setItensOrcamento((prev) =>
			prev.map((item) =>
				item.id_produto === idProduto ? { ...item, favorito: !item.favorito } : item
			)
		);
	}

	function removerItem(idProduto: number) {
		setItensOrcamento((prev) => prev.filter((i) => i.id_produto !== idProduto));
		toast.success("Item removido do orçamento.");
	}

	function validarCliente(): Set<keyof ClienteOrcamento> {
		const erros = new Set<keyof ClienteOrcamento>();
		const d = (v: string) => v.replace(/\D/g, "");

		const cpf = d(cliente.cpf_cnpj);
		if (cpf.length !== 11 && cpf.length !== 14) erros.add("cpf_cnpj");
		if (!cliente.nome_cliente.trim()) erros.add("nome_cliente");
		if (!cliente.email_cliente.trim() || !cliente.email_cliente.includes("@")) erros.add("email_cliente");
		if (d(cliente.telefone_cliente).length < 10) erros.add("telefone_cliente");
		if (d(cliente.cep).length !== 8) erros.add("cep");
		if (!cliente.logradouro.trim()) erros.add("logradouro");
		if (!cliente.numero.trim()) erros.add("numero");
		if (!cliente.bairro.trim()) erros.add("bairro");
		if (!cliente.cidade.trim()) erros.add("cidade");
		if (cliente.uf.trim().length !== 2) erros.add("uf");

		return erros;
	}

	async function gerarOrcamento() {
		const erros = validarCliente();
		if (erros.size > 0) {
			setCamposComErro(erros);
			toast.error("Preencha todos os campos obrigatórios antes de gerar o orçamento.");
			return;
		}
		setCamposComErro(new Set());

		if (itensOrcamento.length === 0) {
			toast.error("Adicione itens ao orçamento.");
			return;
		}

		try {
			setGerando(true);

			const payload = {
				cliente: {
					nome_cliente: cliente.nome_cliente.trim(),
					cpf_cnpj: cliente.cpf_cnpj.trim(),
					email_cliente: cliente.email_cliente.trim(),
					telefone_cliente: cliente.telefone_cliente.trim(),
					cep: cliente.cep.trim(),
					logradouro: cliente.logradouro.trim(),
					numero: cliente.numero.trim(),
					complemento: cliente.complemento.trim(),
					bairro: cliente.bairro.trim(),
					cidade: cliente.cidade.trim(),
					uf: cliente.uf.trim(),
					observacoes: cliente.observacoes.trim(),
					data_validade: cliente.data_validade || null,
				},
				itens: itensOrcamento.map((item) => ({
					id_produto: item.id_produto,
					quantidade: item.quantidade,
					preco_vendedor: item.preco_vendedor,
					favorito: item.favorito,
				})),
			};

			const dataCriacao = await apiFetch("/api/orcamentos", {
				method: "POST",
				body: JSON.stringify(payload),
			});

			if (!dataCriacao?.ok) throw new Error(dataCriacao?.error || "Erro ao criar orçamento");

			const idOrcamento = dataCriacao.orcamento?.id_orcamento;
			if (!idOrcamento) throw new Error("ID do orçamento não retornado pelo backend.");

			const dataPdf = await apiFetch(`/api/orcamentos/${idOrcamento}/pdf`, { method: "POST" });
			if (!dataPdf?.ok) throw new Error(dataPdf?.error || "Erro ao gerar PDF do orçamento");
			if (!dataPdf.pdf_path) throw new Error("O caminho do PDF não foi retornado.");

			const link = document.createElement("a");
			link.href = dataPdf.pdf_path;
			const nomeArq = (cliente.nome_cliente || "Cliente")
				.normalize("NFD").replace(/[̀-ͯ]/g, "")
				.replace(/[^a-zA-Z0-9\s]/g, "")
				.trim().replace(/\s+/g, "-").toUpperCase();
			link.download = `Orcamento-${nomeArq}-${dataCriacao.orcamento.numero_orcamento}.pdf`;
			document.body.appendChild(link);
			link.click();
			document.body.removeChild(link);

			toast.success(`Orçamento ${dataCriacao.orcamento.numero_orcamento} gerado com sucesso`);
			setItensOrcamento([]);
			setCliente(clienteInicial);
		} catch (error) {
			console.error("Erro ao gerar orçamento:", error);
			toast.error(error instanceof Error ? error.message : "Erro ao gerar orçamento.");
		} finally {
			setGerando(false);
		}
	}

	// ─── Render ──────────────────────────────────────────────────────────────────

	return (
		<div className="min-h-screen bg-background">
			<main className="container mx-auto px-4 py-6 space-y-6">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
					<div>
						<h1 className="text-2xl font-bold">Novo Orçamento</h1>
						<p className="text-sm text-muted-foreground">
							Gere orçamentos frios com preço base, sem expor regras comerciais.
						</p>
					</div>
				</div>

				{/* ── Dados do cliente ─────────────────────────────────────────────── */}
				<Card>
					<CardHeader>
						<CardTitle>Dados do cliente</CardTitle>
						<CardDescription>
							Informe o CPF ou CNPJ para preenchimento automático, ou preencha manualmente.
						</CardDescription>
					</CardHeader>

					<CardContent className="grid gap-4 md:grid-cols-2">
						{/* CPF/CNPJ — primeiro campo */}
						<Input
							placeholder="CPF / CNPJ *"
							value={cliente.cpf_cnpj}
							disabled={buscandoCliente}
							onChange={(e) => handleCpfCnpj(e.target.value)}
							className={cn(camposComErro.has("cpf_cnpj") && "border-red-500 focus-visible:ring-red-500")}
						/>

						<Input
							placeholder="Nome do cliente *"
							value={cliente.nome_cliente}
							onChange={(e) => setField("nome_cliente", e.target.value)}
							className={cn(camposComErro.has("nome_cliente") && "border-red-500 focus-visible:ring-red-500")}
						/>

						<Input
							type="email"
							placeholder="E-mail *"
							value={cliente.email_cliente}
							onChange={(e) => setField("email_cliente", e.target.value)}
							className={cn(camposComErro.has("email_cliente") && "border-red-500 focus-visible:ring-red-500")}
						/>

						<Input
							placeholder="Telefone *"
							value={cliente.telefone_cliente}
							onChange={(e) => setField("telefone_cliente", maskPhone(e.target.value))}
							className={cn(camposComErro.has("telefone_cliente") && "border-red-500 focus-visible:ring-red-500")}
						/>

						<Input
							placeholder="CEP *"
							value={cliente.cep}
							onChange={(e) => handleCep(e.target.value)}
							className={cn(camposComErro.has("cep") && "border-red-500 focus-visible:ring-red-500")}
						/>

						<Input
							placeholder="Logradouro *"
							value={cliente.logradouro}
							onChange={(e) => setField("logradouro", e.target.value)}
							className={cn(camposComErro.has("logradouro") && "border-red-500 focus-visible:ring-red-500")}
						/>

						<Input
							placeholder="Número *"
							value={cliente.numero}
							onChange={(e) => setField("numero", e.target.value)}
							className={cn(camposComErro.has("numero") && "border-red-500 focus-visible:ring-red-500")}
						/>

						<Input
							placeholder="Complemento"
							value={cliente.complemento}
							onChange={(e) => setField("complemento", e.target.value)}
						/>

						<Input
							placeholder="Bairro *"
							value={cliente.bairro}
							onChange={(e) => setField("bairro", e.target.value)}
							className={cn(camposComErro.has("bairro") && "border-red-500 focus-visible:ring-red-500")}
						/>

						<div className="grid grid-cols-[1fr_90px] gap-4">
							<Input
								placeholder="Cidade *"
								value={cliente.cidade}
								onChange={(e) => setField("cidade", e.target.value)}
								className={cn(camposComErro.has("cidade") && "border-red-500 focus-visible:ring-red-500")}
							/>
							<Input
								placeholder="UF *"
								value={cliente.uf}
								onChange={(e) => setField("uf", e.target.value.toUpperCase().slice(0, 2))}
								maxLength={2}
								className={cn(camposComErro.has("uf") && "border-red-500 focus-visible:ring-red-500")}
							/>
						</div>

						<div>
							<label className="text-xs text-muted-foreground mb-1 block">Validade do orçamento</label>
							<Input
								type="date"
								value={cliente.data_validade}
								onChange={(e) => setField("data_validade", e.target.value)}
							/>
						</div>

						<div className="md:col-span-2">
							<Input
								placeholder="Observações"
								value={cliente.observacoes}
								onChange={(e) => setField("observacoes", e.target.value)}
							/>
						</div>
					</CardContent>
				</Card>

				{/* ── Produtos ──────────────────────────────────────────────────────── */}
				<Card>
					<CardHeader>
						<CardTitle>Produtos</CardTitle>
						<CardDescription>Adicione produtos ao orçamento.</CardDescription>
					</CardHeader>

					<CardContent className="space-y-4">
						<Input
							placeholder="Buscar por part number, nome ou descrição"
							value={busca}
							onChange={(e) => { setBusca(e.target.value); setPage(1); }}
						/>

						<div className="overflow-x-auto border rounded-md">
							<table className="w-full text-sm">
								<thead className="bg-muted/50">
									<tr>
										<th className="p-3 text-left">PN</th>
										<th className="p-3 text-left">Produto</th>
										<th className="p-3 text-left">Descrição</th>
										<th className="p-3 text-right">Preço</th>
										<th className="p-3 text-right">Ação</th>
									</tr>
								</thead>
								<tbody>
									{carregando ? (
										<tr>
											<td colSpan={5} className="p-4 text-center text-muted-foreground">
												Carregando...
											</td>
										</tr>
									) : produtosFiltrados.length === 0 ? (
										<tr>
											<td colSpan={5} className="p-4 text-center text-muted-foreground">
												Nenhum produto encontrado.
											</td>
										</tr>
									) : (
										produtosPaginados.map((produto) => (
											<tr key={produto.id_produto} className="border-t">
												<td className="p-3">{produto.part_number || "-"}</td>
												<td className="p-3">{produto.nome}</td>
												<td className="p-3">{produto.descricao || "-"}</td>
												<td className="p-3 text-right">
													{formatCurrency(Number(produto.preco_base) || 0)}
												</td>
												<td className="p-3 text-right">
													<Button
														type="button"
														variant="outline"
														onClick={() => adicionarAoOrcamento(produto)}
													>
														Adicionar
													</Button>
												</td>
											</tr>
										))
									)}
								</tbody>
							</table>
						</div>

						{totalPages > 1 && (
							<div className="flex items-center justify-between pt-1">
								<p className="text-xs text-muted-foreground">
									{(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, produtosFiltrados.length)} de {produtosFiltrados.length} produtos
								</p>
								<div className="flex items-center gap-1">
									<Button
										type="button" variant="outline" size="sm" className="h-7 w-7 p-0"
										disabled={safePage === 1}
										onClick={() => setPage((p) => p - 1)}
									>
										<ChevronLeft className="h-3.5 w-3.5" />
									</Button>
									<span className="px-2 text-xs">{safePage} / {totalPages}</span>
									<Button
										type="button" variant="outline" size="sm" className="h-7 w-7 p-0"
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

				{/* ── Revisão ───────────────────────────────────────────────────────── */}
				<Card>
					<CardHeader>
						<CardTitle>Orçamento</CardTitle>
						<CardDescription>Revise os itens antes de gerar o documento.</CardDescription>
					</CardHeader>

					<CardContent className="space-y-4">
						{itensOrcamento.length === 0 ? (
							<p className="text-sm text-muted-foreground">Nenhum item.</p>
						) : (
							<div className="overflow-x-auto border rounded-md">
								<table className="w-full text-sm">
									<thead className="bg-muted/50">
										<tr>
											<th className="p-3 text-left">PN</th>
											<th className="p-3 text-left">Descrição</th>
											<th className="p-3 text-right">Preço ref.</th>
											<th className="p-3 text-right">Preço vendedor</th>
											<th className="p-3 text-center">Qtd.</th>
											<th className="p-3 text-right">Total</th>
											<th className="p-3 text-center">Fav.</th>
											<th className="p-3 text-right">Ação</th>
										</tr>
									</thead>
									<tbody>
										{itensOrcamento.map((item) => (
											<tr
												key={item.id_produto}
												className={cn("border-t", item.favorito && "bg-yellow-50 dark:bg-yellow-950/20")}
											>
												<td className="p-3">{item.part_number || "-"}</td>
												<td className="p-3">{item.descricao || item.nome}</td>
												<td className="p-3 text-right text-muted-foreground">
													{formatCurrency(item.preco_base)}
												</td>
												<td className="p-3 text-right">
													<Input
														type="text"
														inputMode="decimal"
														placeholder={formatCurrency(item.preco_base)}
														value={item.preco_vendedor_texto}
														onChange={(e) => alterarPrecoVendedor(item.id_produto, e.target.value)}
														className="ml-auto w-32 text-right"
													/>
												</td>
												<td className="p-3 text-center">
													<Input
														type="number"
														min={1}
														value={item.quantidade}
														onChange={(e) =>
															alterarQuantidade(item.id_produto, Number(e.target.value))
														}
														className="mx-auto w-20 text-center"
													/>
												</td>
												<td className="p-3 text-right font-medium">
													{formatCurrency(item.total_item)}
												</td>
												<td className="p-3 text-center">
													<button
														type="button"
														title={item.favorito ? "Remover favorito" : "Marcar como favorito do cliente"}
														onClick={() => toggleFavorito(item.id_produto)}
														className="rounded p-1 transition-colors hover:bg-muted"
													>
														<Star
															className={cn(
																"h-4 w-4 transition-colors",
																item.favorito
																	? "fill-yellow-400 text-yellow-400"
																	: "text-muted-foreground"
															)}
														/>
													</button>
												</td>
												<td className="p-3 text-right">
													<Button
														type="button"
														variant="destructive"
														size="sm"
														onClick={() => removerItem(item.id_produto)}
													>
														Remover
													</Button>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)}

						<div className="flex flex-col gap-4 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
							<div>
								<p className="text-sm text-muted-foreground">Total geral</p>
								<p className="text-2xl font-bold">{formatCurrency(totalGeral)}</p>
							</div>
							<Button type="button" onClick={gerarOrcamento} disabled={gerando}>
								{gerando ? "Gerando..." : "Gerar orçamento"}
							</Button>
						</div>
					</CardContent>
				</Card>
			</main>

		</div>
	);
}
