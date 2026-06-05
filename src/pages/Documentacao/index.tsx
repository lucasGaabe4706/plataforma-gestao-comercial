import { useState } from "react";
import {
  BookOpen, Server, Settings, Code2, Layout, Database,
  Rocket, ChevronRight, Menu, X, Circle, ExternalLink,
  ShieldCheck, Zap, Package, Users, BarChart3, Truck,
  FileText, RefreshCw, ArrowRight,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

// ─── tipos ───────────────────────────────────────────────────────────────────
type SectionId =
  | "visao-geral" | "arquitetura" | "configuracao"
  | "api-auth" | "api-propostas" | "api-produtos" | "api-faturamento"
  | "api-sap" | "api-executivo" | "api-logistica" | "api-ocpp" | "api-outros"
  | "modulos" | "banco" | "deploy";

interface NavItem {
  id: SectionId;
  label: string;
  icon: React.ElementType;
  parent?: string;
}

// ─── navegação ───────────────────────────────────────────────────────────────
const NAV: NavItem[] = [
  { id: "visao-geral",    label: "Visão Geral",     icon: BookOpen },
  { id: "arquitetura",    label: "Arquitetura",      icon: Server },
  { id: "configuracao",   label: "Configuração",     icon: Settings },
  { id: "api-auth",       label: "Auth",             icon: ShieldCheck, parent: "API Reference" },
  { id: "api-propostas",  label: "Propostas",        icon: FileText,    parent: "API Reference" },
  { id: "api-produtos",   label: "Produtos",         icon: Package,     parent: "API Reference" },
  { id: "api-faturamento",label: "Faturamento",      icon: Code2,       parent: "API Reference" },
  { id: "api-sap",        label: "SAP Integration",  icon: RefreshCw,   parent: "API Reference" },
  { id: "api-executivo",  label: "Executivo",        icon: BarChart3,   parent: "API Reference" },
  { id: "api-logistica",  label: "Logística",        icon: Truck,       parent: "API Reference" },
  { id: "api-ocpp",       label: "Monitoramento OCPP",icon: Zap,        parent: "API Reference" },
  { id: "api-outros",     label: "Outros",           icon: Code2,       parent: "API Reference" },
  { id: "modulos",        label: "Módulos",          icon: Layout },
  { id: "banco",          label: "Banco de Dados",   icon: Database },
  { id: "deploy",         label: "Deploy",           icon: Rocket },
];

// ─── componentes utilitários ─────────────────────────────────────────────────
const METHOD_COLORS: Record<string, string> = {
  GET:    "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  POST:   "bg-blue-500/15 text-blue-500 border-blue-500/30",
  PUT:    "bg-amber-500/15 text-amber-600 border-amber-500/30",
  PATCH:  "bg-purple-500/15 text-purple-500 border-purple-500/30",
  DELETE: "bg-red-500/15 text-red-500 border-red-500/30",
};

function MethodBadge({ method }: { method: string }) {
  return (
    <Badge variant="outline" className={`font-mono text-xs font-bold ${METHOD_COLORS[method] ?? ""}`}>
      {method}
    </Badge>
  );
}

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="rounded-lg bg-muted/60 border border-border/50 p-4 text-sm font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed text-foreground/85">
      {children}
    </pre>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-2xl font-semibold mb-1">{children}</h1>;
}

function SubTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-base font-semibold mt-8 mb-3 text-foreground">{children}</h2>;
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground leading-relaxed mb-3">{children}</p>;
}

function Divider() {
  return <hr className="border-border/50 my-6" />;
}

interface RouteRowProps { method: string; path: string; description: string; auth?: boolean; module?: string }
function RouteRow({ method, path, description, auth = true, module }: RouteRowProps) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-border/40 last:border-0">
      <MethodBadge method={method} />
      <code className="text-xs font-mono text-foreground/90 min-w-[240px] mt-0.5">{path}</code>
      <span className="text-xs text-muted-foreground flex-1">{description}</span>
      <div className="flex gap-1.5 shrink-0">
        {auth && <Badge variant="outline" className="text-[10px] bg-orange-500/10 text-orange-500 border-orange-500/30">JWT</Badge>}
        {module && <Badge variant="outline" className="text-[10px] bg-violet-500/10 text-violet-500 border-violet-500/30">{module}</Badge>}
      </div>
    </div>
  );
}

