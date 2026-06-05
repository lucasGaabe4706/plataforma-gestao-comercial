import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import {
  Briefcase, Users, Wrench, Server,
  TrendingUp, Lock, Building2,
  LifeBuoy, Heart, ChevronLeft, ChevronRight,
  Package2,
} from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { Header } from "@/components/Header";

const HUBOS_LOGO = "/assets/hubos-logo.svg";
const HUBOS_LOGO_DARK = "/assets/hubos-logo-white.svg";

type Module = {
  key: string;
  title: string;
  description: string;
  path: string;
  icon: LucideIcon;
  color: string;
  bg: string;
  hideWhenBlocked?: boolean; // some modules (supply) are hidden entirely when no permission
};

type ModulePermission = {
  module_key: string;
  allowed: boolean;
};

type UsuarioStorage = {
  id_user?: number;
  nome?: string;
};

const modules: Module[] = [
  {
    key: "comercial",
    title: "Comercial",
    description: "Propostas, orçamentos, ranking e gestão comercial",
    path: "/comercial",
    icon: Briefcase,
    color: "text-blue-600",
    bg: "bg-blue-500/10",
  },
  {
    key: "operacoes",
    title: "Estoque e Logística",
    description: "Controle de estoque, importações e rastreio",
    path: "/operacoes",
    icon: Wrench,
    color: "text-orange-600",
    bg: "bg-orange-500/10",
  },
  {
    key: "empreendimentos",
    title: "Gestão de Pontos",
    description: "Pontos, CPOs e carregadores por empreendimento",
    path: "/empreendimentos",
    icon: Building2,
    color: "text-teal-600",
    bg: "bg-teal-500/10",
  },
  {
    key: "dashboard_executivo",
    title: "Dashboard Executivo",
    description: "Visão financeira consolidada LATAM & APAC",
    path: "/executivo",
    icon: TrendingUp,
    color: "text-emerald-600",
    bg: "bg-emerald-500/10",
  },
  {
    key: "backoffice",
    title: "Backoffice",
    description: "Faturamento e envio de pedidos ao SAP",
    path: "/backoffice/faturamento",
    icon: Users,
    color: "text-rose-600",
    bg: "bg-rose-500/10",
  },
  {
    key: "ti_suporte",
    title: "TI & Suporte",
    description: "Usuários, autorizações e ferramentas internas",
    path: "/ti",
    icon: Server,
    color: "text-zinc-600",
    bg: "bg-zinc-500/10",
  },
  {
    key: "suporte",
    title: "Central de Suporte",
    description: "Gestão de tickets e chamados técnicos",
    path: "/suporte",
    icon: LifeBuoy,
    color: "text-sky-600",
    bg: "bg-sky-500/10",
  },
  {
    key: "sucesso_cliente",
    title: "Sucesso do Cliente",
    description: "NPS, coleta de feedback e gestão de clientes",
    path: "/sucesso",
    icon: Heart,
    color: "text-pink-600",
    bg: "bg-pink-500/10",
  },
  {
    key: "supply_chain",
    title: "Supply Chain Planning",
    description: "Forecast, projeção de estoque, compras e cashflow",
    path: "/supply/dashboard",
    icon: Package2,
    color: "text-violet-600",
    bg: "bg-violet-500/10",
    hideWhenBlocked: true,
  },
];

const PAGE_SIZE = 9;
const COUNTS_KEY = "hubos_counts";

function lerContagens(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(COUNTS_KEY) ?? "{}"); } catch { return {}; }
}

