import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "@/lib/apiFetch";
import { getSocket } from "@/lib/socket";
import { toast } from "sonner";
import { STAGES, STAGE_LABEL, PRIORITY_LABEL, daysSince, type Stage } from "./suporte-constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircle, Clock, Pencil, User, ShieldCheck } from "lucide-react";
import { Progress } from "@/components/ui/progress";

type Ticket = {
  id: number; public_code: string; stage: Stage; priority: string;
  customer_name: string; customer_document: string | null;
  product_pn: string; product_description: string | null;
  assignee_id: number | null; assignee_nome: string | null; created_at: string;
  em_garantia: boolean; ativ_total: number; ativ_concluidas: number;
};

type Staff = { id_user: number; nome: string };

type StatusFilter = "todos" | "abertos" | "fechados";

function applyFilters(
  t: Ticket,
  status: StatusFilter,
  dateFrom: string,
  dateTo: string,
  cliente: string,
): boolean {
  if (status === "abertos" && t.stage === "fechado") return false;
  if (status === "fechados" && t.stage !== "fechado") return false;
  if (dateFrom && new Date(t.created_at) < new Date(dateFrom)) return false;
  if (dateTo && new Date(t.created_at) > new Date(dateTo + "T23:59:59")) return false;
  if (cliente && !t.customer_name.toLowerCase().includes(cliente.toLowerCase())) return false;
  return true;
}

