// =============================================
// PricingProductsTab.tsx
// -------------------------------------------------
// Objetivo:
// - Centralizar a gestão de preços dos produtos
// - Ser reutilizado dentro da tela de Price Engine
// - Permitir:
//   • busca de produtos
//   • edição individual de preço
//   • importação em massa por planilha
//   • download do modelo CSV
// =============================================
import { useEffect, useRef, useState } from "react";
import { Search, Edit, Upload, Download } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
import noImage from "@/assets/products/noImage.png";
import apiFetch from "@/lib/apiFetch";

const PLACEHOLDER = noImage as unknown as string;

/**
 * Resolve o caminho da imagem do produto.
 * Trata URLs absolutas, caminhos de upload e fallback.
 */
const resolveImgSrc = (img?: string) => {
	if (!img) return PLACEHOLDER;

	const clean = String(img).trim();

	if (clean.startsWith("http://") || clean.startsWith("https://")) {
		return clean;
	}

	if (clean.startsWith("/assets/")) return clean;

	if (clean.startsWith("/api/uploads/")) {
		return clean;
	}

	if (clean.startsWith("/uploads/")) {
		return `/api${clean}`;
	}

	if (clean.startsWith("uploads/")) {
		return `/api/${clean}`;
	}

	const pareceUpload = /_\d{10,}/.test(clean);
	if (pareceUpload) {
		return `/api/uploads/fotos/${clean.replace(/^\/+/, "")}`;
	}

	return `/api/uploads/fotos/${clean.replace(/^\/+/, "")}`;
};

interface Product {
	id_produto: number;
	nome: string;
	descricao: string;
	partNumber: string;
	imagem: string;
	ativo: number;
	preco_base: number;
}