// ─── seções ──────────────────────────────────────────────────────────────────
function VisaoGeral() {
  return (
    <div>
      <SectionTitle>Visão Geral</SectionTitle>
      <p className="text-sm text-muted-foreground mb-6">Hub de Vendas — plataforma interna da HubOS para gestão comercial, operacional e executiva.</p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-8">
        {[
          { icon: FileText,  title: "Vendas",         desc: "Propostas, orçamentos, faturamento e aprovações" },
          { icon: BarChart3, title: "Executivo",       desc: "Dashboard financeiro integrado ao SAP B1" },
          { icon: Layout,    title: "Admin",           desc: "Colaboradores, produtos, pricing engine e fidelidade" },
          { icon: Truck,     title: "Operações",       desc: "Estoque, importações e painel logístico" },
          { icon: Users,     title: "TI",              desc: "Usuários, autorizações, sync SAP e sugestões" },
          { icon: Zap,       title: "Monitoramento",   desc: "OCPP 1.6 — monitoramento de carregadores EV" },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="rounded-lg border border-border/60 p-4 bg-card">
            <div className="flex items-center gap-2 mb-1.5">
              <Icon className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">{title}</span>
            </div>
            <p className="text-xs text-muted-foreground">{desc}</p>
          </div>
        ))}
      </div>

      <SubTitle>Stack</SubTitle>
      <div className="space-y-1.5 text-sm">
        {[
          ["Frontend",   "React 18 + TypeScript + Vite + TailwindCSS + shadcn/ui"],
          ["Backend",    "Node.js + Express (ESModules) — porta 3001"],
          ["Banco",      "MySQL 8 (InnoDB) — migrations em backend/migrations/"],
          ["SAP",        "SAP B1 Service Layer REST — LATAM (HML/PRD) + APAC (PRD)"],
          ["Auth",       "JWT — 8h access token + 7d refresh"],
          ["PDF",        "Puppeteer (headless Chrome)"],
          ["Upload",     "Multer — disco em backend/uploads/"],
          ["Cron",       "node-cron — sync periódico com SAP"],
          ["OCPP",       "ws (WebSocket) — protocolo OCPP 1.6 JSON"],
        ].map(([label, value]) => (
          <div key={label} className="flex gap-3 py-1.5 border-b border-border/30 last:border-0">
            <span className="text-xs font-medium text-muted-foreground w-24 shrink-0">{label}</span>
            <span className="text-xs text-foreground/90">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Arquitetura() {
  return (
    <div>
      <SectionTitle>Arquitetura</SectionTitle>
      <P>Monorepo com frontend e backend na mesma raiz. O frontend é buildado para <code className="text-xs bg-muted px-1 rounded">dist/</code> e servido via Nginx em produção. O backend roda como processo Node.js separado.</P>

      <SubTitle>Estrutura de pastas</SubTitle>
      <CodeBlock>{`hub-de-vendas/
├── src/                    # Frontend React
│   ├── pages/              # Páginas por módulo
│   │   ├── Admin/
│   │   ├── Operacoes/
│   │   ├── TI/
│   │   ├── Monitoramento/
│   │   └── Documentacao/
│   ├── components/         # Componentes compartilhados
│   │   ├── ui/             # shadcn/ui primitives
│   │   └── dashboard/
│   ├── layouts/            # Layouts por módulo (AdminLayout, OperacoesLayout…)
│   ├── services/           # Funções de chamada à API (apiFetch)
│   ├── context/            # React Context (Proposal, Theme)
│   └── lib/                # Utilitários (format, apiFetch)
│
├── backend/
│   ├── server.js           # Entry point — Express app, porta 3001
│   ├── routes/             # Rotas REST por domínio
│   ├── services/           # Lógica de negócio (SAP clients, cron jobs)
│   ├── middleware/         # authenticate.js, checkModulePermission.js
│   ├── migrations/         # SQL migrations numeradas por data
│   ├── uploads/            # Arquivos enviados (fotos, PDFs)
│   └── db.js               # Pool MySQL + dbPromise helper
│
├── package.json            # Dependências frontend + backend juntas
└── vite.config.ts`}
      </CodeBlock>

      <SubTitle>Fluxo de autenticação</SubTitle>
      <CodeBlock>{`Browser → POST /api/auth/login
  → JWT access_token (8h) + refresh_token (7d)
  → localStorage.setItem("token", access_token)

Requisições protegidas:
  Authorization: Bearer <access_token>
  → verifyToken middleware → req.user = { id, role, ... }
  → checkModulePermission("modulo") → 403 se não autorizado`}
      </CodeBlock>

      <SubTitle>Permissões por módulo</SubTitle>
      <P>Cada usuário tem permissões granulares por módulo, armazenadas na tabela <code className="text-xs bg-muted px-1 rounded">user_module_permissions</code>. O middleware <code className="text-xs bg-muted px-1 rounded">checkModulePermission(key)</code> bloqueia a rota com 403 se o usuário não tiver acesso.</P>

      <SubTitle>Integração SAP</SubTitle>
      <CodeBlock>{`sapExecutiveClient.js
  sapLogin(empresaId, ambiente)    → POST /Login → B1SESSION cookie
  sapFetchAllPages({ path })       → paginação automática com $skip

Empresas disponíveis:
  LATAM / HML  → SBO_COMPANY_HML
  LATAM / PRD  → SBO_COMPANY_PRD
  APAC  / PRD  → SBO_COMPANY_APAC_PRD`}
      </CodeBlock>

      <SubTitle>OCPP WebSocket</SubTitle>
      <CodeBlock>{`ws://<host>:3001/ocpp/<chargePointId>
  Subprotocol: ocpp1.6

Mensagens suportadas:
  BootNotification, Heartbeat, StatusNotification,
  Authorize, StartTransaction, StopTransaction, MeterValues

Faults: detectados via StatusNotification com errorCode != "NoError"
  → gravados em ocpp_faults (resolved=0)
  → auto-resolvidos quando status volta a "Available"`}
      </CodeBlock>
    </div>
  );
}

function Configuracao() {
  return (
    <div>
      <SectionTitle>Configuração</SectionTitle>
      <P>Crie o arquivo <code className="text-xs bg-muted px-1 rounded">backend/.env</code> com as variáveis abaixo. Nunca commite valores reais de produção.</P>

      <SubTitle>Banco de dados</SubTitle>
      <CodeBlock>{`DB_HOST=localhost
DB_USER=root
DB_PASSWORD=sua_senha
DB_NAME=hub_vendas
DB_PORT=3306`}</CodeBlock>

      <SubTitle>JWT</SubTitle>
      <CodeBlock>{`JWT_SECRET=chave_secreta_longa_e_aleatoria`}</CodeBlock>

      <SubTitle>SAP B1 — LATAM HML (homologação)</SubTitle>
      <CodeBlock>{`SAP_SL_BASE_URL=https://your-sap-server:50000/b1s/v1
SAP_COMPANY_DB=SBO_COMPANY_HML
SAP_USERNAME=usuario
SAP_PASSWORD=senha`}</CodeBlock>

      <SubTitle>SAP B1 — LATAM PRD (produção)</SubTitle>
      <CodeBlock>{`SAP_LATAM_PRD_SL_BASE_URL=https://your-sap-server:50000/b1s/v1
SAP_LATAM_PRD_COMPANY_DB=SBO_COMPANY_PRD
SAP_LATAM_PRD_USERNAME=usuario
SAP_LATAM_PRD_PASSWORD=senha`}</CodeBlock>

      <SubTitle>SAP B1 — APAC PRD</SubTitle>
      <CodeBlock>{`SAP_APAC_PRD_SL_BASE_URL=https://your-sap-server:50000/b1s/v1
SAP_APAC_PRD_COMPANY_DB=SBO_COMPANY_APAC_PRD
SAP_APAC_PRD_USERNAME=usuario
SAP_APAC_PRD_PASSWORD=senha`}</CodeBlock>

      <SubTitle>HANA</SubTitle>
      <CodeBlock>{`HANA_HOST=host:porta
HANA_USER=usuario
HANA_PASSWORD=senha`}</CodeBlock>

      <SubTitle>SAP — Warehouses e Faturamento</SubTitle>
      <CodeBlock>{`SAP_WAREHOUSE_STOCK=04_TERCE,02_TERCE
SAP_WAREHOUSE_RESERVED=04_VENDA
SAP_WAREHOUSE_TRANSIT=02
SAP_FATURAMENTO_MAIN_USAGES=10,14,23`}</CodeBlock>

      <SubTitle>Cron & Cache</SubTitle>
      <CodeBlock>{`SAP_CACHE_TTL_STOCK_SEC=60
SAP_CACHE_TTL_ITEMS_SEC=900
SAP_INCLUDE_ZERO_DEFAULT=true
CRON_FAST_MODE=false`}</CodeBlock>

      <SubTitle>Rodar localmente</SubTitle>
      <CodeBlock>{`# Instalar dependências (frontend + backend juntos)
npm install

# Frontend (Vite dev server — porta 5173)
npm run dev

# Backend (porta 3001)
node backend/server.js
# ou com nodemon:
npx nodemon backend/server.js`}</CodeBlock>
    </div>
  );
}

function ApiAuth() {
  return (
    <div>
      <SectionTitle>API — Autenticação</SectionTitle>
      <P>Base path: <code className="text-xs bg-muted px-1 rounded">/api/auth</code> · Gerencia login, tokens e dados do usuário logado.</P>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="POST" path="/api/auth/login"   description="Login com email e senha. Retorna access_token e refresh_token." auth={false} />
        <RouteRow method="GET"  path="/api/auth/me"      description="Retorna dados do usuário autenticado (id, nome, role, foto)." />
        <RouteRow method="POST" path="/api/auth/refresh" description="Renova o access_token usando o refresh_token." auth={false} />
      </div>
      <SubTitle>Exemplo de login</SubTitle>
      <CodeBlock>{`POST /api/auth/login
Content-Type: application/json

{ "email": "usuario@empresa.com", "senha": "senha123" }

// Resposta
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJ...",
  "user": { "id": 5, "nome": "Lucas Santos", "role": "admin" }
}`}</CodeBlock>
      <SubTitle>Cabeçalho de autenticação</SubTitle>
      <CodeBlock>{`Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`}</CodeBlock>
    </div>
  );
}

function ApiPropostas() {
  return (
    <div>
      <SectionTitle>API — Propostas</SectionTitle>
      <P>Base path: <code className="text-xs bg-muted px-1 rounded">/api/propostas</code> · CRUD de propostas comerciais com fluxo de aprovação.</P>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="GET"   path="/api/propostas"                        description="Lista todas as propostas." />
        <RouteRow method="GET"   path="/api/propostas/aguardando-aprovacao"   description="Propostas pendentes de aprovação (gerentes)." />
        <RouteRow method="GET"   path="/api/propostas/minhas/:id_vendedor/status/:status" description="Propostas do vendedor por status." />
        <RouteRow method="GET"   path="/api/propostas/gerar-numero/:id_user"  description="Gera próximo número de proposta para o usuário." />
        <RouteRow method="GET"   path="/api/propostas/:id"                    description="Detalhe de uma proposta." />
        <RouteRow method="POST"  path="/api/propostas"                        description="Cria nova proposta com itens." />
        <RouteRow method="PUT"   path="/api/propostas/status/:id"             description="Atualiza status (rascunho → enviado → aprovado…)." />
        <RouteRow method="PUT"   path="/api/propostas/aprovar/:id"            description="Aprova ou reprova proposta." />
        <RouteRow method="POST"  path="/api/propostas/pdf"                    description="Gera PDF da proposta via Puppeteer." />
        <RouteRow method="PUT"   path="/api/propostas/:id/reenviar-aprovacao" description="Reenvio para aprovação após ajuste." />
      </div>
      <SubTitle>Status do fluxo</SubTitle>
      <CodeBlock>{`rascunho → enviado → aguardando_aprovacao → aprovado → faturado
                                              ↘ reprovado`}</CodeBlock>
    </div>
  );
}

function ApiProdutos() {
  return (
    <div>
      <SectionTitle>API — Produtos</SectionTitle>
      <P>Base path: <code className="text-xs bg-muted px-1 rounded">/api/produtos</code> · Catálogo de produtos com preços, promoções e imagens.</P>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="GET"   path="/api/produtos"                     description="Lista produtos (com estoque e preço calculado)." />
        <RouteRow method="GET"   path="/api/produtos/:id"                 description="Detalhe de um produto." />
        <RouteRow method="POST"  path="/api/produtos"                     description="Cria produto com imagem (multipart/form-data)." />
        <RouteRow method="PUT"   path="/api/produtos/:id"                 description="Atualiza produto." />
        <RouteRow method="PUT"   path="/api/produtos/status/:id"          description="Ativa / desativa produto." />
        <RouteRow method="PUT"   path="/api/produtos/:id/precos"          description="Atualiza tabela de preços." />
        <RouteRow method="POST"  path="/api/produtos/importar-precos"     description="Importação em massa via planilha." />
        <RouteRow method="POST"  path="/api/produtos/:id/promocao"        description="Cria promoção temporária." />
        <RouteRow method="GET"   path="/api/produtos/:id/promocoes"       description="Lista promoções ativas do produto." />
        <RouteRow method="DELETE" path="/api/produtos/promocao/:id"       description="Remove promoção." />
      </div>
    </div>
  );
}

function ApiFaturamento() {
  return (
    <div>
      <SectionTitle>API — Faturamento</SectionTitle>
      <P>Base path: <code className="text-xs bg-muted px-1 rounded">/api/faturamento</code> · Pedidos de faturamento gerados a partir de propostas aprovadas.</P>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="POST" path="/api/faturamento/from-proposta/:id"   description="Cria pedido de faturamento a partir de proposta aprovada." />
        <RouteRow method="GET"  path="/api/faturamento/pedidos"             description="Lista pedidos (backoffice)." module="backoffice" />
        <RouteRow method="GET"  path="/api/faturamento/pedidos/:id"         description="Detalhe do pedido." module="backoffice" />
        <RouteRow method="POST" path="/api/faturamento/pedidos/:id/reprovar" description="Reprova pedido." module="backoffice" />
        <RouteRow method="POST" path="/api/faturamento/pedidos/:id/enviar-sap" description="Envia pedido para SAP B1." module="backoffice" />
      </div>
    </div>
  );
}

function ApiSap() {
  return (
    <div>
      <SectionTitle>API — SAP Integration</SectionTitle>
      <P>Rotas de sync bidirecional com SAP B1 — estoque, clientes e importações.</P>
      <SubTitle>/api/sap — Estoque</SubTitle>
      <div className="rounded-lg border border-border/60 overflow-hidden mb-6">
        <RouteRow method="GET"  path="/api/sap/health"                  description="Status da conexão SAP." />
        <RouteRow method="GET"  path="/api/sap/items"                   description="Itens do catálogo SAP." />
        <RouteRow method="GET"  path="/api/sap/stock"                   description="Posição de estoque atual (SAP)." />
        <RouteRow method="GET"  path="/api/sap/stock-from-hub"          description="Estoque conforme base local." />
        <RouteRow method="POST" path="/api/sap/sync/instock-from-hub"   description="Sincroniza estoque disponível do Hub para o SAP." />
        <RouteRow method="POST" path="/api/sap/sync/instock-to-hub"     description="Importa estoque do SAP para o Hub." />
        <RouteRow method="POST" path="/api/sap/sync/committed-to-hub"   description="Importa comprometido do SAP." />
      </div>
      <SubTitle>/api/sap — Clientes</SubTitle>
      <div className="rounded-lg border border-border/60 overflow-hidden mb-6">
        <RouteRow method="GET"  path="/api/sap/clientes"                description="Lista BPs (Business Partners) do SAP." />
        <RouteRow method="POST" path="/api/sap/sync/clientes"           description="Sincroniza clientes SAP → Hub." />
        <RouteRow method="GET"  path="/api/sap/clientes/:cardCode/payment-methods" description="Formas de pagamento disponíveis para o BP." />
      </div>
      <SubTitle>/api/sap-importacoes — Ordens de Compra</SubTitle>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="GET"  path="/api/sap-importacoes/purchase-orders" description="OCs de importação no SAP." />
        <RouteRow method="POST" path="/api/sap-importacoes/sync/purchase-orders" description="Sincroniza OCs SAP → Hub." />
      </div>
    </div>
  );
}

function ApiExecutivo() {
  return (
    <div>
      <SectionTitle>API — Executivo</SectionTitle>
      <P>Base path: <code className="text-xs bg-muted px-1 rounded">/api/executivo</code> · Dados financeiros do dashboard executivo — sincronizados do SAP B1 e HANA.</P>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="GET" path="/api/executivo/cotacao-usd"    description="Cotação atual do USD/BRL (cache 24h)." />
        <RouteRow method="GET" path="/api/executivo/conciliacao"    description="Conciliação consolidada SAP + Hub." />
        <RouteRow method="GET" path="/api/executivo/resumo-empresas" description="Receita por empresa (LATAM + APAC)." />
        <RouteRow method="GET" path="/api/executivo/faturamento"    description="Linhas de faturamento do período." />
        <RouteRow method="GET" path="/api/executivo/contas-pagar"   description="Contas a pagar." />
        <RouteRow method="GET" path="/api/executivo/contas-receber" description="Contas a receber." />
        <RouteRow method="GET" path="/api/executivo/estoque"        description="Snapshot de estoque para o dashboard." />
        <RouteRow method="GET" path="/api/executivo/saldo-bancario" description="Saldos bancários por conta." />
      </div>
      <SubTitle>Notas</SubTitle>
      <P>Os dados são sincronizados por jobs cron (node-cron) e armazenados localmente nas tabelas <code className="text-xs bg-muted px-1 rounded">executive_*</code>. A cotação USD usa API externa com fallback para o último valor em cache.</P>
    </div>
  );
}

function ApiLogistica() {
  return (
    <div>
      <SectionTitle>API — Logística</SectionTitle>
      <P>Base path: <code className="text-xs bg-muted px-1 rounded">/api/logistica</code> · Painel de follow-up logístico consultando <code className="text-xs bg-muted px-1 rounded">Invoices</code> no SAP B1.</P>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="GET" path="/api/logistica/painel" description="Retorna KPIs, gráficos e tabela de entregas do período." module="operacoes" />
      </div>
      <SubTitle>Query params</SubTitle>
      <CodeBlock>{`GET /api/logistica/painel?dataInicio=2026-01-01&dataFim=2026-05-31&empresaId=LATAM&ambiente=PRD

Parâmetros:
  dataInicio   string  YYYY-MM-DD  (default: 1º dia do mês atual)
  dataFim      string  YYYY-MM-DD  (default: hoje)
  empresaId    string  LATAM | APAC  (default: LATAM)
  ambiente     string  PRD | HML    (default: PRD)`}</CodeBlock>
      <SubTitle>Resposta</SubTitle>
      <CodeBlock>{`{
  "success": true,
  "data": {
    "kpis": {
      "totalPedidos": 42,
      "totalTransportadoras": 5,
      "pendentes": 8,
      "emTransito": 30,
      "entregues": 4
    },
    "porStatus": [{ "status": "Pendente", "valor": 8, "key": "pendente" }, ...],
    "porUF": [{ "uf": "SP", "qtd": 18 }, ...],
    "porTransportadora": [{ "nome": "Correios", "qtd": 12 }, ...],
    "entregas": [{
      "docEntry": 1072,
      "docNum": 372,
      "docDate": "2026-05-13",
      "cardName": "CLIENTE LTDA",
      "transportadora": "Correios",
      "uf": "SP",
      "status": "em_transito"
    }, ...]
  }
}`}</CodeBlock>
      <SubTitle>Lógica de status</SubTitle>
      <CodeBlock>{`DocumentStatus == "bost_Close"  → "entregue"
DocDueDate >= hoje              → "pendente"
DocDueDate < hoje               → "em_transito"`}</CodeBlock>
    </div>
  );
}

function ApiOcpp() {
  return (
    <div>
      <SectionTitle>API — Monitoramento OCPP</SectionTitle>
      <P>Base path: <code className="text-xs bg-muted px-1 rounded">/api/ocpp</code> · REST para consulta de dados dos carregadores. WebSocket OCPP 1.6 em <code className="text-xs bg-muted px-1 rounded">ws://host:3001/ocpp/&lt;chargePointId&gt;</code>.</P>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="GET" path="/api/ocpp/stats"       description="KPIs: total carregadores, sessões ativas, falhas abertas." module="monitoramento" />
        <RouteRow method="GET" path="/api/ocpp/carregadores" description="Lista carregadores com último status por conector." module="monitoramento" />
        <RouteRow method="GET" path="/api/ocpp/sessoes"     description="Sessões de carregamento (abertas e encerradas)." module="monitoramento" />
        <RouteRow method="GET" path="/api/ocpp/falhas"      description="Falhas registradas. ?resolved=false para apenas abertas." module="monitoramento" />
      </div>
      <SubTitle>Conexão WebSocket</SubTitle>
      <CodeBlock>{`// Configurar no carregador:
WebSocket URL: ws://<servidor>:3001/ocpp
// O carregador adiciona o ID automaticamente:
// → ws://<servidor>:3001/ocpp/CHARGER-01

Subprotocol: ocpp1.6`}</CodeBlock>
      <SubTitle>Tabelas</SubTitle>
      <CodeBlock>{`ocpp_chargers      — cadastro de carregadores (last_heartbeat, status)
ocpp_sessions      — sessões: start_kwh, stop_kwh, energia consumida
ocpp_meter_values  — leituras periódicas de medição
ocpp_events        — log de todos os eventos recebidos
ocpp_faults        — falhas detectadas (resolved, resolved_at)`}</CodeBlock>
    </div>
  );
}

function ApiOutros() {
  return (
    <div>
      <SectionTitle>API — Outros endpoints</SectionTitle>
      <SubTitle>Notificações</SubTitle>
      <div className="rounded-lg border border-border/60 overflow-hidden mb-6">
        <RouteRow method="GET"   path="/api/notificacoes"              description="Lista notificações do usuário." />
        <RouteRow method="PUT"   path="/api/notificacoes/marcar-todas" description="Marca todas como lidas." />
        <RouteRow method="PUT"   path="/api/notificacoes/:id/lida"     description="Marca uma notificação como lida." />
      </div>
      <SubTitle>Orçamentos (cotações frias)</SubTitle>
      <div className="rounded-lg border border-border/60 overflow-hidden mb-6">
        <RouteRow method="GET"  path="/api/orcamentos/produtos" description="Produtos disponíveis para orçamento." />
        <RouteRow method="GET"  path="/api/orcamentos/meus"     description="Orçamentos do usuário logado." />
        <RouteRow method="POST" path="/api/orcamentos"          description="Cria novo orçamento." />
        <RouteRow method="POST" path="/api/orcamentos/:id/pdf"  description="Gera PDF do orçamento." />
        <RouteRow method="PATCH" path="/api/orcamentos/:id/rejeitar" description="Rejeita orçamento." />
      </div>
      <SubTitle>Autorizações (TI)</SubTitle>
      <div className="rounded-lg border border-border/60 overflow-hidden mb-6">
        <RouteRow method="GET" path="/api/autorizacoes/usuarios"              description="Lista usuários com suas permissões." module="ti" />
        <RouteRow method="GET" path="/api/autorizacoes/usuarios/:id/modulos"  description="Módulos do usuário." module="ti" />
        <RouteRow method="PUT" path="/api/autorizacoes/usuarios/:id/modulos"  description="Atualiza permissões do usuário." module="ti" />
      </div>
      <SubTitle>Sugestões</SubTitle>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        <RouteRow method="POST"  path="/api/sugestoes"          description="Envia sugestão (com anexos)." />
        <RouteRow method="GET"   path="/api/sugestoes"          description="Lista sugestões." />
        <RouteRow method="PATCH" path="/api/sugestoes/:id/status" description="Atualiza status da sugestão." module="ti" />
      </div>
    </div>
  );
}

function Modulos() {
  const modulos = [
    {
      key: "vendas / propostas",
      icon: FileText,
      title: "Vendas",
      rota: "/home, /propostas, /produtos, /dados, /revisao",
      desc: "Fluxo completo de venda: montagem de proposta, cálculo de preço com pricing engine, envio para aprovação e geração de PDF.",
      permissao: "Qualquer usuário autenticado",
    },
    {
      key: "admin",
      icon: Users,
      title: "Admin",
      rota: "/admin/*",
      desc: "Gestão de colaboradores, catálogo de produtos, aprovações de propostas, regras de fidelidade e configuração do pricing engine.",
      permissao: "role: admin ou gerente",
    },
    {
      key: "operacoes",
      icon: Truck,
      title: "Operações",
      rota: "/operacoes/*",
      desc: "Estoque sincronizado com SAP, controle de importações (OCs) e painel logístico de follow-up de entregas.",
      permissao: 'checkModulePermission("operacoes")',
    },
    {
      key: "ti",
      icon: Settings,
      title: "TI",
      rota: "/ti/*",
      desc: "Cadastro de usuários, permissões por módulo, produtos do catálogo, monitor de sync SAP e canal de sugestões.",
      permissao: 'checkModulePermission("ti")',
    },
    {
      key: "executivo",
      icon: BarChart3,
      title: "Executivo",
      rota: "/executivo",
      desc: "Dashboard financeiro: receita LATAM/APAC, DRE resumido, contas a pagar/receber, saldo bancário e estoque — todos via SAP.",
      permissao: 'checkModulePermission("executivo")',
    },
    {
      key: "monitoramento",
      icon: Zap,
      title: "Monitoramento",
      rota: "/monitoramento/*",
      desc: "Monitoramento de carregadores EV via OCPP 1.6. Foco em falhas ativas — detectadas automaticamente via StatusNotification.",
      permissao: 'checkModulePermission("monitoramento")',
    },
    {
      key: "backoffice",
      icon: Code2,
      title: "Backoffice",
      rota: "/backoffice/faturamento",
      desc: "Revisão e envio de pedidos de faturamento para o SAP B1, criação de Business Partners.",
      permissao: 'checkModulePermission("backoffice")',
    },
  ];

  return (
    <div>
      <SectionTitle>Módulos do Sistema</SectionTitle>
      <P>Cada módulo tem sua própria rota, layout e chave de permissão. As permissões são configuradas em <strong>/ti/autorizacoes</strong>.</P>
      <div className="space-y-4 mt-6">
        {modulos.map(({ key, icon: Icon, title, rota, desc, permissao }) => (
          <div key={key} className="rounded-lg border border-border/60 p-4 bg-card">
            <div className="flex items-center gap-2 mb-2">
              <Icon className="h-4 w-4 text-primary shrink-0" />
              <span className="font-medium text-sm">{title}</span>
              <code className="text-xs bg-muted px-1.5 py-0.5 rounded text-muted-foreground ml-auto">{rota}</code>
            </div>
            <p className="text-xs text-muted-foreground mb-2">{desc}</p>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-3 w-3 text-muted-foreground" />
              <code className="text-[11px] text-muted-foreground">{permissao}</code>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Banco() {
  const tables = [
    { name: "usuarios",                    desc: "Usuários do sistema — auth, foto, role" },
    { name: "propostas / itens_proposta",  desc: "Propostas comerciais e seus itens com pricing" },
    { name: "produtos",                    desc: "Catálogo de produtos com preços e imagens" },
    { name: "orcamentos / itens_orcamento",desc: "Cotações frias (sem aprovação SAP)" },
    { name: "clientes",                    desc: "BPs sincronizados do SAP (CPF/CNPJ, endereço)" },
    { name: "importacoes",                 desc: "Ordens de compra de importação" },
    { name: "user_module_permissions",     desc: "Permissões por módulo por usuário" },
    { name: "sugestoes / sugestao_anexos", desc: "Sugestões com anexos e status de andamento" },
    { name: "executive_faturamento_linhas",desc: "Linhas de NF sincronizadas do SAP (receita/custo/margem)" },
    { name: "executive_contas_pagar",      desc: "Contas a pagar do SAP" },
    { name: "executive_contas_receber",    desc: "Contas a receber do SAP" },
    { name: "executive_estoque",           desc: "Snapshot de estoque para dashboard" },
    { name: "executive_saldo_bancario",    desc: "Saldos bancários por conta" },
    { name: "executive_geracao_caixa",     desc: "Fluxo de caixa (entradas/saídas)" },
    { name: "executive_sync_runs",         desc: "Log de execuções dos jobs de sync" },
    { name: "ocpp_chargers",               desc: "Carregadores EV cadastrados" },
    { name: "ocpp_sessions",               desc: "Sessões de carregamento" },
    { name: "ocpp_meter_values",           desc: "Leituras de medição periódicas" },
    { name: "ocpp_events",                 desc: "Log de eventos OCPP recebidos" },
    { name: "ocpp_faults",                 desc: "Falhas detectadas (resolved, resolved_at)" },
  ];

  return (
    <div>
      <SectionTitle>Banco de Dados</SectionTitle>
      <P>MySQL 8 com InnoDB. Todas as alterações de schema via migrations numeradas por data em <code className="text-xs bg-muted px-1 rounded">backend/migrations/</code>. <strong>Nunca altere o schema diretamente — crie sempre uma migration.</strong></P>

      <SubTitle>Tabelas</SubTitle>
      <div className="rounded-lg border border-border/60 overflow-hidden">
        {tables.map(({ name, desc }) => (
          <div key={name} className="flex items-start gap-3 py-2.5 px-4 border-b border-border/40 last:border-0">
            <code className="text-xs font-mono text-foreground/90 min-w-[260px] mt-0.5">{name}</code>
            <span className="text-xs text-muted-foreground">{desc}</span>
          </div>
        ))}
      </div>

      <SubTitle>Convenção de migrations</SubTitle>
      <CodeBlock>{`backend/migrations/YYYYMMDD_descricao_da_alteracao.sql

Exemplos:
  20260512_create_ocpp_tables.sql
  20260513_create_ocpp_faults.sql
  20260507_create_executive_saldo_bancario.sql`}</CodeBlock>

      <SubTitle>Conexão no backend</SubTitle>
      <CodeBlock>{`// backend/db.js
import mysql from "mysql2/promise";

const pool = mysql.createPool({ host, user, password, database, ... });
export const dbPromise = pool;  // usar em rotas async/await
export default pool;             // legacy callback`}</CodeBlock>
    </div>
  );
}

function Deploy() {
  return (
    <div>
      <SectionTitle>Guia de Deploy</SectionTitle>
      <P>Deploy em VPS Linux (Ubuntu). Frontend estático via Nginx, backend como processo PM2.</P>

      <SubTitle>1. Build do frontend</SubTitle>
      <CodeBlock>{`npm run build
# Gera dist/ com os assets compilados`}</CodeBlock>

      <SubTitle>2. Backend — PM2</SubTitle>
      <CodeBlock>{`# Instalar PM2 globalmente (uma vez)
npm install -g pm2

# Iniciar backend
pm2 start backend/server.js --name hub-backend

# Persistir entre reboots
pm2 save
pm2 startup

# Monitorar
pm2 status
pm2 logs hub-backend`}</CodeBlock>

      <SubTitle>3. Nginx — frontend + proxy reverso</SubTitle>
      <CodeBlock>{`server {
    listen 80;
    server_name hub.hubos.com;

    # Frontend estático
    root /var/www/hub-de-vendas/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy para o backend Node.js
    location /api/ {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # WebSocket OCPP
    location /ocpp/ {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
    }
}`}</CodeBlock>

      <SubTitle>4. Variáveis de ambiente em produção</SubTitle>
      <CodeBlock>{`# Copiar e preencher o .env
cp backend/.env.example backend/.env
nano backend/.env

# Nunca commitar o .env — está no .gitignore`}</CodeBlock>

      <SubTitle>5. Executar migrations</SubTitle>
      <CodeBlock>{`# Rodar todas as migrations pendentes
for f in backend/migrations/*.sql; do
  mysql -u root -p hub_vendas < "$f"
done`}</CodeBlock>

      <SubTitle>6. Atualizações (hotfix/feature)</SubTitle>
      <CodeBlock>{`git pull origin main
npm install           # se houve mudança em deps
npm run build         # rebuild frontend
pm2 restart hub-backend`}</CodeBlock>

      <SubTitle>Checklist pré-deploy</SubTitle>
      <div className="space-y-1.5 mt-2">
        {[
          ".env de produção atualizado com novas variáveis",
          "Migrations novas executadas no banco",
          "npm run build sem erros",
          "pm2 restart realizado e logs sem erros",
          "Testar login e rota principal após deploy",
        ].map((item) => (
          <div key={item} className="flex items-center gap-2 text-sm text-muted-foreground">
            <Circle className="h-3 w-3 shrink-0" />
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── mapa de seções ──────────────────────────────────────────────────────────
const SECTION_COMPONENTS: Record<SectionId, React.ElementType> = {
  "visao-geral":    VisaoGeral,
  "arquitetura":    Arquitetura,
  "configuracao":   Configuracao,
  "api-auth":       ApiAuth,
  "api-propostas":  ApiPropostas,
  "api-produtos":   ApiProdutos,
  "api-faturamento":ApiFaturamento,
  "api-sap":        ApiSap,
  "api-executivo":  ApiExecutivo,
  "api-logistica":  ApiLogistica,
  "api-ocpp":       ApiOcpp,
  "api-outros":     ApiOutros,
  "modulos":        Modulos,
  "banco":          Banco,
  "deploy":         Deploy,
};

// ─── layout principal ─────────────────────────────────────────────────────────
export default function Documentacao() {
  const [active, setActive] = useState<SectionId>("visao-geral");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const ActiveSection = SECTION_COMPONENTS[active];

  // Agrupa itens por parent
  const groups: { label?: string; items: NavItem[] }[] = [];
  let apiGroup: NavItem[] = [];
  let topItems: NavItem[] = [];

  for (const item of NAV) {
    if (item.parent === "API Reference") apiGroup.push(item);
    else topItems.push(item);
  }

  // Injeta itens top-level intercalados com o grupo API
  groups.push({ items: topItems.slice(0, 3) });        // visão-geral, arquitetura, configuração
  groups.push({ label: "API Reference", items: apiGroup });
  groups.push({ items: topItems.slice(3) });             // modulos, banco, deploy

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Overlay mobile */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-30
        flex flex-col w-64 border-r border-border/60 bg-card
        transition-transform duration-200
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
      `}>
        <div className="flex items-center gap-2.5 px-4 py-4 border-b border-border/60">
          <BookOpen className="h-5 w-5 text-primary" />
          <span className="font-semibold text-sm">Documentação</span>
          <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <ScrollArea className="flex-1 py-2">
          {groups.map((group, gi) => (
            <div key={gi} className="mb-1">
              {group.label && (
                <p className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => { setActive(item.id); setSidebarOpen(false); }}
                    className={`
                      w-full flex items-center gap-2.5 px-4 py-2 text-sm transition-colors
                      ${item.parent ? "pl-6" : ""}
                      ${isActive
                        ? "bg-primary/10 text-primary font-medium"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }
                    `}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {item.label}
                    {isActive && <ChevronRight className="ml-auto h-3 w-3" />}
                  </button>
                );
              })}
            </div>
          ))}
        </ScrollArea>

        <div className="px-4 py-3 border-t border-border/60">
          <p className="text-[10px] text-muted-foreground/60">Hub de Vendas · HubOS · v3</p>
        </div>
      </aside>

      {/* Conteúdo */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar mobile */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border/60 lg:hidden">
          <button onClick={() => setSidebarOpen(true)}>
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-medium">Documentação Técnica</span>
        </div>

        <ScrollArea className="flex-1">
          <div className="max-w-3xl mx-auto px-6 py-8">
            <ActiveSection />
            <div className="mt-12 pt-6 border-t border-border/40 flex items-center justify-between">
              <p className="text-xs text-muted-foreground/50">Hub de Vendas — Documentação Técnica · HubOS</p>
              <a
                href="https://github.com/YOUR_ORG/hub-de-vendas"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-muted-foreground/50 hover:text-muted-foreground transition-colors"
              >
                GitHub <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
