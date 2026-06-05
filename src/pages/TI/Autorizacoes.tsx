import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Briefcase, Settings, Truck, Wrench, BarChart3,
  Layers, Search, ShieldCheck, ShieldOff, Save,
  Building2, LifeBuoy, Heart, Users, Package2,
} from "lucide-react";

// ── Tipos ────────────────────────────────────────────────────

type ModuleInfo = {
  module_key: string;
  title: string;
  path: string;
  total_com_acesso: number;
};

type UserPerm = {
  id_user: number;
  nome: string;
  email: string;
  cargo: string;
  allowed: boolean;
  can_comment: boolean;
  can_edit: boolean;
  can_approve: boolean;
};

// ── Configuração dos módulos ──────────────────────────────────

const MODULE_META: Record<string, {
  icon: React.ElementType;
  description: string;
  color: string;
}> = {
  comercial:           { icon: Briefcase,  description: "Propostas, orçamentos, ranking e gestão comercial", color: "text-blue-500"   },
  operacoes:           { icon: Truck,      description: "Estoque, importações e painel logístico",           color: "text-orange-500" },
  ti_suporte:          { icon: Wrench,     description: "Usuários, sync SAP e sugestões",                    color: "text-zinc-500"   },
  backoffice:          { icon: Layers,     description: "Revisão e envio de pedidos para o SAP",             color: "text-rose-500"   },
  dashboard_executivo: { icon: BarChart3,  description: "Dashboard financeiro integrado ao SAP",             color: "text-emerald-500"},
  empreendimentos:     { icon: Building2,  description: "Pontos, CPOs e carregadores por rede",              color: "text-teal-500"   },
  suporte:             { icon: LifeBuoy,   description: "Gestão de tickets e chamados técnicos",             color: "text-sky-500"    },
  sucesso_cliente:     { icon: Heart,      description: "NPS, coleta de feedback e gestão de clientes",      color: "text-pink-500"   },
  supply_chain:        { icon: Package2,   description: "Módulo Supply: vendas, estoque, compras, financeiro e comitê",  color: "text-violet-500" },
};

// Quais módulos expõem permissões além de "Acesso"
const MODULE_EXTRA_PERMS: Partial<Record<string, {
  can_comment?: string;
  can_approve?: string;
  can_edit?: string;
}>> = {
  comercial:        { can_edit: "Staff" },
  empreendimentos:  { can_edit: "Staff" },
  suporte:          { can_comment: "Matriz", can_approve: "Comum", can_edit: "Staff" },
  // Supply: allowed=Vendas, can_comment=Comex, can_approve=Financeiro, can_edit=Comitê
  supply_chain:     { can_comment: "Comex", can_approve: "Financeiro", can_edit: "Comitê" },
};

// ── Helpers ───────────────────────────────────────────────────

function getInitials(nome: string) {
  return nome.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();
}

const AVATAR_COLORS = [
  "bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-orange-500",
  "bg-rose-500", "bg-cyan-500", "bg-amber-500", "bg-pink-500",
];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }

const CARGO_LABELS: Record<string, string> = {
  vendedor: "Vendedor", gestor: "Gestor", admin: "Admin", ti: "TI",
  operacoes: "Operações", backoffice: "Backoffice",
  adm_empreendimentos: "Adm. Emp.", suporte: "Suporte",
};

// ── Componente principal ──────────────────────────────────────

