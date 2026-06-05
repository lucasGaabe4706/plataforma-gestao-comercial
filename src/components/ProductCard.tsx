import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Product, useProposal } from "@/context/ProposalContext";
import { Package, Plane, Lock, Handshake, Trash2 } from "lucide-react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";

interface ProductCardProps {
	product: Product;
	onAdd: (
		product: Product,
		quantidade: number,
		valorUnitario: number,
		prazo: string,
	) => void;
	onRemove: (productId: number, nome: string) => void;
	onShowImportInfo?: (product: Product) => void;
	onShowNegotiationInfo?: (product: Product) => void;
	isAdded?: boolean;
}

const badgeColors = ["bg-badge-green/10 text-badge-blue border-badge-green/20"];

const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const PLACEHOLDER = `${API}/uploads/usuarios/default-avatar.png`;

const resolveImgSrc = (img?: string) => {
	if (!img) return PLACEHOLDER;

	const clean = String(img).trim();

	if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
	if (clean.startsWith("/assets/")) return clean;
	if (clean.startsWith("/api/uploads/")) return `${API}${clean.replace(/^\/api/, "")}`;
	if (clean.startsWith("/uploads/")) return `${API}${clean}`;
	if (clean.startsWith("uploads/")) return `${API}/${clean}`;

	const pareceUpload = /_\d{10,}/.test(clean);
	if (pareceUpload) {
		return `${API}/uploads/fotos/${clean.replace(/^\/+/, "")}`;
	}

	return `/assets/products/${clean.replace(/^\/+/, "")}`;
};

const formatBRL = (n: number) =>
	(Number(n) || 0).toLocaleString("pt-BR", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});

