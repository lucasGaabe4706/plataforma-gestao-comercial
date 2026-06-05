import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Briefcase, FileText, ShoppingCart, TrendingUp } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import DashboardPropostas from "@/components/DashboardPropostas";
import MeusOrcamentosTab from "@/components/MeusOrcamentosTab";
import MeusPVsTab from "@/components/MeusPVsTab";
import PainelMeta from "@/components/PainelMeta";

export default function AreaVendedorPage() {
	const navigate = useNavigate();

	const idVendedor = useMemo(() => {
		try {
			const u = localStorage.getItem("usuario");
			return u ? (JSON.parse(u) as { id_user?: number }).id_user ?? 0 : 0;
		} catch { return 0; }
	}, []);

	const handleEditarProposta = (propostaId: string) => {
		navigate(`/produtos?editar=${propostaId}`);
	};

	return (
		<div className="min-h-screen bg-background flex flex-col">
			<main className="flex-1 container mx-auto px-4 py-6">
				<div className="mb-6">
					<h1 className="text-2xl font-bold flex items-center gap-2">
						<Briefcase className="h-6 w-6 text-primary" />
						Área do Vendedor
					</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						Gerencie suas propostas e orçamentos em um só lugar.
					</p>
				</div>

				{idVendedor > 0 && (
					<div className="mb-6">
						<PainelMeta idVendedor={idVendedor} />
					</div>
				)}

				<Tabs defaultValue="propostas" className="w-full">
					<TabsList className="mb-6">
						<TabsTrigger value="propostas" className="gap-1.5">
							<TrendingUp className="h-4 w-4" />
							Minhas Propostas
						</TabsTrigger>
						<TabsTrigger value="orcamentos" className="gap-1.5">
							<FileText className="h-4 w-4" />
							Meus Orçamentos
						</TabsTrigger>
						<TabsTrigger value="pedidos-venda" className="gap-1.5">
							<ShoppingCart className="h-4 w-4" />
							Pedidos de Venda
						</TabsTrigger>
					</TabsList>

					<TabsContent value="propostas">
						<DashboardPropostas
							embedded
							onEditarProposta={handleEditarProposta}
						/>
					</TabsContent>

					<TabsContent value="orcamentos">
						<MeusOrcamentosTab />
					</TabsContent>

					<TabsContent value="pedidos-venda">
						<MeusPVsTab />
					</TabsContent>
				</Tabs>
			</main>

		</div>
	);
}