export default function Autorizacoes() {
  const [modulos, setModulos] = useState<ModuleInfo[]>([]);
  const [moduloSelecionado, setModuloSelecionado] = useState<string | null>(null);
  const [perms, setPerms] = useState<UserPerm[]>([]);
  const [permsSalvas, setPermsSalvas] = useState<UserPerm[]>([]);
  const [carregandoModulos, setCarregandoModulos] = useState(true);
  const [carregandoPerms, setCarregandoPerms] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [busca, setBusca] = useState("");

  // Carrega lista de módulos com contagens
  useEffect(() => {
    apiFetch("/api/autorizacoes/modulos")
      .then((data) => {
        if (!data?.ok) throw new Error(data?.error);
        setModulos(data.modules ?? []);
        if (data.modules?.length) setModuloSelecionado(data.modules[0].module_key);
      })
      .catch(() => toast.error("Não foi possível carregar os módulos."))
      .finally(() => setCarregandoModulos(false));
  }, []);

  // Carrega usuários ao selecionar módulo
  useEffect(() => {
    if (!moduloSelecionado) return;
    setCarregandoPerms(true);
    setBusca("");
    apiFetch(`/api/autorizacoes/modulos/${moduloSelecionado}/usuarios`)
      .then((data) => {
        if (!data?.ok) throw new Error(data?.error);
        setPerms(data.users ?? []);
        setPermsSalvas(data.users ?? []);
      })
      .catch(() => toast.error("Não foi possível carregar as permissões."))
      .finally(() => setCarregandoPerms(false));
  }, [moduloSelecionado]);

  const moduloAtual = useMemo(
    () => modulos.find((m) => m.module_key === moduloSelecionado) ?? null,
    [modulos, moduloSelecionado]
  );

  const extraPerms = moduloSelecionado ? MODULE_EXTRA_PERMS[moduloSelecionado] : undefined;

  const usuariosFiltrados = useMemo(() => {
    if (!busca.trim()) return perms;
    const t = busca.toLowerCase();
    return perms.filter(
      (u) => u.nome.toLowerCase().includes(t) || u.email.toLowerCase().includes(t) || u.cargo?.toLowerCase().includes(t)
    );
  }, [perms, busca]);

  const temAlteracoes = useMemo(() => {
    return perms.some((p) => {
      const s = permsSalvas.find((x) => x.id_user === p.id_user);
      return !s || s.allowed !== p.allowed || s.can_comment !== p.can_comment || s.can_edit !== p.can_edit || s.can_approve !== p.can_approve;
    });
  }, [perms, permsSalvas]);

  const totalComAcesso = perms.filter((p) => p.allowed).length;

  function updatePerm(idUser: number, field: keyof Pick<UserPerm, "allowed" | "can_comment" | "can_edit" | "can_approve">, value: boolean) {
    setPerms((prev) => prev.map((p) => {
      if (p.id_user !== idUser) return p;
      const next = { ...p, [field]: value };
      if (field === "allowed" && !value) {
        next.can_comment = false;
        next.can_edit = false;
        next.can_approve = false;
      }
      // Staff implica Comum implica Matriz implica Básico
      if (field === "can_edit" && value) {
        next.allowed = true;
        next.can_comment = true;
        next.can_approve = true;
      }
      if (field === "can_approve" && value) {
        next.allowed = true;
        next.can_comment = true;
      }
      if (field === "can_comment" && value) {
        next.allowed = true;
      }
      // revogar Matriz revoga Comum e Staff também
      if (field === "can_comment" && !value) {
        next.can_approve = false;
        next.can_edit = false;
      }
      // revogar Comum revoga Staff também
      if (field === "can_approve" && !value) {
        next.can_edit = false;
      }
      return next;
    }));
  }

  function concederTodos() {
    setPerms((prev) => prev.map((p) => ({ ...p, allowed: true })));
  }
  function revogarTodos() {
    setPerms((prev) => prev.map((p) => ({ ...p, allowed: false, can_comment: false, can_edit: false, can_approve: false })));
  }

  async function salvar() {
    if (!moduloSelecionado) return;
    setSalvando(true);
    try {
      const data = await apiFetch(`/api/autorizacoes/modulos/${moduloSelecionado}/usuarios`, {
        method: "PUT",
        body: JSON.stringify({
          users: perms.map(({ id_user, allowed, can_comment, can_edit, can_approve }) => ({
            id_user, allowed, can_comment, can_edit, can_approve,
          })),
        }),
      });
      if (!data?.ok) throw new Error(data?.error);
      setPermsSalvas(perms);
      // Atualiza contagem no painel esquerdo
      setModulos((prev) => prev.map((m) =>
        m.module_key === moduloSelecionado
          ? { ...m, total_com_acesso: perms.filter((p) => p.allowed).length }
          : m
      ));
      toast.success("Permissões salvas.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Autorizações</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Selecione um módulo e defina o que cada colaborador pode fazer dentro dele.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">

        {/* ── Lista de módulos ───────────────────────────────── */}
        <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
          {carregandoModulos ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-muted/50 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-border/40">
              {modulos.map((m) => {
                const meta = MODULE_META[m.module_key];
                const Icon = meta?.icon ?? ShieldCheck;
                const ativo = moduloSelecionado === m.module_key;
                return (
                  <button
                    key={m.module_key}
                    type="button"
                    onClick={() => setModuloSelecionado(m.module_key)}
                    className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                      ativo
                        ? "bg-primary/10 border-l-2 border-primary"
                        : "hover:bg-muted/40 border-l-2 border-transparent"
                    }`}
                  >
                    <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                      ativo ? "bg-primary/15" : "bg-muted/60"
                    }`}>
                      <Icon className={`h-4 w-4 ${ativo ? (meta?.color ?? "text-primary") : "text-muted-foreground"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{m.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{meta?.description}</p>
                    </div>
                    <Badge
                      variant={ativo ? "default" : "secondary"}
                      className="shrink-0 text-[10px] tabular-nums"
                    >
                      {m.total_com_acesso}
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Painel de permissões ──────────────────────────── */}
        <div className="flex flex-col gap-4">
          {!moduloAtual ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border/60 bg-card py-20 text-muted-foreground">
              <ShieldCheck className="h-10 w-10 opacity-20" />
              <p className="text-sm">Selecione um módulo para gerenciar os acessos.</p>
            </div>
          ) : (
            <>
              {/* Cabeçalho do módulo */}
              <div className="rounded-xl border border-border/60 bg-card px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {(() => {
                      const meta = MODULE_META[moduloAtual.module_key];
                      const Icon = meta?.icon ?? ShieldCheck;
                      return (
                        <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <Icon className={`h-5 w-5 ${meta?.color ?? "text-primary"}`} />
                        </div>
                      );
                    })()}
                    <div>
                      <p className="font-semibold text-base">{moduloAtual.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {totalComAcesso} de {perms.length} colaboradores com acesso comum
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!carregandoPerms && (
                      <>
                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={concederTodos}>
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Conceder a todos
                        </Button>
                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={revogarTodos}>
                          <ShieldOff className="h-3.5 w-3.5 text-rose-500" /> Revogar todos
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {!carregandoPerms && (
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-300"
                        style={{ width: perms.length ? `${(totalComAcesso / perms.length) * 100}%` : "0%" }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Busca */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Buscar colaborador..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="pl-8 h-9 text-sm"
                />
              </div>

              {/* Tabela de usuários */}
              <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
                {carregandoPerms ? (
                  <div className="p-5 space-y-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-14 rounded-lg bg-muted/50 animate-pulse" />
                    ))}
                  </div>
                ) : usuariosFiltrados.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
                    <Users className="h-8 w-8 opacity-30" />
                    <p className="text-sm">Nenhum colaborador encontrado.</p>
                  </div>
                ) : (
                  <>
                    {/* Header da tabela */}
                    {(() => {
                      const extraCount = (extraPerms?.can_comment ? 1 : 0) + (extraPerms?.can_approve ? 1 : 0) + (extraPerms?.can_edit ? 1 : 0);
                      const gridCols = extraCount === 3 ? "grid-cols-[1fr_auto_auto_auto_auto]"
                        : extraCount === 2 ? "grid-cols-[1fr_auto_auto_auto]"
                        : extraCount === 1 ? "grid-cols-[1fr_auto_auto]"
                        : "grid-cols-[1fr_auto]";
                      return (
                        <>
                          <div className={`grid items-center px-5 py-2.5 bg-muted/30 border-b border-border/40 text-xs font-medium text-muted-foreground ${gridCols}`}>
                            <span>Colaborador</span>
                            <span className="w-20 text-center">{extraPerms?.can_comment ? "Básico" : extraPerms?.can_approve ? "Básico" : "Acesso"}</span>
                            {extraPerms?.can_comment && (
                              <span className="w-20 text-center">{extraPerms.can_comment}</span>
                            )}
                            {extraPerms?.can_approve && (
                              <span className="w-20 text-center">{extraPerms.can_approve}</span>
                            )}
                            {extraPerms?.can_edit && (
                              <span className="w-20 text-center">{extraPerms.can_edit}</span>
                            )}
                          </div>

                          <div className="divide-y divide-border/40">
                            {usuariosFiltrados.map((u) => {
                              const isTI = u.cargo === "ti";
                              return (
                                <div
                                  key={u.id_user}
                                  className={`grid items-center px-5 py-3 transition-colors hover:bg-muted/20 ${gridCols} ${isTI ? "opacity-60" : ""}`}
                                >
                                  {/* Avatar + info */}
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className={`h-9 w-9 rounded-full ${avatarColor(u.id_user)} flex items-center justify-center shrink-0`}>
                                      <span className="text-xs font-semibold text-white">{getInitials(u.nome)}</span>
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-sm font-medium truncate">{u.nome}</p>
                                        <Badge variant="outline" className="text-[10px] shrink-0">
                                          {CARGO_LABELS[u.cargo] ?? u.cargo}
                                        </Badge>
                                        {isTI && (
                                          <Badge className="text-[10px] shrink-0 bg-violet-100 text-violet-700 border-violet-200 gap-1">
                                            <ShieldCheck className="h-2.5 w-2.5" /> Acesso total automático
                                          </Badge>
                                        )}
                                      </div>
                                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                                    </div>
                                  </div>

                                  {/* Toggle: Básico (allowed) */}
                                  <div className="w-20 flex justify-center">
                                    <Switch
                                      checked={u.allowed}
                                      disabled={isTI}
                                      onCheckedChange={(v) => updatePerm(u.id_user, "allowed", v)}
                                    />
                                  </div>

                                  {/* Toggle: Matriz (can_comment) — suporte */}
                                  {extraPerms?.can_comment && (
                                    <div className="w-20 flex justify-center">
                                      <Switch
                                        checked={u.can_comment}
                                        disabled={isTI || !u.allowed}
                                        onCheckedChange={(v) => updatePerm(u.id_user, "can_comment", v)}
                                        className={!u.allowed ? "opacity-30" : ""}
                                      />
                                    </div>
                                  )}

                                  {/* Toggle: Comum (can_approve) — suporte */}
                                  {extraPerms?.can_approve && (
                                    <div className="w-20 flex justify-center">
                                      <Switch
                                        checked={u.can_approve}
                                        disabled={isTI || !u.can_comment}
                                        onCheckedChange={(v) => updatePerm(u.id_user, "can_approve", v)}
                                        className={!u.can_comment ? "opacity-30" : ""}
                                      />
                                    </div>
                                  )}

                                  {/* Toggle: Staff (can_edit) */}
                                  {extraPerms?.can_edit && (
                                    <div className="w-20 flex justify-center">
                                      <Switch
                                        checked={u.can_edit}
                                        disabled={isTI || !u.allowed}
                                        onCheckedChange={(v) => updatePerm(u.id_user, "can_edit", v)}
                                        className={!u.allowed ? "opacity-30" : ""}
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </>
                      );
                    })()}
                  </>
                )}
              </div>

              {/* Barra de salvar */}
              <div className={`flex items-center justify-between rounded-xl border px-5 py-3.5 transition-all ${
                temAlteracoes ? "border-primary/30 bg-primary/5" : "border-border/40 bg-card"
              }`}>
                <p className="text-sm text-muted-foreground">
                  {temAlteracoes ? "Você tem alterações não salvas." : "Permissões atualizadas."}
                </p>
                <Button
                  size="sm"
                  onClick={salvar}
                  disabled={salvando || !temAlteracoes}
                  className="gap-2"
                >
                  <Save className="h-3.5 w-3.5" />
                  {salvando ? "Salvando..." : "Salvar permissões"}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
