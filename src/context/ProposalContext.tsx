// src/context/ProposalContext.tsx
/**
 * ProposalContext.tsx
 * ------------------------------------------------------------
 * Objetivo:
 * - Guardar o estado global do fluxo de proposta (produtos + cliente + modo edição)
 * - Carregar usuário logado via JWT (/api/auth/me)
 * - Suportar edição: loadProposal(id) busca /api/propostas/:id e hidrata o contexto
 *
 * Ajustes desta versão:
 * - addProduct continua aceitando valorUnitario para manter compatibilidade com o fluxo atual
 * - ProductCard e Produtos agora enviam o precoBase como valor inicial travado
 * - updateProduct recalcula total sempre que quantidade ou valorUnitario mudarem
 * - loadProposal normaliza itens do backend para o formato Product esperado no front
 * - resetProposal limpa também o editingProposalId
 * - Inclui suporte a frete_status ('definido' | 'sob_cotacao')
 * - Inclui campos auxiliares já usados no fluxo:
 *   - payment_method_code
 *   - billing_range_id
 *   - possui_inscricao_estadual
 *   - observacoes
 *   - card_code
 * - loadProposal foi envolvido em useCallback para estabilidade de referência
 */

import React, {
	createContext,
	useContext,
	useState,
	useEffect,
	useCallback,
	ReactNode,
} from "react";
import { toast } from "sonner";

const BACKEND_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

/* =====================
   Tipos
===================== */

export interface Usuario {
	id: number;
	nome: string;
	foto?: string;
}

export interface Product {
	id: number;
	Nome: string;
	Descricao: string;
	PartNumber: string;
	Imagem: string;
	Etiquetas: string[];
	quantidade?: number;
	valorUnitario?: number;
	prazo?: string;
	total?: number;
	precoBase?: number;
	precoMinimo?: number;
	estoque?: number;
	emTransito?: number;
	emNegociacao?: number;
	reservados?: number;
}

export interface ClientData {
	cpfCnpj: string;
	nomeRazaoSocial: string;
	telefone: string;
	email: string;
	cep: string;
	endereco: string;
	bairro: string;
	cidade: string;
	uf: string;
	numero: string;
	complemento: string;
	pagamento: string;
	condicao: string;
	modalidade: string;
	frete: string;
	frete_valor?: number;
	frete_status?: "definido" | "sob_cotacao";
	numero_proposta?: string;

	// campos auxiliares já usados no fluxo
	payment_method_code?: string;
	billing_range_id?: number | null;
	possui_inscricao_estadual?: boolean;
	observacoes?: string;
	card_code?: string | null;
}

interface ProposalContextType {
	selectedProducts: Product[];
	setSelectedProducts: React.Dispatch<React.SetStateAction<Product[]>>;
	clientData: ClientData;
	setClientData: React.Dispatch<React.SetStateAction<ClientData>>;

	searchQuery: string;

	usuario: Usuario | null;
	setUsuario: React.Dispatch<React.SetStateAction<Usuario | null>>;
	loadingUsuario: boolean;

	editingProposalId: string | null;
	setEditingProposalId: React.Dispatch<React.SetStateAction<string | null>>;

	origemOrcamentoId: number | null;
	setOrigemOrcamentoId: React.Dispatch<React.SetStateAction<number | null>>;

	addProduct: (
		product: Product,
		quantidade: number,
		valorUnitario: number,
		prazo: string,
	) => void;
	removeProduct: (productId: number) => void;
	updateProduct: (productId: number, updates: Partial<Product>) => void;

	updateClientData: (data: Partial<ClientData>) => void;
	setSearchQuery: (query: string) => void;

	resetProposal: () => void;
	loadProposal: (id: string) => Promise<void>;

	logout: () => void;
}

/* =====================
   Contexto
===================== */

const ProposalContext = createContext<ProposalContextType | undefined>(
	undefined,
);

/* =====================
   Utils
===================== */

const onlyDigits = (v: any) => String(v ?? "").replace(/\D/g, "");

const toNumber = (v: any, fallback = 0) => {
	const n = Number(v);
	return Number.isFinite(n) ? n : fallback;
};

const normalizeFreteStatus = (
	value: any,
): "definido" | "sob_cotacao" => {
	return String(value || "").trim().toLowerCase() === "sob_cotacao"
		? "sob_cotacao"
		: "definido";
};

/* =====================
   Valores iniciais
===================== */

const initialClientData: ClientData = {
	cpfCnpj: "",
	nomeRazaoSocial: "",
	telefone: "",
	email: "",
	cep: "",
	endereco: "",
	bairro: "",
	cidade: "",
	uf: "",
	numero: "",
	complemento: "",
	pagamento: "",
	condicao: "",
	modalidade: "",
	frete: "",
	frete_valor: 0,
	frete_status: "definido",
	numero_proposta: "",
	payment_method_code: "",
	billing_range_id: null,
	possui_inscricao_estadual: false,
	observacoes: "",
	card_code: null,
};