export const ProductCard = ({
	product,
	onAdd,
	onRemove,
	onShowImportInfo,
	onShowNegotiationInfo,
	isAdded,
}: ProductCardProps) => {
	const { selectedProducts, updateProduct } = useProposal();

	const selectedItem = useMemo(() => {
		return selectedProducts.find((p) => p.id === product.id) || null;
	}, [selectedProducts, product.id]);

	const [quantidade, setQuantidade] = useState(1);
	const [prazo, setPrazo] = useState("Pronta entrega");

	const hydratedRef = useRef(false);

	const precoBaseNumerico = useMemo(() => {
		if (typeof product.precoBase === "number") return product.precoBase;

		const raw = String(product.precoBase || "0")
			.replace(/\./g, "")
			.replace(",", ".");

		return Number(raw) || 0;
	}, [product.precoBase]);

	const valorUnitarioAtual = useMemo(() => {
		if (isAdded && selectedItem) {
			return Number(selectedItem.valorUnitario ?? 0);
		}

		return Number(precoBaseNumerico || 0);
	}, [isAdded, selectedItem, precoBaseNumerico]);

	const total = quantidade * valorUnitarioAtual;

	const estoqueDisponivel = Number(product.estoque ?? 0);
	const podeProntaEntrega = quantidade > 0 && quantidade <= estoqueDisponivel;

	useEffect(() => {
		if (!isAdded || !selectedItem) {
			hydratedRef.current = false;
			setQuantidade(1);
			setPrazo("Pronta entrega");
			return;
		}

		if (hydratedRef.current) return;

		setQuantidade(Number(selectedItem.quantidade ?? 1));
		setPrazo(String(selectedItem.prazo ?? "Pronta entrega"));

		hydratedRef.current = true;
	}, [product.id, isAdded, selectedItem]);

	useEffect(() => {
		if (!podeProntaEntrega && prazo === "Pronta entrega") {
			setPrazo("Entrega futura");
		}
	}, [podeProntaEntrega, prazo]);

	useEffect(() => {
		if (!isAdded) return;

		updateProduct(product.id, {
			quantidade,
			prazo,
			valorUnitario: Number(precoBaseNumerico || 0),
		});
	}, [
		isAdded,
		quantidade,
		prazo,
		product.id,
		updateProduct,
		precoBaseNumerico,
	]);

	const handleAdd = () => {
		const valorFinal = Number(precoBaseNumerico || 0);

		onAdd(
			{
				...product,
				precoBase: valorFinal,
				valorUnitario: valorFinal,
				total: quantidade * valorFinal,
			},
			quantidade,
			valorFinal,
			prazo,
		);
	};

	const handleRemove = () => {
		onRemove(product.id, product.Nome);
	};

	return (
		<Card className="group h-full flex flex-col overflow-hidden transition-all hover:shadow-card-hover">
			<CardHeader className="space-y-3">
				<div className="w-full aspect-square bg-muted rounded-md overflow-hidden">
					<img
						src={resolveImgSrc(product.Imagem)}
						alt={product.Nome}
						className="w-full h-full object-contain bg-white"
						onError={(e) => {
							const img = e.currentTarget;
							if (img.dataset.fallback === "1") return;
							img.dataset.fallback = "1";
							img.src = PLACEHOLDER;
						}}
					/>
				</div>

				<CardTitle className="text-lg font-semibold">{product.Nome}</CardTitle>

				<CardDescription className="text-sm line-clamp-2">
					{product.Descricao}
				</CardDescription>

				<p className="text-xs text-muted-foreground">
					Part Number: {product.PartNumber}
				</p>

				<div className="flex items-center justify-between pt-2 border-t text-xs">
					<div className="flex items-center gap-1 text-muted-foreground">
						<Package className="h-4 w-4 text-blue-500" />
						{product.estoque ?? 0}
					</div>

					<div
						className={`flex items-center gap-1 ${
							(product.emTransito ?? 0) > 0
								? "cursor-pointer text-amber-600"
								: "text-muted-foreground"
						}`}
						onClick={() =>
							(product.emTransito ?? 0) > 0 && onShowImportInfo?.(product)
						}
						title="Em trânsito"
					>
						<Plane className="h-4 w-4" />
						{product.emTransito ?? 0}
					</div>

					<div
						className={`flex items-center gap-1 ${
							(product.emNegociacao ?? 0) > 0
								? "cursor-pointer text-yellow-600"
								: "text-muted-foreground"
						}`}
						onClick={() =>
							(product.emNegociacao ?? 0) > 0 &&
							onShowNegotiationInfo?.(product)
						}
						title="Em negociação"
					>
						<Handshake className="h-4 w-4" />
						{product.emNegociacao ?? 0}
					</div>

					<div className="flex items-center gap-1 text-muted-foreground">
						<Lock className="h-4 w-4 text-red-500" />
						{product.reservados ?? 0}
					</div>
				</div>
			</CardHeader>

			<CardContent className="space-y-4 flex-1">
				<div className="flex flex-wrap gap-2">
					{(Array.isArray(product.Etiquetas)
						? product.Etiquetas
						: String(product.Etiquetas || "")
								.split(",")
								.map((s) => s.trim())
								.filter(Boolean)
					).map((etiqueta, i) => (
						<Badge
							key={i}
							variant="outline"
							className={badgeColors[i % badgeColors.length]}
						>
							{etiqueta}
						</Badge>
					))}
				</div>

				<div>
					<Label className="text-xs">Quantidade</Label>
					<Input
						type="number"
						min="1"
						value={quantidade}
						onChange={(e) => {
							const n = Number(e.target.value);
							setQuantidade(Number.isFinite(n) && n > 0 ? n : 1);
						}}
						className="mt-1"
					/>
				</div>

				<div>
					<Label className="text-xs">Valor Unitário (R$)</Label>
					<Input
						value={formatBRL(valorUnitarioAtual)}
						readOnly
						disabled
						className="mt-1 bg-muted cursor-not-allowed opacity-100"
					/>
					<p className="text-xs text-muted-foreground mt-1">
						Valor travado. O preço será definido pela engine de precificação.
					</p>
				</div>

				<div>
					<Label className="text-xs">Prazo</Label>
					<Select value={prazo} onValueChange={setPrazo}>
						<SelectTrigger className="mt-1">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="Pronta entrega" disabled={!podeProntaEntrega}>
								Pronta entrega
							</SelectItem>
							<SelectItem value="Entrega futura">Entrega futura</SelectItem>
						</SelectContent>
					</Select>

					{!podeProntaEntrega && (
						<p className="text-xs text-amber-700 mt-1">
							Sem estoque disponível para “Pronta entrega” nesta quantidade.
							Selecione “Entrega futura”.
						</p>
					)}
				</div>

				{quantidade > 0 && (
					<div className="pt-2 border-t font-semibold">
						Total: R$
						{total.toLocaleString("pt-BR", {
							minimumFractionDigits: 2,
							maximumFractionDigits: 2,
						})}
					</div>
				)}
			</CardContent>

			<CardFooter className="flex gap-2">
				{!isAdded ? (
					<Button onClick={handleAdd} className="w-full">
						Adicionar à proposta
					</Button>
				) : (
					<>
						<Button variant="secondary" className="w-full" disabled>
							Atualizado ✓
						</Button>
						<Button
							variant="destructive"
							onClick={handleRemove}
							className="shrink-0"
							title="Remover item"
						>
							<Trash2 className="h-4 w-4" />
						</Button>
					</>
				)}
			</CardFooter>
		</Card>
	);
};