export default function Kanban() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [dragId, setDragId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("abertos");
  const [ticketFilter, setTicketFilter] = useState<"todos" | "meus">("todos");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [clienteFilter, setClienteFilter] = useState("");

  const { cargo, id_user: userId } = (() => {
    try { return JSON.parse(localStorage.getItem("usuario") ?? "{}"); } catch { return {}; }
  })();
  const isAdmin = ["admin", "ti"].includes(cargo);
  const [canEdit, setCanEdit] = useState(isAdmin);
  const [isBasico, setIsBasico] = useState(false);

  useEffect(() => {
    apiFetch("/api/suporte/tickets").then((d) => { if (d?.ok) setTickets(d.tickets ?? []); });
    apiFetch("/api/suporte/staff").then((d) => { if (d?.ok) setStaff(d.staff ?? []); });

    const socket = getSocket();
    socket.emit("join:kanban");
    socket.on("ticket:atualizado", load);

    return () => {
      socket.emit("leave:kanban");
      socket.off("ticket:atualizado", load);
    };
  }, []);

  useEffect(() => {
    if (isAdmin || !userId) return;
    apiFetch(`/api/autorizacoes/usuarios/${userId}/modulos`).then((d) => {
      const perm = d?.modules?.find((m: { module_key: string }) => m.module_key === "suporte");
      setCanEdit(perm?.can_edit ?? false);
      if (perm?.allowed && !perm?.can_edit && !perm?.can_approve) setIsBasico(true);
    });
  }, [isAdmin, userId]);

  async function load() {
    const data = await apiFetch("/api/suporte/tickets");
    if (data?.ok) setTickets(data.tickets ?? []);
  }

  async function moveTo(stage: Stage) {
    if (!dragId) return;
    const t = tickets.find((x) => x.id === dragId);
    if (!t) return;
    const stageIdx = STAGES.indexOf(stage);
    const currentIdx = STAGES.indexOf(t.stage);

    // Comum só pode mover para a etapa imediatamente seguinte
    if (!canEdit && stageIdx !== currentIdx + 1) {
      toast.error("Você só pode avançar para a próxima etapa.");
      setDragId(null);
      return;
    }

    // Só usa avancar-etapa (com validação) quando for avançar; recuar usa PATCH direto
    if (stageIdx > currentIdx) {
      const data = await apiFetch(`/api/suporte/tickets/${dragId}/avancar-etapa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage }),
      });
      if (!data?.ok) {
        if (data?.pendentes?.length) toast.error(`Atividades pendentes: ${(data.pendentes as string[]).slice(0,2).join(", ")}…`);
        else toast.error(data?.error ?? "Erro ao mover ticket.");
        return;
      }
    } else {
      if (!t.assignee_id && stage !== "novo") { toast.error("Atribua um responsável antes de mover."); return; }
      const data = await apiFetch(`/api/suporte/tickets/${dragId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stage }),
      });
      if (!data?.ok) { toast.error(data?.error ?? "Erro ao mover ticket."); return; }
    }
    toast.success("Etapa atualizada.");
    setDragId(null);
    load();
  }

  async function assignTicket(ticketId: number, assigneeId: string) {
    const data = await apiFetch(`/api/suporte/tickets/${ticketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignee_id: assigneeId === "none" ? null : assigneeId }),
    });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return; }
    toast.success("Responsável atualizado.");
    load();
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Tickets</h1>
        <p className="text-muted-foreground">Arraste os cards entre as colunas para mudar de etapa.</p>

        {/* Filtros */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {/* Meus / Todos — só para quem pode ver todos os tickets */}
          {(canEdit || isBasico || isAdmin) && (
            <div className="flex rounded-md border overflow-hidden">
              {(["todos", "meus"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setTicketFilter(f)}
                  className={`px-3 py-1.5 text-sm capitalize transition-colors ${
                    ticketFilter === f
                      ? "bg-primary text-primary-foreground"
                      : "bg-background hover:bg-muted text-muted-foreground"
                  }`}
                >
                  {f === "meus" ? "Meus tickets" : "Todos"}
                </button>
              ))}
            </div>
          )}

          {/* Status */}
          <div className="flex rounded-md border overflow-hidden">
            {(["todos", "abertos", "fechados"] as StatusFilter[]).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 text-sm capitalize transition-colors ${
                  statusFilter === s
                    ? "bg-primary text-primary-foreground"
                    : "bg-background hover:bg-muted text-muted-foreground"
                }`}
              >
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>

          {/* Período */}
          <div className="flex items-center gap-1.5">
            <span className="text-sm text-muted-foreground whitespace-nowrap">De</span>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 w-36 text-sm"
            />
            <span className="text-sm text-muted-foreground">até</span>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 w-36 text-sm"
            />
          </div>

          {/* Cliente */}
          <Input
            placeholder="Filtrar por cliente…"
            value={clienteFilter}
            onChange={(e) => setClienteFilter(e.target.value)}
            className="h-8 w-52 text-sm"
          />

          {/* Limpar */}
          {(statusFilter !== "abertos" || ticketFilter !== "todos" || dateFrom || dateTo || clienteFilter) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-muted-foreground"
              onClick={() => { setStatusFilter("abertos"); setTicketFilter("todos"); setDateFrom(""); setDateTo(""); setClienteFilter(""); }}
            >
              Limpar filtros
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto pb-4">
        <div className="flex gap-4 min-w-max">
          {STAGES.map((stage) => {
            const canSeeAll = canEdit || isBasico || isAdmin;
            const visibleTickets = canSeeAll
              ? (ticketFilter === "meus" ? tickets.filter((t) => Number(t.assignee_id) === Number(userId)) : tickets)
              : tickets.filter((t) => Number(t.assignee_id) === Number(userId));
            const items = visibleTickets.filter(
              (t) => t.stage === stage && applyFilters(t, statusFilter, dateFrom, dateTo, clienteFilter)
            );
            return (
              <div
                key={stage}
                onDragOver={(e) => { if (!isBasico) e.preventDefault(); }}
                onDrop={() => { if (!isBasico) moveTo(stage); }}
                className="w-72 shrink-0 rounded-lg bg-muted/40 p-3"
              >
                <div className="flex items-center justify-between mb-3 px-1">
                  <h3 className="font-semibold text-sm">{STAGE_LABEL[stage]}</h3>
                  <span className="text-xs bg-background rounded-full px-2 py-0.5 border">{items.length}</span>
                </div>
                <div className="space-y-2 min-h-[100px]">
                  {items.map((t) => (
                    <div
                      key={t.id}
                      draggable={!isBasico && (canEdit || Number(t.assignee_id) === Number(userId))}
                      onDragStart={(e) => { e.stopPropagation(); setDragId(t.id); }}
                      className="rounded-md bg-card shadow-sm hover:shadow-md transition-shadow"
                    >
                      {/* Área clicável — leva ao detalhe */}
                      <Link
                        to={`/suporte/tickets/${t.id}`}
                        className="block p-3 cursor-grab active:cursor-grabbing"
                        onClick={(e) => { if (dragId) e.preventDefault(); }}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-xs text-muted-foreground">{t.public_code}</span>
                          <Badge
                            variant={t.priority === "critica" || t.priority === "alta" ? "destructive" : "secondary"}
                            className="text-[10px]"
                          >
                            {PRIORITY_LABEL[t.priority] ?? t.priority}
                          </Badge>
                        </div>
                        <p className="font-semibold text-sm leading-tight">{t.customer_name}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{t.product_pn}</p>
                        {/* Progresso de atividades */}
                        {t.ativ_total > 0 && (
                          <div className="mt-2 space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                              <span>{t.ativ_concluidas}/{t.ativ_total} atividades</span>
                              {t.ativ_concluidas === t.ativ_total
                                ? <span className="text-success font-medium">✓ Pronto</span>
                                : <span className="text-warning">{t.ativ_total - t.ativ_concluidas} pendente{t.ativ_total - t.ativ_concluidas !== 1 ? "s" : ""}</span>}
                            </div>
                            <Progress value={(t.ativ_concluidas / t.ativ_total) * 100} className="h-1" />
                          </div>
                        )}
                        <div className="mt-2 flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <Clock className="h-3 w-3" /> {daysSince(t.created_at)}d
                          </span>
                          <div className="flex items-center gap-1.5">
                            {t.em_garantia && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-success font-medium">
                                <ShieldCheck className="h-3 w-3" /> garantia
                              </span>
                            )}
                            {t.assignee_id ? (
                              <span className="inline-flex items-center gap-1 text-muted-foreground">
                                <User className="h-3 w-3" /> {t.assignee_nome ?? "atribuído"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-destructive font-medium">
                                <AlertCircle className="h-3 w-3" /> sem dono
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>

                      {/* Ações — só para quem tem can_edit */}
                      {canEdit && (
                        <div className="flex items-center gap-1 px-2 pb-2 pt-1 border-t">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 gap-1 text-xs flex-1"
                            onClick={() => navigate(`/suporte/tickets/${t.id}`)}
                          >
                            <Pencil className="h-3 w-3" /> Editar
                          </Button>

                          <div
                            className="flex-1"
                            onClick={(e) => e.stopPropagation()}
                            onDragStart={(e) => e.stopPropagation()}
                          >
                            <Select
                              value={t.assignee_id ? String(t.assignee_id) : "none"}
                              onValueChange={(v) => assignTicket(t.id, v)}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue placeholder="Responsável" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">Sem responsável</SelectItem>
                                {staff.map((s) => (
                                  <SelectItem key={s.id_user} value={String(s.id_user)}>{s.nome}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
