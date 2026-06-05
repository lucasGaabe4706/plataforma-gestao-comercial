import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ProposalProvider } from "@/context/ProposalContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ChatProvider } from "@/contexts/ChatContext";
import { ChatPanel } from "@/components/chat/ChatPanel";

// 🧩 Páginas existentes (vendedores)
import Home from "./pages/Home";
import ProdutosVendas from "./pages/Produtos";
import Dados from "./pages/Dados";
import Revisao from "./pages/Revisao";
import AreaVendedorPage from "./pages/AreaVendedorPage";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import PropostaComercial from "@/pages/PropostaComercial";

// 🆕 Páginas e layout administrativos
import AdminLayout from "@/layouts/AdminLayout";
import ComercialLayout from "@/layouts/ComercialLayout";
// import DashboardAdmin from "@/pages/Admin/Dashboard"; // ⚠️ mantido para uso futuro
import ProdutosAdmin from "@/pages/Admin/Produtos";
import ColaboradoresAdmin from "@/pages/Admin/Colaboradores";
import AprovacoesAdmin from "@/pages/Admin/Aprovacoes";
import AprovacaoDetalhe from "@/pages/Admin/AprovacaoDetalhe";
import FidelidadeAdmin from "@/pages/Admin/Fidelidade";
import PricingEngineAdmin from "@/pages/Admin/PricingEngine";
import DashboardGerencial from "./pages/Admin/DashboardGerencial";
import RankingVendedores from "./pages/Ranking/RankingVendedores";
import GestaoEmpreendimentos from "./pages/Empreendimentos/GestaoEmpreendimentos";
import PrintPontosDisponiveis from "./pages/Empreendimentos/PrintPontosDisponiveis";
import ReservasEmpreendimentos from "./pages/Empreendimentos/ReservasEmpreendimentos";
import PrintContrato from "./pages/Empreendimentos/PrintContrato";
import MetasVendedores from "./pages/Admin/MetasVendedores";
import LixeiraComercial from "./pages/Admin/Lixeira";
// Sucesso do Cliente
import LayoutSucesso    from "./pages/Sucesso/LayoutSucesso";
import SucessoClientes  from "./pages/Sucesso/Clientes";
import SucessoNPS       from "./pages/Sucesso/NPSBuilder";
import SucessoDados     from "./pages/Sucesso/Dados";
import SucessoDadosDetalhe from "./pages/Sucesso/DadosDetalhe";
import NPSPublico       from "./pages/NPSPublico";
// Suporte
import LayoutSuporte   from "./pages/Suporte/LayoutSuporte";
import SuporteDashboard from "./pages/Suporte/Dashboard";
import SuporteKanban    from "./pages/Suporte/Kanban";
import SuporteNovoTicket from "./pages/Suporte/NovoTicket";
import SuporteTicketDetalhe from "./pages/Suporte/TicketDetalhe";
import SuporteSpareParts from "./pages/Suporte/SpareParts";
import SuporteParceiros  from "./pages/Suporte/Parceiros";
import SuporteRecursos   from "./pages/Suporte/Recursos";
import SuporteRelatorios from "./pages/Suporte/Relatorios";
import SuporteGestaoAtividades from "./pages/Suporte/GestaoAtividades";
import AbrirChamado      from "./pages/Suporte/AbrirChamado";
// Páginas e layout operações
import OperacoesLayout from "./layouts/OperacoesLayout";
import Estoque from "./pages/Operacoes/Estoque";
import Importacoes from "./pages/Operacoes/Importacoes";
import PainelLogistico from "./pages/Operacoes/PainelLogistico";
import GovernancaEstoque from "./pages/Operacoes/GovernancaEstoque";

// Páginas e layout TI
import { LayoutTI } from "@/pages/TI/LayoutTI";
import CadastroUsuario from "./pages/TI/CadastroUsuario";
import Usuarios from "@/pages/TI/Usuarios";
import ProdutosTI from "@/pages/TI/Produtos";
import CadastroProduto from "@/pages/TI/CadastroProduto";

import PrintProposta from "@/components/PrintProposta";