const PricingProductsTab = () => {
	const { toast } = useToast();

	const [dialogOpen, setDialogOpen] = useState(false);
	const [searchQuery, setSearchQuery] = useState("");
	const [editingProduct, setEditingProduct] = useState<Product | null>(null);
	const [produtos, setProdutos] = useState<Product[]>([]);
	const [loading, setLoading] = useState(true);
	const [importing, setImporting] = useState(false);

	const fileInputRef = useRef<HTMLInputElement | null>(null);

	// ================================
	// Buscar produtos
	// ================================
	const fetchProdutos = async () => {
		try {
			setLoading(true);

			const data = await apiFetch("/api/produtos");

			const mapped = data.map((p: any) => ({
				id_produto: p.id,
				nome: p.nome,
				descricao: p.descricao || "",
				partNumber: p.part_number || "",
				imagem: p.imagem || "",
				ativo: p.ativo ? 1 : 0,
				preco_base: parseFloat(p.preco_base) || 0,
			}));

			setProdutos(mapped);
		} catch (err) {
			console.error(err);
			toast({
				title: "Erro ao carregar produtos",
				variant: "destructive",
			});
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchProdutos();
	}, []);

	// ================================
	// Atualizar preço base
	// ================================
	const handleSavePrices = async () => {
		if (!editingProduct?.id_produto) return;

		try {
			await apiFetch(`/api/produtos/${editingProduct.id_produto}/precos`, {
				method: "PUT",
				body: JSON.stringify({
					preco_base: editingProduct.preco_base,
				}),
			});

			toast({
				title: "Preço atualizado com sucesso!",
			});

			setDialogOpen(false);
			setEditingProduct(null);
			await fetchProdutos();
		} catch (error) {
			console.error(error);
			toast({
				title: "Erro ao atualizar preço",
				variant: "destructive",
			});
		}
	};

	// ================================
	// Baixar modelo
	// ================================
	const handleDownloadModelo = () => {
		const csv = [
			"part_number,preco_base",
			"62100019,199.90",
			"62105442,3499.00",
			"62112192,89.50",
		].join("\n");

		const blob = new Blob([csv], {
			type: "text/csv;charset=utf-8;",
		});

		const url = window.URL.createObjectURL(blob);
		const link = document.createElement("a");

		link.href = url;
		link.download = "modelo-importacao-precos.csv";
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
		window.URL.revokeObjectURL(url);
	};

	// ================================
	// Abrir seletor de arquivo
	// ================================
	const handleOpenFileSelector = () => {
		fileInputRef.current?.click();
	};

	// ================================
	// Importar planilha
	// ================================
	const handleImportPlanilha = async (
		event: React.ChangeEvent<HTMLInputElement>,
	) => {
		const file = event.target.files?.[0];

		if (!file) return;

		try {
			setImporting(true);

			const formData = new FormData();
			formData.append("arquivo", file);

			const data = await apiFetch("/api/produtos/importar-precos", {
				method: "POST",
				body: formData,
			});

			if (!data?.ok) {
				throw new Error(data?.error || "Falha ao importar planilha.");
			}

			toast({
				title: "Importação concluída com sucesso!",
				description:
					data?.message || "Os preços foram atualizados com sucesso.",
			});

			await fetchProdutos();
		} catch (error: any) {
			console.error(error);

			toast({
				title: "Erro ao importar planilha",
				description:
					error?.message || "Não foi possível processar a planilha enviada.",
				variant: "destructive",
			});
		} finally {
			setImporting(false);

			if (fileInputRef.current) {
				fileInputRef.current.value = "";
			}
		}
	};

	// ================================
	// Filtrar produtos
	// ================================
	const filteredProducts = produtos.filter((p) => {
		const term = searchQuery.toLowerCase();

		return (
			p.nome.toLowerCase().includes(term) ||
			p.partNumber.toLowerCase().includes(term)
		);
	});

	if (loading) {
		return (
			<div className="flex h-40 items-center justify-center">
				<p className="animate-pulse text-muted-foreground">
					Carregando produtos...
				</p>
			</div>
		);
	}

	return (
		<div className="space-y-6">
			<header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
				<div>
					<h2 className="text-2xl font-bold">Produtos e Preços</h2>
					<p className="text-muted-foreground">
						{filteredProducts.length} produto(s) encontrado(s)
					</p>
				</div>

				<div className="flex flex-col gap-2 sm:flex-row">
					<Button
						variant="outline"
						onClick={handleDownloadModelo}
						className="w-full sm:w-auto"
					>
						<Download className="mr-2 h-4 w-4" />
						Baixar modelo
					</Button>

					<Button
						onClick={handleOpenFileSelector}
						disabled={importing}
						className="w-full sm:w-auto"
					>
						<Upload className="mr-2 h-4 w-4" />
						{importing ? "Importando..." : "Importar planilha"}
					</Button>

					<input
						ref={fileInputRef}
						type="file"
						accept=".csv,.xlsx,.xls"
						className="hidden"
						onChange={handleImportPlanilha}
					/>
				</div>
			</header>

			<div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
				<p className="font-medium">Formato esperado da planilha</p>
				<p className="mt-1">
					A planilha deve conter as colunas:
					<strong> part_number, preco_base</strong>
				</p>
				<p className="mt-1">
					O sistema fará o vínculo pelo <strong>part_number</strong>.
				</p>
			</div>

			<div className="relative w-full md:w-1/2">
				<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
				<Input
					placeholder="Buscar por nome ou PN..."
					value={searchQuery}
					onChange={(e) => setSearchQuery(e.target.value)}
					className="pl-10"
				/>
			</div>

			<section className="overflow-x-auto rounded-lg border bg-background">
				<table className="w-full min-w-[900px] text-sm">
					<thead className="bg-muted/50">
						<tr className="border-b">
							<th className="p-3 text-left font-semibold">Imagem</th>
							<th className="p-3 text-left font-semibold">Produto</th>
							<th className="p-3 text-left font-semibold">PN</th>
							<th className="p-3 text-left font-semibold">Descrição</th>
							<th className="p-3 text-left font-semibold">Preço Base</th>
							<th className="p-3 text-left font-semibold">Status</th>
							<th className="p-3 text-right font-semibold">Ações</th>
						</tr>
					</thead>

					<tbody>
						{filteredProducts.length === 0 ? (
							<tr>
								<td
									colSpan={7}
									className="p-6 text-center text-muted-foreground"
								>
									Nenhum produto encontrado.
								</td>
							</tr>
						) : (
							filteredProducts.map((product) => (
								<tr
									key={product.id_produto}
									className="border-b transition-colors hover:bg-muted/30"
								>
									<td className="p-3 align-middle">
										<div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded border bg-muted">
											<img
												src={resolveImgSrc(product.imagem)}
												alt={product.nome}
												className="h-full w-full object-contain"
												onError={(e) => {
													const img = e.currentTarget;

													if (img.dataset.fallback === "1") return;
													img.dataset.fallback = "1";
													img.onerror = null;
													img.src = PLACEHOLDER;
												}}
											/>
										</div>
									</td>

									<td className="p-3 align-middle font-medium">
										{product.nome}
									</td>

									<td className="p-3 align-middle text-muted-foreground">
										{product.partNumber || "-"}
									</td>

									<td className="max-w-[320px] p-3 align-middle text-muted-foreground">
										<div className="line-clamp-2">
											{product.descricao || "-"}
										</div>
									</td>

									<td className="p-3 align-middle font-semibold text-primary">
										R$ {product.preco_base.toLocaleString("pt-BR")}
									</td>

									<td className="p-3 align-middle">
										<span
											className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
												product.ativo
													? "bg-green-100 text-green-700"
													: "bg-red-100 text-red-700"
											}`}
										>
											{product.ativo ? "Ativo" : "Inativo"}
										</span>
									</td>

									<td className="p-3 align-middle">
										<div className="flex justify-end gap-2">
											<Button
												variant="outline"
												size="sm"
												onClick={() => {
													setEditingProduct(product);
													setDialogOpen(true);
												}}
											>
												<Edit className="mr-2 h-4 w-4" />
												Alterar Preço
											</Button>
										</div>
									</td>
								</tr>
							))
						)}
					</tbody>
				</table>
			</section>

			<Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>Editar Preço</DialogTitle>
						<DialogDescription>
							Ajuste o preço base do produto selecionado.
						</DialogDescription>
					</DialogHeader>

					{editingProduct && (
						<div className="grid gap-4 py-4">
							<div>
								<Label>Produto</Label>
								<p className="font-semibold">{editingProduct.nome}</p>
							</div>

							<div className="grid gap-2">
								<Label htmlFor="preco_base">Preço Base (R$)</Label>
								<Input
									id="preco_base"
									type="number"
									step="0.01"
									value={editingProduct.preco_base}
									onChange={(e) =>
										setEditingProduct({
											...editingProduct,
											preco_base: parseFloat(e.target.value || "0"),
										})
									}
								/>
							</div>
						</div>
					)}

					<DialogFooter>
						<Button variant="outline" onClick={() => setDialogOpen(false)}>
							Cancelar
						</Button>
						<Button onClick={handleSavePrices}>Salvar</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
};

export default PricingProductsTab;