/* =====================
   Provider
===================== */

export const ProposalProvider = ({ children }: { children: ReactNode }) => {
	const [selectedProducts, setSelectedProducts] = useState<Product[]>([]);
	const [clientData, setClientData] = useState<ClientData>(initialClientData);
	const [searchQuery, setSearchQuery] = useState("");

	const [usuario, setUsuario] = useState<Usuario | null>(null);
	const [loadingUsuario, setLoadingUsuario] = useState(true);
	const [editingProposalId, setEditingProposalId] = useState<string | null>(null);
	const [origemOrcamentoId, setOrigemOrcamentoId] = useState<number | null>(null);

	/* =====================
     Logout (manual)
  ===================== */

	const logout = useCallback(() => {
		console.log("🚪 Logout executado");

		localStorage.removeItem("token");

		setUsuario(null);
		setSelectedProducts([]);
		setClientData(initialClientData);
		setSearchQuery("");
		setEditingProposalId(null);

		window.location.href = "/";
	}, []);

	/* =====================
     Carregar usuário logado (JWT)
  ===================== */

	useEffect(() => {
		const carregarUsuario = async () => {
			const token = localStorage.getItem("token");

			if (!token) {
				setUsuario(null);
				setLoadingUsuario(false);
				return;
			}

			try {
				const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
					headers: {
						"Content-Type": "application/json",
						Authorization: `Bearer ${token}`,
					},
				});

				if (!res.ok) {
					throw new Error("Não autenticado");
				}

				const data = await res.json();

				if (data.success) {
					// foto pode não estar no payload de tokens antigos — lê do localStorage como fallback
					const localFoto = (() => {
						try { return JSON.parse(localStorage.getItem("usuario") || "{}").foto; }
						catch { return undefined; }
					})();

					setUsuario({
						id: data.user.id_user,
						nome: data.user.nome,
						foto: data.user.foto ?? localFoto ?? null,
					});
				} else {
					setUsuario(null);
				}
			} catch (error) {
				console.warn("⚠️ Nenhum usuário logado");
				setUsuario(null);
			} finally {
				setLoadingUsuario(false);
			}
		};

		carregarUsuario();
	}, []);

	/* =====================
     Produtos
  ===================== */

	const addProduct = useCallback(
		(
			product: Product,
			quantidade: number,
			valorUnitario: number,
			prazo: string,
		) => {
			setSelectedProducts((prev) => {
				if (prev.find((p) => p.id === product.id)) {
					return prev;
				}

				const qtd = toNumber(quantidade, 1);
				const unit = toNumber(valorUnitario, 0);
				const total = qtd * unit;

				return [
					...prev,
					{
						...product,
						quantidade: qtd,
						valorUnitario: unit,
						prazo,
						total,
						precoBase: toNumber(product.precoBase ?? unit, 0),
					},
				];
			});
		},
		[],
	);

	const removeProduct = useCallback((productId: number) => {
		setSelectedProducts((prev) => prev.filter((p) => p.id !== productId));
	}, []);

	const updateProduct = useCallback(
		(productId: number, updates: Partial<Product>) => {
			setSelectedProducts((prev) =>
				prev.map((p) => {
					if (p.id !== productId) return p;

					const updated: Product = {
						...p,
						...updates,
					};

					if ("quantidade" in updates || "valorUnitario" in updates) {
						updated.total =
							toNumber(updated.quantidade, 0) *
							toNumber(updated.valorUnitario, 0);
					}

					return updated;
				}),
			);
		},
		[],
	);

	/* =====================
     Cliente
  ===================== */

	const updateClientData = useCallback((data: Partial<ClientData>) => {
		const clean: Partial<ClientData> = { ...data };

		if (clean.cpfCnpj) clean.cpfCnpj = onlyDigits(clean.cpfCnpj);
		if (clean.telefone) clean.telefone = onlyDigits(clean.telefone);
		if (clean.cep) clean.cep = onlyDigits(clean.cep);

		if (clean.frete_status !== undefined) {
			clean.frete_status = normalizeFreteStatus(clean.frete_status);
		}

		if (clean.frete_valor !== undefined) {
			const n = Number(clean.frete_valor);
			clean.frete_valor = Number.isFinite(n) && n >= 0 ? n : 0;
		}

		setClientData((prev) => {
			const freteStatusFinal = normalizeFreteStatus(
				clean.frete_status ?? prev.frete_status,
			);

			const freteValorFinal =
				freteStatusFinal === "sob_cotacao"
					? 0
					: clean.frete_valor !== undefined
						? clean.frete_valor
						: (prev.frete_valor ?? 0);

			return {
				...prev,
				...clean,
				frete_status: freteStatusFinal,
				frete_valor: freteValorFinal,
			};
		});
	}, []);

	/* =====================
     Carregar proposta existente (edição)
  ===================== */

	const loadProposal = useCallback(
		async (id: string) => {
			const token = localStorage.getItem("token");

			if (!token) {
				toast.error("Sessão expirada. Faça login novamente.");
				logout();
				return;
			}

			try {
				const res = await fetch(`/api/propostas/${id}`, {
					headers: {
						Authorization: `Bearer ${token}`,
					},
				});

				if (!res.ok) {
					throw new Error("Erro ao carregar proposta");
				}

				const data = await res.json();

				setEditingProposalId(String(id));

				setClientData({
					cpfCnpj: data.cpf_cnpj ?? data.cpfCnpj ?? "",
					nomeRazaoSocial: data.nome_cliente ?? data.clienteNome ?? "",
					telefone: data.telefone_cliente ?? data.telefone ?? "",
					email: data.email_cliente ?? data.email ?? "",
					cep: data.cep ?? "",
					endereco: data.logradouro ?? data.endereco ?? "",
					bairro: data.bairro ?? "",
					cidade: data.cidade ?? "",
					uf: data.uf ?? "",
					numero: data.numero ?? "",
					complemento: data.complemento ?? "",
					pagamento: data.pagamento ?? "",
					condicao: data.condicao ?? "",
					modalidade: data.modalidade ?? "",
					frete: data.frete ?? "",
					frete_status: normalizeFreteStatus(data.frete_status),
					frete_valor: toNumber(data.frete_valor ?? 0, 0),
					numero_proposta: data.numero_proposta ?? data.numeroProposta ?? "",

					// campos auxiliares do fluxo
					payment_method_code: data.payment_method_code ?? "",
					billing_range_id:
						data.billing_range_id !== undefined &&
						data.billing_range_id !== null
							? toNumber(data.billing_range_id, 0)
							: null,
					possui_inscricao_estadual:
						data.possui_inscricao_estadual === true ||
						data.possui_inscricao_estadual === 1,
					observacoes: data.observacoes ?? "",
					card_code: data.card_code ?? null,
				});

				const itens = Array.isArray(data.itens)
					? data.itens
					: Array.isArray(data.produtos)
						? data.produtos
						: [];

				const normalized: Product[] = itens
					.map((it: any) => {
						const qtd = toNumber(it.quantidade ?? it.qtd ?? 0, 0);
						const unit = toNumber(
							it.valorUnitario ?? it.preco_aplicado ?? it.valor_unitario ?? 0,
							0,
						);
						const total = toNumber(
							it.total ?? it.total_item ?? qtd * unit,
							qtd * unit,
						);

						return {
							id: toNumber(it.id ?? it.id_produto ?? it.idProduto ?? 0, 0),
							Nome: it.Nome ?? it.nome_produto ?? it.nome ?? "",
							Descricao: it.Descricao ?? it.descricao ?? "",
							PartNumber: it.PartNumber ?? it.part_number ?? it.partNumber ?? "",
							Imagem: it.Imagem ?? it.imagem ?? "",
							Etiquetas: Array.isArray(it.Etiquetas)
								? it.Etiquetas
								: Array.isArray(it.etiquetas)
									? it.etiquetas
									: [],
							quantidade: qtd,
							valorUnitario: unit,
							prazo: it.prazo ?? "",
							total,
							precoBase: toNumber(it.precoBase ?? it.preco_base ?? unit, unit),
							precoMinimo: toNumber(it.precoMinimo ?? it.preco_minimo ?? 0, 0),
							estoque: toNumber(it.estoque ?? it.disponivel ?? 0, 0),
							emTransito: toNumber(it.emTransito ?? it.em_transito ?? 0, 0),
							emNegociacao: toNumber(
								it.emNegociacao ?? it.em_negociacao ?? 0,
								0,
							),
							reservados: toNumber(it.reservados ?? 0, 0),
						};
					})
					.filter((p: Product) => p.id > 0);

				setSelectedProducts(normalized);

				toast.success("Proposta carregada para edição.");
			} catch (error) {
				console.error(error);
				toast.error("Não foi possível carregar a proposta");
			}
		},
		[logout],
	);

	/* =====================
     Reset
  ===================== */

	const resetProposal = useCallback(() => {
		setSelectedProducts([]);
		setClientData(initialClientData);
		setSearchQuery("");
		setEditingProposalId(null);
		setOrigemOrcamentoId(null);
	}, []);

	/* =====================
     Provider
  ===================== */

	return (
		<ProposalContext.Provider
			value={{
				selectedProducts,
				setSelectedProducts,
				clientData,
				setClientData,
				searchQuery,
				usuario,
				setUsuario,
				loadingUsuario,
				editingProposalId,
				setEditingProposalId,
				origemOrcamentoId,
				setOrigemOrcamentoId,
				addProduct,
				removeProduct,
				updateProduct,
				updateClientData,
				setSearchQuery,
				resetProposal,
				loadProposal,
				logout,
			}}
		>
			{children}
		</ProposalContext.Provider>
	);
};

/* =====================
   Hook
===================== */

export const useProposal = () => {
	const context = useContext(ProposalContext);

	if (!context) {
		throw new Error("useProposal must be used within a ProposalProvider");
	}

	return context;
};