import FaturamentoNovo from "@/pages/FaturamentoNovo";
import FaturamentoBackofficeDetalhe from "@/pages/FaturamentoBackofficeDetalhe";
import FaturamentoBackoffice from "@/pages/FaturamentoBackoffice";
import FaturamentoBackofficeCriarBP from "@/pages/FaturamentoBackofficeCriarBP";
import HubOS from "./pages/HubOS";
import Orcamentos from "./pages/Orcamentos";
import Autorizacoes from "./pages/TI/Autorizacoes";
import Organizacao from "./pages/TI/Organizacao";
import Sugestoes from "@/pages/TI/Sugestoes";
import NotificacoesBuilder from "@/pages/TI/NotificacoesBuilder";
import SyncMonitor from "@/pages/TI/SyncMonitor";
import SyncControlPanel from "@/pages/TI/SyncControlPanel";
import ExecutiveDashboardPage from "@/pages/Admin/ExecutiveDashboardPage";
import Documentacao from "@/pages/Documentacao";
import EditarProposta from "@/pages/EditarProposta";
// Supply Chain Planning
import SupplyLayout from "@/layouts/SupplyLayout";
import SupplyDashboard from "@/pages/Supply/Dashboard";
import SupplyParametros from "@/pages/Supply/Parametros";
import SupplyForecast from "@/pages/Supply/Forecast";
import SupplyProjecao from "@/pages/Supply/Projecao";
import SupplyCompras from "@/pages/Supply/Compras";
import SupplyCaixa from "@/pages/Supply/Caixa";
import SupplyVendas from "@/pages/Supply/Vendas";
import SupplyNecessidades from "@/pages/Supply/Necessidades";
import SupplyEstoque from "@/pages/Supply/Estoque";
import SupplyFinanceiro from "@/pages/Supply/Financeiro";
import SupplyComite from "@/pages/Supply/Comite";
const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <ThemeProvider>
        <ProposalProvider>
          <ChatProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Auth />} />
              <Route path="/hubos" element={<HubOS />} />
              <Route path="/abrir-chamado" element={<AbrirChamado />} />
              <Route path="/nps/:slug" element={<NPSPublico />} />
              <Route path="/home" element={<Navigate to="/comercial/propostas" replace />} />
              <Route path="/produtos" element={<Navigate to="/comercial/propostas/produtos" replace />} />
              <Route path="/dados" element={<Navigate to="/comercial/propostas/dados" replace />} />
              <Route path="/revisao" element={<Navigate to="/comercial/propostas/revisao" replace />} />
              <Route path="/propostas" element={<Navigate to="/comercial/area-vendedor" replace />} />
              <Route path="/meus-orcamentos" element={<Navigate to="/comercial/area-vendedor" replace />} />
              <Route path="/proposta" element={<PropostaComercial />} />
              <Route path="/orcamentos" element={<Navigate to="/comercial/orcamentos" replace />} />
              <Route
                path="/faturamento/novo/:idProposta"
                element={<FaturamentoNovo />}
              />
              <Route
                path="/backoffice/faturamento"
                element={<FaturamentoBackoffice />}
              />
              <Route
                path="/backoffice/faturamento/:idPedido"
                element={<FaturamentoBackofficeDetalhe />}
              />
              <Route
                path="/backoffice/faturamento/:idPedido/bp"
                element={<FaturamentoBackofficeCriarBP />}
              />

              {/* ================= ADMIN (legado → redireciona para /comercial/gestao) ================= */}
              <Route path="/admin" element={<Navigate to="/comercial/gestao" replace />} />
              <Route path="/admin/aprovacoes" element={<Navigate to="/comercial/gestao/aprovacoes" replace />} />
              <Route path="/admin/dashboard-gerencial" element={<Navigate to="/comercial/gestao/dashboard" replace />} />
              <Route path="/admin/fidelidade" element={<Navigate to="/comercial/gestao/fidelidade" replace />} />
              <Route path="/admin/pricing" element={<Navigate to="/comercial/gestao/pricing" replace />} />
              <Route path="/admin/metas" element={<Navigate to="/comercial/gestao/metas" replace />} />

              {/* ================= OPERAÇÕES ================= */}
              <Route path="/operacoes" element={<OperacoesLayout />}>
                <Route index element={<Estoque />} />
                <Route path="estoque" element={<Estoque />} />
                <Route path="importacoes" element={<Importacoes />} />
                <Route path="logistica" element={<PainelLogistico />} />
                <Route path="governanca-estoque" element={<GovernancaEstoque />} />
              </Route>

              {/* ================= TI ================= */}
              <Route path="/ti" element={<LayoutTI />}>
                <Route path="/ti/autorizacoes" element={<Autorizacoes />} />
                <Route path="organizacao" element={<Organizacao />} />
                <Route index element={<Usuarios />} />
                <Route path="usuarios" element={<Usuarios />} />
                <Route path="usuarios/cadastro" element={<CadastroUsuario />} />
                <Route path="produtos" element={<ProdutosTI />} />
                <Route path="produtos/cadastro" element={<CadastroProduto />} />
                <Route path="/ti/notificacoes" element={<NotificacoesBuilder />} />
                <Route path="/ti/sugestoes" element={<Sugestoes />} />
                <Route path="/ti/sync-monitor" element={<SyncMonitor />} />
                <Route path="/ti/sync-panel" element={<SyncControlPanel />} />
                <Route
                  path="produtos/editar/:id"
                  element={<CadastroProduto />}
                />
              </Route>

              {/* ================= RANKING (redirect) ================= */}
              <Route path="/ranking" element={<Navigate to="/comercial/ranking" replace />} />

              {/* ================= COMERCIAL ================= */}
              <Route path="/comercial" element={<ComercialLayout />}>
                <Route index element={<Navigate to="/comercial/propostas" replace />} />
                {/* Fluxo de criação de proposta */}
                <Route path="propostas" element={<Home />} />
                <Route path="propostas/produtos" element={<ProdutosVendas />} />
                <Route path="propostas/dados" element={<Dados />} />
                <Route path="propostas/revisao" element={<Revisao />} />
                <Route path="orcamentos" element={<Orcamentos />} />
                <Route path="area-vendedor" element={<AreaVendedorPage />} />
                <Route path="ranking" element={<RankingVendedores />} />
                {/* Gestão Comercial (staff only — sidebar controla visibilidade) */}
                <Route path="gestao" element={<Navigate to="/comercial/gestao/aprovacoes" replace />} />
                <Route path="gestao/dashboard" element={<DashboardGerencial />} />
                <Route path="gestao/aprovacoes" element={<AprovacoesAdmin />} />
                <Route path="gestao/aprovacoes/:id_proposta" element={<AprovacaoDetalhe />} />
                <Route path="gestao/fidelidade" element={<FidelidadeAdmin />} />
                <Route path="gestao/pricing" element={<PricingEngineAdmin />} />
                <Route path="gestao/metas" element={<MetasVendedores />} />
                <Route path="gestao/lixeira" element={<LixeiraComercial />} />
              </Route>

              {/* Edição de proposta */}
              <Route path="/propostas/editar/:id" element={<EditarProposta />} />

              {/* ================= EMPREENDIMENTOS ================= */}
              <Route path="/empreendimentos" element={<GestaoEmpreendimentos />} />
              <Route path="/empreendimentos/reservas" element={<ReservasEmpreendimentos />} />
              <Route path="/empreendimentos/print-contrato" element={<PrintContrato />} />
              <Route path="/empreendimentos/print" element={<PrintPontosDisponiveis />} />
              {/* Sucesso do Cliente */}
              <Route path="/sucesso" element={<LayoutSucesso />}>
                <Route index element={<SucessoClientes />} />
                <Route path="clientes" element={<SucessoClientes />} />
                <Route path="nps"      element={<SucessoNPS />} />
                <Route path="dados"    element={<SucessoDados />} />
                <Route path="dados/:id" element={<SucessoDadosDetalhe />} />
              </Route>

              {/* Suporte */}
              <Route path="/suporte" element={<LayoutSuporte />}>
                <Route index element={<Navigate to="/suporte/kanban" replace />} />
                <Route path="dashboard"  element={<SuporteDashboard />} />
                <Route path="kanban"     element={<SuporteKanban />} />
                <Route path="novo"       element={<SuporteNovoTicket />} />
                <Route path="tickets/:id" element={<SuporteTicketDetalhe />} />
                <Route path="pecas"      element={<SuporteSpareParts />} />
                <Route path="parceiros"  element={<SuporteParceiros />} />
                <Route path="recursos"   element={<SuporteRecursos />} />
                <Route path="relatorios" element={<SuporteRelatorios />} />
                <Route path="gestao-atividades" element={<SuporteGestaoAtividades />} />
              </Route>

              {/* ================= SUPPLY CHAIN ================= */}
              <Route path="/supply" element={<SupplyLayout />}>
                <Route index element={<Navigate to="/supply/dashboard" replace />} />
                <Route path="dashboard"  element={<SupplyDashboard />} />
                <Route path="parametros" element={<SupplyParametros />} />
                <Route path="forecast"   element={<SupplyForecast />} />
                <Route path="projecao"   element={<SupplyProjecao />} />
                <Route path="vendas"       element={<SupplyVendas />} />
                <Route path="estoque"      element={<SupplyEstoque />} />
                <Route path="necessidades" element={<SupplyNecessidades />} />
                <Route path="compras"      element={<SupplyCompras />} />
                <Route path="caixa"        element={<SupplyCaixa />} />
                <Route path="financeiro"   element={<SupplyFinanceiro />} />
                <Route path="comite"       element={<SupplyComite />} />
              </Route>

              {/* ================= EXECUTIVO ================= */}
              <Route path="/executivo" element={<ExecutiveDashboardPage />} />

              {/* ================= DOCUMENTAÇÃO ================= */}
              <Route path="/documentacao" element={<Documentacao />} />

              <Route path="/print-proposta" element={<PrintProposta />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            <ChatPanel />
          </BrowserRouter>
          </ChatProvider>
        </ProposalProvider>
      </ThemeProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
