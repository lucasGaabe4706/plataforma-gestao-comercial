import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Plus, UserCheck, UserX, Users, ShieldAlert, Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip, TooltipContent, TooltipTrigger,
} from "@/components/ui/tooltip";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";

interface Colaborador {
  id_user: number;
  nome: string;
  email: string;
  cargo: string;
  ativo: number;
  foto?: string | null;
}

const CARGO_META: Record<string, { label: string; className: string }> = {
  vendedor:            { label: "Vendedor",             className: "bg-blue-500/15 text-blue-600 border-blue-500/30" },
  gestor:              { label: "Gestor",               className: "bg-violet-500/15 text-violet-600 border-violet-500/30" },
  adm_empreendimentos: { label: "ADM - Empreendimentos", className: "bg-teal-500/15 text-teal-600 border-teal-500/30" },
  admin:    { label: "Administrador",  className: "bg-amber-500/15 text-amber-600 border-amber-500/30" },
};

const AVATAR_COLORS = [
  "bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-orange-500",
  "bg-rose-500", "bg-cyan-500", "bg-amber-500", "bg-pink-500",
];

function avatarColor(id: number) {
  return AVATAR_COLORS[id % AVATAR_COLORS.length];
}

function getInitials(nome: string) {
  return nome.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();
}

export default function Colaboradores() {
  const navigate = useNavigate();
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtroCargo, setFiltroCargo] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [confirmToggle, setConfirmToggle] = useState<Colaborador | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function carregar() {
    setCarregando(true);
    try {
      const data = await apiFetch("/api/usuarios");
      setColaboradores(data?.usuarios ?? data ?? []);
    } catch {
      toast.error("Não foi possível carregar os colaboradores.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => { carregar(); }, []);

  const filtrados = useMemo(() => {
    return colaboradores.filter((c) => {
      const t = busca.toLowerCase();
      const matchBusca = !t || c.nome.toLowerCase().includes(t) || c.email.toLowerCase().includes(t);
      const matchCargo = filtroCargo === "todos" || c.cargo === filtroCargo;
      const matchStatus =
        filtroStatus === "todos" ? true :
        filtroStatus === "ativos" ? c.ativo === 1 :
        c.ativo === 0;
      return matchBusca && matchCargo && matchStatus;
    });
  }, [colaboradores, busca, filtroCargo, filtroStatus]);

  const kpis = useMemo(() => ({
    total:    colaboradores.length,
    ativos:   colaboradores.filter((c) => c.ativo === 1).length,
    inativos: colaboradores.filter((c) => c.ativo === 0).length,
  }), [colaboradores]);

  async function confirmarToggle() {
    if (!confirmToggle) return;
    setSalvando(true);
    try {
      await apiFetch(`/api/usuarios/status/${confirmToggle.id_user}`, { method: "PUT" });
      setColaboradores((prev) =>
        prev.map((c) => c.id_user === confirmToggle.id_user ? { ...c, ativo: c.ativo === 1 ? 0 : 1 } : c)
      );
      toast.success(confirmToggle.ativo === 1 ? `${confirmToggle.nome} foi desativado.` : `${confirmToggle.nome} foi ativado.`);
    } catch {
      toast.error("Não foi possível alterar o status.");
    } finally {
      setSalvando(false);
      setConfirmToggle(null);
    }
  }

  const cargosDisponiveis = useMemo(() =>
    [...new Set(colaboradores.map((c) => c.cargo))].filter(Boolean),
    [colaboradores]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Colaboradores</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Gerencie a equipe e os acessos ao sistema.</p>
        </div>
        <Button onClick={() => navigate("/ti/usuarios/cadastro")} className="gap-2 shrink-0">
          <Plus className="h-4 w-4" /> Novo colaborador
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total",    value: kpis.total,    icon: Users,     className: "text-muted-foreground" },
          { label: "Ativos",   value: kpis.ativos,   icon: UserCheck, className: "text-emerald-500" },
          { label: "Inativos", value: kpis.inativos, icon: UserX,     className: "text-rose-500" },
        ].map(({ label, value, icon: Icon, className }) => (
          <div key={label} className="rounded-xl border border-border/60 bg-card px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
              <Icon className={`h-4 w-4 ${className}`} />
            </div>
            <p className="mt-2 text-2xl font-semibold">
              {carregando ? <span className="inline-block h-7 w-8 animate-pulse rounded bg-muted" /> : value}
            </p>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome ou e-mail..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>
        <Select value={filtroStatus} onValueChange={setFiltroStatus}>
          <SelectTrigger className="h-9 w-36 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="ativos">Ativos</SelectItem>
            <SelectItem value="inativos">Inativos</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filtroCargo} onValueChange={setFiltroCargo}>
          <SelectTrigger className="h-9 w-44 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os cargos</SelectItem>
            {cargosDisponiveis.map((c) => (
              <SelectItem key={c} value={c}>{CARGO_META[c]?.label ?? c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Tabela */}
      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        {carregando ? (
          <div className="divide-y divide-border/40">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                <div className="h-10 w-10 rounded-full bg-muted shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-32 rounded bg-muted" />
                  <div className="h-2.5 w-48 rounded bg-muted" />
                </div>
                <div className="h-5 w-16 rounded-full bg-muted" />
                <div className="h-5 w-12 rounded-full bg-muted" />
                <div className="flex gap-2">
                  <div className="h-8 w-8 rounded bg-muted" />
                  <div className="h-8 w-8 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : filtrados.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
            <Users className="h-10 w-10 opacity-20" />
            <p className="text-sm">Nenhum colaborador encontrado.</p>
            {(busca || filtroCargo !== "todos" || filtroStatus !== "todos") && (
              <Button variant="ghost" size="sm" onClick={() => { setBusca(""); setFiltroCargo("todos"); setFiltroStatus("todos"); }}>
                Limpar filtros
              </Button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border/40">
            {/* Cabeçalho */}
            <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-4 px-5 py-2.5 bg-muted/30">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Colaborador</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-28">Cargo</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-20 text-center">Status</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-20 text-right">Ações</span>
            </div>

            {filtrados.map((c) => {
              const cargoMeta = CARGO_META[c.cargo];
              const ativo = c.ativo === 1;
              return (
                <div key={c.id_user} className={`grid grid-cols-[1fr_auto_auto_auto] items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/20 ${!ativo ? "opacity-60" : ""}`}>
                  {/* Avatar + info */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-10 w-10 rounded-full ${avatarColor(c.id_user)} flex items-center justify-center shrink-0`}>
                      <span className="text-xs font-semibold text-white">{getInitials(c.nome)}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{c.nome}</p>
                      <p className="text-xs text-muted-foreground truncate">{c.email}</p>
                    </div>
                  </div>

                  {/* Cargo */}
                  <div className="w-28">
                    {cargoMeta ? (
                      <Badge variant="outline" className={`text-xs ${cargoMeta.className}`}>
                        {cargoMeta.label}
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">{c.cargo}</span>
                    )}
                  </div>

                  {/* Status */}
                  <div className="w-20 flex justify-center">
                    <div className={`flex items-center gap-1.5 text-xs font-medium ${ativo ? "text-emerald-600" : "text-muted-foreground"}`}>
                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${ativo ? "bg-emerald-500" : "bg-muted-foreground/50"}`} />
                      {ativo ? "Ativo" : "Inativo"}
                    </div>
                  </div>

                  {/* Ações */}
                  <div className="w-20 flex items-center justify-end gap-1.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => navigate(`/ti/usuarios/editar/${c.id_user}`)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Editar</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className={`h-8 w-8 ${ativo ? "hover:text-rose-500 hover:bg-rose-500/10" : "hover:text-emerald-500 hover:bg-emerald-500/10"}`}
                          onClick={() => setConfirmToggle(c)}
                        >
                          {ativo ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{ativo ? "Desativar" : "Ativar"}</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Rodapé */}
        {!carregando && filtrados.length > 0 && (
          <div className="px-5 py-3 border-t border-border/40 bg-muted/20">
            <p className="text-xs text-muted-foreground">
              {filtrados.length === colaboradores.length
                ? `${colaboradores.length} colaboradores`
                : `${filtrados.length} de ${colaboradores.length} colaboradores`}
            </p>
          </div>
        )}
      </div>

      {/* Dialog de confirmação */}
      <AlertDialog open={!!confirmToggle} onOpenChange={(open) => !open && setConfirmToggle(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              {confirmToggle?.ativo === 1 ? "Desativar colaborador" : "Ativar colaborador"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmToggle?.ativo === 1
                ? `${confirmToggle?.nome} perderá acesso ao sistema imediatamente. Você pode reativar a qualquer momento.`
                : `${confirmToggle?.nome} voltará a ter acesso ao sistema com as permissões anteriores.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarToggle}
              disabled={salvando}
              className={confirmToggle?.ativo === 1 ? "bg-rose-600 hover:bg-rose-700" : ""}
            >
              {salvando ? "Aguarde..." : confirmToggle?.ativo === 1 ? "Sim, desativar" : "Sim, ativar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
