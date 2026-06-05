import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Header } from "@/components/Header";
import { Stepper } from "@/components/Stepper";
import { ProductCard } from "@/components/ProductCard";
import { useProposal, Product } from "@/context/ProposalContext";
import { toast } from "sonner";
import { Footer } from "@/components/Footer";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";

const PAGE_SIZE = 12;
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogDescription,
	DialogFooter,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/apiFetch";

type NegotiationInfo = {
	numero_proposta: string;
	cliente: string;
	quantidade?: number;
};

const Produtos = () => {
const loadedProposalRef = useRef<string | null>(null);

	const navigate = useNavigate();
	const {
		selectedProducts,
		addProduct,
		removeProduct,
		loadProposal,
		setEditingProposalId,
	} = useProposal();

	const [products, setProducts] = useState<Product[]>([]);
	const [busca, setBusca] = useState("");
	const [page, setPage] = useState(1);
	const [loading, setLoading] = useState(true);

	const [searchParams] = useSearchParams();
	const propostaId = searchParams.get("editar");

	const [selectedImport, setSelectedImport] = useState<any[] | null>(null);
	const [showImportModal, setShowImportModal] = useState(false);

	const [showNegotiationModal, setShowNegotiationModal] = useState(false);
	const [negotiationInfo, setNegotiationInfo] = useState<
		NegotiationInfo[] | null
	>(null);
	const [negotiationProduct, setNegotiationProduct] = useState<Product | null>(
		null,
	);

	// 🔹 Carregar produtos do backend
	useEffect(() => {
		const fetchProducts = async () => {
			try {
				const data = await apiFetch("/api/produtos");
				console.log("Produtos carregados:", data);

				const mapped: Product[] = data.map((item: any) => ({
					id: item.id,
					Nome: item.nome,
					Descricao: item.descricao || "",
					PartNumber: item.part_number || "",
					Imagem: item.imagem
						? (item.imagem.startsWith("/assets/") || item.imagem.startsWith("http") ? item.imagem : `/api${item.imagem}`)
						: "noImage.png",
					Etiquetas: item.etiquetas || [],
					precoBase: Number(item.preco_base || 0),
					precoMinimo: Number(item.preco_minimo || 0),
					estoque: Number(item.disponivel || 0),
					emTransito: Number(item.em_transito || 0),

					// ✅ em negociação
					emNegociacao: Number(item.em_negociacao || 0),

					// reservado agora é SAP
					reservados: Number(item.reservado || 0),
				}));

				setProducts(mapped);
			} catch (error) {
				console.error(error);
				toast.error("Não foi possível carregar os produtos do banco");
			} finally {
				setLoading(false);
			}
		};

		fetchProducts();
	}, []);

	// 🔹 Carregar proposta para edição, se houver
	useEffect(() => {
	if (!propostaId) return;

	if (loadedProposalRef.current === propostaId) return;

	loadedProposalRef.current = propostaId;

	setEditingProposalId(propostaId);
	loadProposal(propostaId);
}, [propostaId, setEditingProposalId, loadProposal]);

	// 🔍 Filtro de busca (local — não passa pelo contexto para não travar o input)
	const filteredProducts = useMemo(() => {
		const termo = busca.trim().toLowerCase();
		if (!termo) return products;
		return products.filter(
			(p) =>
				p.Nome.toLowerCase().includes(termo) ||
				p.Descricao.toLowerCase().includes(termo) ||
				p.PartNumber.toLowerCase().includes(termo),
		);
	}, [busca, products]);

	// ➕ Adicionar produto
	// ✅ Vendedor não informa mais valor unitário.
	//    O contexto recebe sempre o precoBase como valor inicial.
	const handleAddProduct = (
		product: Product,
		quantidade: number,
		valorUnitario: number,
		prazo: string,
	) => {
		const estoqueDisponivel = Number(product.estoque ?? 0);
		const qtd = Number(quantidade ?? 0);

		if (qtd <= 0) {
			toast.error("Informe uma quantidade válida");
			return;
		}

		let prazoFinal = prazo;

		if (prazoFinal === "Pronta entrega" && qtd > estoqueDisponivel) {
			prazoFinal = "Entrega futura";
		}

		const valorUnitarioInicial = Number(
			valorUnitario ?? product.precoBase ?? 0,
		);

		addProduct(product, qtd, valorUnitarioInicial, prazoFinal);
		toast.success(`${product.Nome} adicionado à proposta!`);
	};

	// ❌ Remover produto
	const handleRemoveProduct = (productId: number, nome: string) => {
		removeProduct(productId);
		toast.info(`${nome} removido da proposta`);
	};

	// 🧭 Avançar
	const handleNext = () => {
		if (selectedProducts.length === 0) {
			toast.error("Adicione pelo menos um produto à proposta");
			return;
		}

		if (propostaId) {
			navigate(`/comercial/propostas/dados?editar=${propostaId}`);
		} else {
			navigate("/comercial/propostas/dados");
		}
	};

	// 🔹 Modal de importações
	const handleShowImportInfo = async (product: Product) => {
		try {
			const data = await apiFetch(`/api/importacoes/produto/${product.id}`);
			console.log("Importação do produto:", data);
			setSelectedImport(Array.isArray(data) ? data : []);
			setShowImportModal(true);
		} catch (error) {
			console.error(error);
			toast.error("Nenhuma importação encontrada para este produto");
		}
	};

	// 🔹 Modal de “Em negociação”
	const handleShowNegotiationInfo = async (product: Product) => {
		try {
			setNegotiationProduct(product);

			const data = await apiFetch(
				`/api/propostas/negociacao/produto/${product.id}`,
			);
			const list: NegotiationInfo[] = Array.isArray(data) ? data : [];

			setNegotiationInfo(list);
			setShowNegotiationModal(true);
		} catch (error) {
			console.error(error);
			toast.error("Nenhuma negociação encontrada para este produto");
		}
	};

	const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
	const safePage = Math.min(page, totalPages);
	const paginatedProducts = filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

	return (
		<div className="flex flex-col min-h-screen bg-background">
			<Stepper currentStep={1} />

			<main className="flex-1 container mx-auto px-4 py-8">
				<div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
					<div>
						<h1 className="text-3xl font-bold">Selecione os Produtos</h1>
						<p className="text-muted-foreground">
							{selectedProducts?.length ?? 0} produto(s) selecionado(s)
						</p>
					</div>
					<div className="relative w-full sm:w-72">
						<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
						<Input
							type="search"
							placeholder="Buscar por nome, PN ou descrição..."
							value={busca}
							onChange={(e) => { setBusca(e.target.value); setPage(1); }}
							className="pl-10"
						/>
					</div>
				</div>

				{loading ? (
					<div className="text-center py-12 text-muted-foreground">
						Carregando produtos...
					</div>
				) : filteredProducts.length > 0 ? (
					<>
						<div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
							{paginatedProducts.map((product) => (
								<ProductCard
									key={product.id}
									product={product}
									onAdd={handleAddProduct}
									onRemove={handleRemoveProduct}
									onShowImportInfo={handleShowImportInfo}
									onShowNegotiationInfo={handleShowNegotiationInfo}
									isAdded={selectedProducts?.some((p) => p.id === product.id)}
								/>
							))}
						</div>

						{totalPages > 1 && (
							<div className="mt-6 flex items-center justify-between">
								<p className="text-sm text-muted-foreground">
									{(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredProducts.length)} de {filteredProducts.length} produtos
								</p>
								<div className="flex items-center gap-1">
									<Button
										variant="outline"
										size="sm"
										className="h-8 w-8 p-0"
										disabled={safePage === 1}
										onClick={() => setPage((p) => p - 1)}
									>
										<ChevronLeft className="h-4 w-4" />
									</Button>
									<span className="px-2 text-sm">{safePage} / {totalPages}</span>
									<Button
										variant="outline"
										size="sm"
										className="h-8 w-8 p-0"
										disabled={safePage === totalPages}
										onClick={() => setPage((p) => p + 1)}
									>
										<ChevronRight className="h-4 w-4" />
									</Button>
								</div>
							</div>
						)}
					</>
				) : (
					<div className="py-12 text-center">
						<p className="text-lg text-muted-foreground">
							Nenhum produto encontrado para "{busca}"
						</p>
					</div>
				)}

				<div className="mt-8 flex justify-end gap-4">
					<Button variant="outline" size="lg" onClick={() => navigate("/")}>
						Voltar
					</Button>

					<Button
						size="lg"
						onClick={handleNext}
						disabled={(selectedProducts?.length ?? 0) === 0}
					>
						Próximo
					</Button>
				</div>
			</main>


			{/* Modal de importações */}
			<Dialog open={showImportModal} onOpenChange={setShowImportModal}>
				<DialogContent className="sm:max-w-md bg-background text-foreground">
					<DialogHeader>
						<DialogTitle className="text-lg font-semibold">
							Detalhes da Importação
						</DialogTitle>
						<DialogDescription className="text-sm text-muted-foreground">
							Todas as importações vinculadas a este produto.
						</DialogDescription>
					</DialogHeader>

					{Array.isArray(selectedImport) && selectedImport.length > 0 ? (
						<div className="mt-4 space-y-4 text-sm leading-relaxed">
							{selectedImport.map((imp: any, index: number) => (
								<div
									key={index}
									className="p-4 rounded-md border border-border bg-muted/40 hover:bg-muted/60 transition-colors"
								>
									<div className="flex justify-between items-center mb-2">
										<span className="font-semibold text-foreground">
											{imp.nomeProcesso || "Processo sem nome"}
										</span>

										<span
											className={`text-xs font-medium px-2 py-0.5 rounded-full ${
												imp.status === "em_andamento"
													? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200"
													: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-200"
											}`}
										>
											{imp.status === "em_andamento"
												? "Em andamento"
												: "Concluída"}
										</span>
									</div>

									<div className="space-y-1">
										<p>
											<span className="text-muted-foreground">
												Quantidade:{" "}
											</span>
											<span className="text-foreground">
												{imp.quantidade ?? 0}
											</span>
										</p>

										<p>
											<span className="text-muted-foreground">
												Data de chegada:{" "}
											</span>
											<span className="text-foreground">
												{imp.dataChegada
													? new Date(imp.dataChegada).toLocaleDateString(
															"pt-BR",
															{
																day: "2-digit",
																month: "2-digit",
																year: "numeric",
															},
														)
													: "Sem previsão"}
											</span>
										</p>
									</div>
								</div>
							))}
						</div>
					) : (
						<p className="text-sm text-muted-foreground mt-2">
							Nenhuma importação encontrada para este produto.
						</p>
					)}

					<DialogFooter className="mt-6">
						<Button variant="default" onClick={() => setShowImportModal(false)}>
							Fechar
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* Modal Em Negociação */}
			<Dialog
				open={showNegotiationModal}
				onOpenChange={setShowNegotiationModal}
			>
				<DialogContent className="sm:max-w-md bg-background text-foreground">
					<DialogHeader>
						<DialogTitle className="text-lg font-semibold">
							Em negociação
						</DialogTitle>
						<DialogDescription className="text-sm text-muted-foreground">
							{negotiationProduct
								? `Propostas que estão segurando: ${negotiationProduct.Nome}`
								: "Propostas que estão segurando este item"}
						</DialogDescription>
					</DialogHeader>

					{Array.isArray(negotiationInfo) && negotiationInfo.length > 0 ? (
						<div className="mt-4 space-y-3 text-sm">
							{negotiationInfo.map((n, idx) => (
								<div
									key={idx}
									className="p-4 rounded-md border border-border bg-muted/40"
								>
									<p className="font-semibold">
										Proposta:{" "}
										<span className="font-bold">{n.numero_proposta}</span>
									</p>

									<p className="text-muted-foreground">
										Cliente:{" "}
										<span className="text-foreground">{n.cliente}</span>
									</p>

									{typeof n.quantidade === "number" && (
										<p className="text-muted-foreground">
											Quantidade:{" "}
											<span className="text-foreground">{n.quantidade}</span>
										</p>
									)}
								</div>
							))}
						</div>
					) : (
						<p className="text-sm text-muted-foreground mt-2">
							Nenhuma negociação encontrada para este produto.
						</p>
					)}

					<DialogFooter className="mt-6">
						<Button
							variant="default"
							onClick={() => setShowNegotiationModal(false)}
						>
							Fechar
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
};

export default Produtos;
