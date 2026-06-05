import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search, Plus, UserCheck, UserX, Users,
  ShieldAlert, Pencil,
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL ?? "";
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
import ModalEditarUsuario from "@/components/ModalEditarUsuario";
import type { Usuario } from "@/types/Usuario";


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

export default function Usuarios() {
  const navigate = useNavigate();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtroCargo, setFiltroCargo] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useState("ativos");
  const [confirmToggle, setConfirmToggle] = useState<Usuario | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [modalEditar, setModalEditar] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState<Usuario | null>(null);

  async function carregar() {
    setCarregando(true);
    try {
      const data = await apiFetch("/api/usuarios");
      setUsuarios(Array.isArray(data) ? data : (data?.usuarios ?? []));
    } catch {
      toast.error("Não foi possível carregar os usuários.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => { carregar(); }, []);

  const filtrados = useMemo(() => {
    return usuarios.filter((c) => {
      const t = busca.toLowerCase();
      const matchBusca = !t || c.nome.toLowerCase().includes(t) || c.email.toLowerCase().includes(t);
      const matchCargo = filtroCargo === "todos" || (c.cargo_nome ?? c.cargo) === filtroCargo;
      const matchStatus =
        filtroStatus === "todos" ? true :
        filtroStatus === "ativos" ? !!c.ativo :
        !c.ativo;
      return matchBusca && matchCargo && matchStatus;
    });
  }, [usuarios, busca, filtroCargo, filtroStatus]);

  const kpis = useMemo(() => ({
    total:    usuarios.length,
    ativos:   usuarios.filter((c) => !!c.ativo).length,
    inativos: usuarios.filter((c) => !c.ativo).length,
  }), [usuarios]);

  const cargosDisponiveis = useMemo(() =>
    [...new Set(usuarios.map((u) => u.cargo_nome ?? u.cargo))].filter(Boolean),
    [usuarios]
  );

  async function confirmarToggle() {
    if (!confirmToggle) return;
    setSalvando(true);
    const eraAtivo = !!confirmToggle.ativo;
    setUsuarios((prev) =>
      prev.map((u) => u.id_user === confirmToggle.id_user ? { ...u, ativo: !eraAtivo } : u)
    );
    try {
      await apiFetch(`/api/usuarios/status/${confirmToggle.id_user}`, {
        method: "PUT",
        body: JSON.stringify({ ativo: !eraAtivo }),
      });
      toast.success(eraAtivo ? `${confirmToggle.nome} foi desativado.` : `${confirmToggle.nome} foi ativado.`);
    } catch {
      // reverte otimismo
      setUsuarios((prev) =>
        prev.map((u) => u.id_user === confirmToggle.id_user ? { ...u, ativo: eraAtivo } : u)
      );
      toast.error("Não foi possível alterar o status.");
    } finally {
      setSalvando(false);
      setConfirmToggle(null);
    }
  }

  function abrirEdicao(u: Usuario) {
    setUsuarioEditando(u);
    setModalEditar(true);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Usuários</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Gerencie contas e acessos ao sistema.</p>
        </div>
        <Button onClick={() => navigate("/ti/usuarios/cadastro")} className="gap-2 shrink-0">
          <Plus className="h-4 w-4" /> Novo usuário
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total",    value: kpis.total,    icon: Users,     cls: "text-muted-foreground" },
          { label: "Ativos",   value: kpis.ativos,   icon: UserCheck, cls: "text-emerald-500" },
          { label: "Inativos", value: kpis.inativos, icon: UserX,     cls: "text-rose-500" },
        ].map(({ label, value, icon: Icon, cls }) => (
          <div key={label} className="rounded-xl border border-border/60 bg-card px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
              <Icon className={`h-4 w-4 ${cls}`} />
            </div>
            <p className="mt-2 text-2xl font-semibold">
              {carregando
                ? <span className="inline-block h-7 w-8 animate-pulse rounded bg-muted" />
                : value}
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
          <SelectTrigger className="h-9 w-36 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="ativos">Ativos</SelectItem>
            <SelectItem value="inativos">Inativos</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filtroCargo} onValueChange={setFiltroCargo}>
          <SelectTrigger className="h-9 w-44 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os cargos</SelectItem>
            {cargosDisponiveis.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Lista */}
      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        {carregando ? (
          <div className="divide-y divide-border/40">
            {[1, 2, 3, 4, 5].map((i) => (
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
            <p className="text-sm">Nenhum usuário encontrado.</p>
            {(busca || filtroCargo !== "todos" || filtroStatus !== "todos") && (
              <Button variant="ghost" size="sm" onClick={() => { setBusca(""); setFiltroCargo("todos"); setFiltroStatus("todos"); }}>
                Limpar filtros
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Cabeçalho */}
            <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-4 px-5 py-2.5 bg-muted/30">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Usuário</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-36">Cargo</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-20 text-center">Status</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-20 text-right">Ações</span>
            </div>

            <div className="divide-y divide-border/40">
              {filtrados.map((u) => {
                const ativo = !!u.ativo;
                const cargoLabel = u.cargo_nome ?? u.cargo;
                const fotoUrl = u.foto ? `${API_URL}${u.foto}` : null;
                return (
                  <div
                    key={u.id_user}
                    className={`grid grid-cols-[1fr_auto_auto_auto] items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/20 ${!ativo ? "opacity-60" : ""}`}
                  >
                    {/* Avatar + info */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`h-10 w-10 rounded-full ${avatarColor(u.id_user)} flex items-center justify-center shrink-0 overflow-hidden`}>
                        {fotoUrl ? (
                          <img src={fotoUrl} alt={u.nome} className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-xs font-semibold text-white">{getInitials(u.nome)}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{u.nome}</p>
                        <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                      </div>
                    </div>

                    {/* Cargo */}
                    <div className="w-36">
                      {cargoLabel ? (
                        <div className="flex flex-col gap-0.5">
                          <Badge variant="outline" className="text-xs w-fit">
                            {cargoLabel}
                          </Badge>
                          {u.setor_nome && (
                            <span className="text-[10px] text-muted-foreground truncate">{u.setor_nome}</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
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
                            variant="ghost" size="icon" className="h-8 w-8"
                            onClick={() => abrirEdicao(u)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Editar</TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost" size="icon"
                            className={`h-8 w-8 ${ativo ? "hover:text-rose-500 hover:bg-rose-500/10" : "hover:text-emerald-500 hover:bg-emerald-500/10"}`}
                            onClick={() => setConfirmToggle(u)}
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

            {/* Rodapé */}
            <div className="px-5 py-3 border-t border-border/40 bg-muted/20">
              <p className="text-xs text-muted-foreground">
                {filtrados.length === usuarios.length
                  ? `${usuarios.length} usuários`
                  : `${filtrados.length} de ${usuarios.length} usuários`}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Confirm toggle */}
      <AlertDialog open={!!confirmToggle} onOpenChange={(open) => !open && setConfirmToggle(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              {confirmToggle?.ativo ? "Desativar usuário" : "Ativar usuário"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmToggle?.ativo
                ? `${confirmToggle?.nome} perderá acesso ao sistema imediatamente.`
                : `${confirmToggle?.nome} voltará a ter acesso com as permissões anteriores.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarToggle}
              disabled={salvando}
              className={confirmToggle?.ativo ? "bg-rose-600 hover:bg-rose-700" : ""}
            >
              {salvando ? "Aguarde..." : confirmToggle?.ativo ? "Sim, desativar" : "Sim, ativar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal editar */}
      <ModalEditarUsuario
        open={modalEditar}
        onOpenChange={setModalEditar}
        usuario={usuarioEditando}
        onSuccess={(atualizado) => {
          setUsuarios((prev) =>
            prev.map((u) => u.id_user === atualizado.id_user ? atualizado : u)
          );
          toast.success("Usuário atualizado.");
        }}
      />
    </div>
  );
}