export default function HubOS() {
  const navigate = useNavigate();
  const [permissoes, setPermissoes] = useState<Record<string, boolean>>({});
  const [loadingPermissoes, setLoadingPermissoes] = useState(true);
  const [pagina, setPagina] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>(lerContagens);

  const usuario = useMemo(() => {
    try {
      const u = localStorage.getItem("usuario");
      return u ? (JSON.parse(u) as UsuarioStorage) : null;
    } catch {
      return null;
    }
  }, []);

  const primeiroNome = (usuario?.nome ?? "").split(" ")[0] || "usuário";

  const modulosPermitidos = useMemo(
    () => modules.filter((m) => permissoes[m.key]),
    [permissoes]
  );

  const modulosVisiveis = useMemo(() =>
    modules.filter(m => !(m.hideWhenBlocked && !permissoes[m.key])),
    [permissoes]
  );

  const modulosOrdenados = useMemo(() => {
    return [...modulosVisiveis].sort((a, b) => {
      const aOk = !!permissoes[a.key];
      const bOk = !!permissoes[b.key];
      if (aOk && !bOk) return -1;
      if (!aOk && bOk) return 1;
      if (aOk && bOk) {
        const diff = (counts[b.key] ?? 0) - (counts[a.key] ?? 0);
        if (diff !== 0) return diff;
      }
      return modulosVisiveis.indexOf(a) - modulosVisiveis.indexOf(b);
    });
  }, [permissoes, counts]);

  const totalPaginas = Math.ceil(modulosVisiveis.length / PAGE_SIZE);
  const modulosPagina = modulosOrdenados.slice(pagina * PAGE_SIZE, (pagina + 1) * PAGE_SIZE);

  useEffect(() => {
    async function carregarPermissoes() {
      if (!usuario?.id_user) { setLoadingPermissoes(false); return; }
      try {
        const data = await apiFetch(
          `/api/autorizacoes/usuarios/${usuario.id_user}/modulos`
        );
        if (!data?.ok) throw new Error();
        const map: Record<string, boolean> = {};
        data.modules.forEach((m: ModulePermission) => { map[m.module_key] = m.allowed; });
        setPermissoes(map);
      } catch {
        // sem permissões — módulos aparecem bloqueados
      } finally {
        setLoadingPermissoes(false);
      }
    }
    carregarPermissoes();
  }, [usuario]);

  function handleNavigate(module: Module) {
    if (!permissoes[module.key]) return;
    setCounts((prev) => {
      const next = { ...prev, [module.key]: (prev[module.key] ?? 0) + 1 };
      localStorage.setItem(COUNTS_KEY, JSON.stringify(next));
      return next;
    });
    navigate(module.path);
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header showUser logo={HUBOS_LOGO} logoDark={HUBOS_LOGO_DARK} />

      <main className="flex-1">
        <div className="mx-auto max-w-5xl px-6 py-12">

          {/* Saudação */}
          <div className="mb-10">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">
              Bem-vindo, {primeiroNome}.
            </h1>
            {!loadingPermissoes && (
              <p className="mt-1.5 text-sm text-muted-foreground">
                {modulosPermitidos.length > 0
                  ? `Você tem acesso a ${modulosPermitidos.length} de ${modules.length} módulos.`
                  : "Entre em contato com o TI para solicitar acesso aos módulos."}
              </p>
            )}
          </div>

          {/* Grid de módulos */}
          {loadingPermissoes ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-border/60 bg-card p-6 animate-pulse"
                >
                  <div className="h-11 w-11 rounded-xl bg-muted mb-5" />
                  <div className="h-4 w-32 bg-muted rounded mb-2" />
                  <div className="h-3 w-48 bg-muted rounded" />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {modulosPagina.map((module) => {
                  const permitido = !!permissoes[module.key];
                  const Icon = module.icon;

                  return (
                    <button
                      key={module.key}
                      type="button"
                      onClick={() => handleNavigate(module)}
                      disabled={!permitido}
                      className={`
                        group relative flex flex-col rounded-2xl border bg-card p-6 text-left
                        transition-all duration-200
                        ${permitido
                          ? "border-border/60 hover:-translate-y-0.5 hover:shadow-md hover:border-border cursor-pointer"
                          : "border-border/40 opacity-40 cursor-not-allowed"
                        }
                      `}
                    >
                      {!permitido && (
                        <Lock className="absolute top-4 right-4 h-3.5 w-3.5 text-muted-foreground/50" />
                      )}

                      <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${module.bg}`}>
                        <Icon className={`h-5 w-5 ${module.color}`} />
                      </div>

                      <p className="text-sm font-semibold text-foreground leading-snug">
                        {module.title}
                      </p>
                      <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                        {module.description}
                      </p>

                      {permitido && (
                        <p className="mt-5 text-xs font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                          Acessar →
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Paginação */}
              {totalPaginas > 1 && (
                <div className="mt-8 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPagina((p) => Math.max(0, p - 1))}
                    disabled={pagina === 0}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-border/80 hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  {Array.from({ length: totalPaginas }).map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPagina(i)}
                      className={`h-8 w-8 rounded-lg border text-xs font-medium transition
                        ${pagina === i
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      {i + 1}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setPagina((p) => Math.min(totalPaginas - 1, p + 1))}
                    disabled={pagina === totalPaginas - 1}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-border/80 hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
