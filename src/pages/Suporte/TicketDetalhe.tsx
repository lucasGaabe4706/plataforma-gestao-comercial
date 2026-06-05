import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { apiFetch } from "@/lib/apiFetch";
import { getSocket } from "@/lib/socket";
import { toast } from "sonner";
import {
  ArrowLeft, Play, Square, Plus, AlertCircle, FileText, Image, Film,
  Download, Pencil, X, ListChecks, Eye, CornerUpLeft,
} from "lucide-react";
import AtividadesPanel from "./AtividadesPanel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  STAGES, STAGE_LABEL, EXPENSE_CATEGORIES, PROBLEM_LABELS,
  formatBRL, formatDate, formatDateTime, daysSince, type Stage,
} from "./suporte-constants";

type Ticket = {
  id: number; public_code: string; stage: Stage; priority: string; source: string;
  assignee_id: number | null; assignee_nome: string | null;
  customer_name: string; customer_document: string; customer_email: string | null;
  customer_phone: string | null; customer_address: string;
  purchase_date: string | null; invoice_number: string | null; charger_id: string | null;
  product_pn: string; product_description: string; install_address: string;
  problem_type: string; problem_description: string;
  em_garantia: boolean; closed_at: string | null; created_at: string;
};
type CitacaoRef = {
  id: number; content: string | null; event_type: string;
  user_nome: string | null; created_at: string;
};
type EventMetadata = {
  tipo?: string; nivel?: string;
  resposta?: Record<string, unknown> | null;
  citando?: CitacaoRef;
};
type Event = {
  id: number; event_type: string; content: string | null;
  user_id?: number | null; user_nome: string | null; created_at: string; metadata?: EventMetadata | null;
};
type Part = { id: number; pn: string; part_description: string; quantity: number; unit_price: number };
type Expense = { id: number; category: string; description: string; amount: number; status: string };
type PartnerCost = { id: number; partner_name: string; description: string; amount: number; status: string };
type Staff = { id_user: number; nome: string };
type SparePart = { id: number; pn: string; description: string; stock_qty: number; unit_price: number };
type Partner = { id: number; name: string };
type Attachment = { id: number; file_name: string; mime_type: string | null; size_bytes: number };

export default function TicketDetalhe() {
  const { id } = useParams<{ id: string }>();

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [partnerCosts, setPartnerCosts] = useState<PartnerCost[]>([]);
  const [activeSession, setActiveSession] = useState<{ id: number } | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [spareParts, setSpareParts] = useState<SparePart[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [comment, setComment] = useState("");
  const [citando, setCitando] = useState<Event | null>(null);
  const [respostaModal, setRespostaModal] = useState<EventMetadata | null>(null);

  const chatBottomRef = useRef<HTMLDivElement>(null);
  const commentInputRef = useRef<HTMLTextAreaElement>(null);

  const { cargo, id_user: userId } = (() => {
    try { return JSON.parse(localStorage.getItem("usuario") ?? "{}"); } catch { return {}; }
  })();
  const isAdmin = ["admin", "ti"].includes(cargo);
  const [canEdit, setCanEdit] = useState(isAdmin);
  const [isBasico, setIsBasico] = useState(false);
  const [isMatriz, setIsMatriz] = useState(false);
  const [tabAtiva, setTabAtiva] = useState("atividades");
  const [editMode, setEditMode] = useState(false);
  const [draft, setDraft] = useState<Partial<Ticket>>({});

  const carregar = useCallback(async () => {
    const [td, st, sp, pn] = await Promise.all([
      apiFetch(`/api/suporte/tickets/${id}`),
      apiFetch("/api/suporte/staff"),
      apiFetch("/api/suporte/spare-parts"),
      apiFetch("/api/suporte/partners"),
    ]);
    if (td?.ok) {
      setTicket(td.ticket);
      setEvents(td.events ?? []);
      setParts(td.parts ?? []);
      setExpenses(td.expenses ?? []);
      setPartnerCosts(td.partnerCosts ?? []);
      setAttachments(td.attachments ?? []);
      setActiveSession(td.activeSession ?? null);
    }
    if (st?.ok) setStaff(st.staff ?? []);
    if (sp?.ok) setSpareParts(sp.parts ?? []);
    if (pn?.ok) setPartners(pn.partners ?? []);
  }, [id]);

  useEffect(() => { carregar(); }, [carregar]);

  useEffect(() => {
    if (isAdmin || !userId) return;
    apiFetch(`/api/autorizacoes/usuarios/${userId}/modulos`).then((data) => {
      const perm = data?.modules?.find((m: { module_key: string }) => m.module_key === "suporte");
      setCanEdit(perm?.can_edit ?? false);
      if (perm?.allowed && !perm?.can_edit && !perm?.can_approve && !perm?.can_comment) setIsBasico(true);
      else if (perm?.allowed && perm?.can_comment && !perm?.can_approve) { setIsMatriz(true); setTabAtiva("atendimento"); }
    });
  }, [isAdmin, userId]);

  useEffect(() => {
    if (!id) return;
    const socket = getSocket();
    socket.emit("join:ticket", id);

    socket.on("ticket:evento", (evento: Event) => {
      setEvents((prev) => prev.some((e) => e.id === evento.id) ? prev : [...prev, evento]);
    });

    socket.on("ticket:atualizado", (data: { id: number }) => {
      if (data.id === Number(id)) carregar();
    });

    return () => {
      socket.emit("leave:ticket", id);
      socket.off("ticket:evento");
      socket.off("ticket:atualizado");
    };
  }, [id, carregar]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [events]);

  if (!ticket) return (
    <div className="p-10">
      <div className="space-y-4 max-w-4xl">
        {[1, 2, 3].map(i => <div key={i} className="h-32 rounded-xl bg-muted animate-pulse" />)}
      </div>
    </div>
  );

  async function patch(body: object) {
    const data = await apiFetch(`/api/suporte/tickets/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return; }
    carregar();
  }

  function openEdit() {
    setDraft({
      customer_name: ticket!.customer_name,
      customer_document: ticket!.customer_document,
      customer_email: ticket!.customer_email ?? "",
      customer_phone: ticket!.customer_phone ?? "",
      customer_address: ticket!.customer_address,
      install_address: ticket!.install_address,
      charger_id: ticket!.charger_id ?? "",
      product_pn: ticket!.product_pn,
      product_description: ticket!.product_description,
      problem_type: ticket!.problem_type,
      problem_description: ticket!.problem_description,
      priority: ticket!.priority,
    });
    setEditMode(true);
  }

  async function saveEdits() {
    const data = await apiFetch(`/api/suporte/tickets/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft),
    });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return; }
    toast.success("Dados do ticket atualizados.");
    setEditMode(false);
    carregar();
  }

  async function changeStage(stage: Stage) {
    if (!ticket!.assignee_id && stage !== "novo") {
      return toast.error("Atribua um responsável antes.");
    }
    await patch({ stage });
    toast.success("Etapa atualizada.");
  }

  async function avancarEtapa() {
    const proximaEtapa = STAGES[STAGES.indexOf(ticket!.stage) + 1] as Stage | undefined;
    if (!proximaEtapa) return;
    const data = await apiFetch(`/api/suporte/tickets/${id}/avancar-etapa`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: proximaEtapa }),
    });
    if (!data?.ok) {
      if (data?.pendentes?.length) toast.error(`Atividades pendentes: ${(data.pendentes as string[]).slice(0, 2).join(", ")}…`);
      else toast.error(data?.error ?? "Erro ao avançar etapa.");
      return;
    }
    toast.success(`Avançado para ${STAGE_LABEL[proximaEtapa]}.`);
    carregar();
  }

  async function addComment() {
    if (!comment.trim()) return;
    const body: Record<string, unknown> = { event_type: "comentario", content: comment };
    if (citando) {
      body.metadata = {
        citando: {
          id: citando.id,
          content: citando.content,
          event_type: citando.event_type,
          user_nome: citando.user_nome,
          created_at: citando.created_at,
        },
      };
    }
    const data = await apiFetch(`/api/suporte/tickets/${id}/events`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (data?.ok) { setComment(""); setCitando(null); carregar(); }
    else toast.error(data?.error ?? "Erro.");
  }

  function citar(event: Event) {
    setCitando(event);
    setTimeout(() => commentInputRef.current?.focus(), 0);
  }

  async function toggleSession() {
    const url = `/api/suporte/tickets/${id}/sessions/${activeSession ? "stop" : "start"}`;
    const data = await apiFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return; }
    toast.success(activeSession ? "Atendimento finalizado." : "Atendimento iniciado.");
    carregar();
  }

  async function addPart(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = await apiFetch(`/api/suporte/tickets/${id}/parts`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spare_part_id: fd.get("spare_part_id"), quantity: fd.get("quantity") }),
    });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return; }
    toast.success("Peça lançada."); (e.target as HTMLFormElement).reset(); carregar();
  }

  async function addExpense(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = await apiFetch(`/api/suporte/tickets/${id}/expenses`, { method: "POST", body: fd });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return; }
    toast.success("Despesa lançada."); (e.target as HTMLFormElement).reset(); carregar();
  }

  async function addPartnerCost(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = await apiFetch(`/api/suporte/tickets/${id}/partner-costs`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partner_id: fd.get("partner_id"), description: fd.get("description"), amount: fd.get("amount") }),
    });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return; }
    toast.success("Custo lançado."); (e.target as HTMLFormElement).reset(); carregar();
  }

  async function aprovar(type: "expenses" | "partner-costs", itemId: number, status: string) {
    const data = await apiFetch(`/api/suporte/tickets/${id}/${type}/${itemId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }),
    });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return; }
    toast.success("Status atualizado."); carregar();
  }

  const partsTotal = parts.reduce((s, p) => s + p.quantity * Number(p.unit_price), 0);
  const expensesTotal = expenses.filter(e => e.status === "aprovado").reduce((s, e) => s + Number(e.amount), 0);
  const partnersTotal = partnerCosts.filter(p => p.status === "aprovado").reduce((s, p) => s + Number(p.amount), 0);
  const totalCost = partsTotal + expensesTotal + partnersTotal;

  const histEvents = events.filter(e => e.event_type !== "comentario");
  const chatEvents = events.filter(e => e.event_type === "comentario");

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/suporte/kanban"><ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao Kanban</Link>
        </Button>
      </div>

      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div>
          <p className="font-mono text-sm text-muted-foreground">{ticket.public_code}</p>
          <h1 className="text-3xl font-bold">{ticket.customer_name}</h1>
          <p className="text-muted-foreground">{ticket.product_pn} — {ticket.product_description}</p>
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <Badge variant="secondary">{STAGE_LABEL[ticket.stage]}</Badge>
            <Badge variant={ticket.priority === "critica" || ticket.priority === "alta" ? "destructive" : "outline"}>
              {ticket.priority}
            </Badge>
            <span className="text-xs text-muted-foreground">{daysSince(ticket.created_at)} dias em aberto</span>
            {!ticket.assignee_id && (
              <Badge variant="destructive"><AlertCircle className="mr-1 h-3 w-3" /> Sem responsável</Badge>
            )}
          </div>
        </div>
        {!isBasico && !isMatriz && (
          <div className="flex gap-2">
            {activeSession ? (
              <Button onClick={toggleSession} variant="destructive">
                <Square className="mr-2 h-4 w-4" /> Parar atendimento
              </Button>
            ) : (
              <Button onClick={toggleSession}>
                <Play className="mr-2 h-4 w-4" /> Iniciar atendimento
              </Button>
            )}
          </div>
        )}
      </div>

      {!isBasico && !isMatriz && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="p-4 shadow-sm">
            <Label className="text-xs">Etapa</Label>
            {canEdit ? (
              <Select value={ticket.stage} onValueChange={(v) => changeStage(v as Stage)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STAGES.map((s) => <SelectItem key={s} value={s}>{STAGE_LABEL[s]}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <div className="mt-1 space-y-1.5">
                <p className="text-sm font-medium">{STAGE_LABEL[ticket.stage]}</p>
                {ticket.stage !== "fechado" && (
                  <Button size="sm" variant="outline" className="w-full text-xs" onClick={avancarEtapa}>
                    Avançar para {STAGE_LABEL[STAGES[STAGES.indexOf(ticket.stage) + 1] as Stage] ?? "…"}
                  </Button>
                )}
              </div>
            )}
          </Card>
          <Card className="p-4 shadow-sm">
            <Label className="text-xs">Responsável</Label>
            {canEdit ? (
              <Select
                value={ticket.assignee_id ? String(ticket.assignee_id) : "none"}
                onValueChange={(v) => patch({ assignee_id: v === "none" ? null : v })}
              >
                <SelectTrigger className="mt-1"><SelectValue placeholder="Atribuir..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem responsável</SelectItem>
                  {staff.map((s) => <SelectItem key={s.id_user} value={String(s.id_user)}>{s.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <p className="mt-1 text-sm font-medium">{ticket.assignee_nome ?? <span className="text-muted-foreground">Não atribuído</span>}</p>
            )}
          </Card>
          <Card className="p-4 shadow-sm">
            <Label className="text-xs">Custo total acumulado</Label>
            <p className="text-2xl font-bold mt-1 text-primary">{formatBRL(totalCost)}</p>
            <p className="text-xs text-muted-foreground">peças + parceiros + logística/viagem</p>
          </Card>
        </div>
      )}

      {isBasico && (
        <PainelAtendimento
          histEvents={histEvents}
          chatEvents={chatEvents}
          readOnly
          citando={null}
          comment=""
          onCommentChange={() => {}}
          onSend={() => {}}
          onCitar={() => {}}
          onCancelCitar={() => {}}
          onVerResposta={setRespostaModal}
          commentInputRef={commentInputRef}
          chatBottomRef={chatBottomRef}
          currentUserId={userId}
        />
      )}

      {!isBasico && <Tabs value={tabAtiva} onValueChange={setTabAtiva}>
        <TabsList>
          {!isMatriz && (
            <TabsTrigger value="atividades" className="gap-1.5">
              <ListChecks className="h-3.5 w-3.5" /> Atividades
            </TabsTrigger>
          )}
          <TabsTrigger value="atendimento">Atendimento</TabsTrigger>
          <TabsTrigger value="dados">Dados do ticket</TabsTrigger>
          {!isMatriz && (
            <TabsTrigger value="custos">Custos ({formatBRL(totalCost)})</TabsTrigger>
          )}
        </TabsList>

        {!isMatriz && (
          <TabsContent value="atividades" className="mt-4">
            <Card className="p-4 shadow-sm">
              <AtividadesPanel
                ticketId={ticket.id}
                stage={ticket.stage}
                emGarantia={!!ticket.em_garantia}
                assigneeId={ticket.assignee_id}
                canEdit={canEdit}
                onStageChanged={carregar}
                onGarantiaChanged={(val) => setTicket((prev) => prev ? { ...prev, em_garantia: val } : prev)}
              />
            </Card>
          </TabsContent>
        )}

        <TabsContent value="atendimento" className="mt-4">
          <PainelAtendimento
            histEvents={histEvents}
            chatEvents={chatEvents}
            citando={citando}
            comment={comment}
            onCommentChange={setComment}
            onSend={addComment}
            onCitar={citar}
            onCancelCitar={() => setCitando(null)}
            onVerResposta={setRespostaModal}
            commentInputRef={commentInputRef}
            chatBottomRef={chatBottomRef}
            currentUserId={userId}
          />
        </TabsContent>

        <TabsContent value="dados">
          <div className="space-y-4 mt-4">
            <Card className="p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-sm">Informações do ticket</h3>
                {canEdit && !editMode && (
                  <Button variant="outline" size="sm" className="gap-1.5" onClick={openEdit}>
                    <Pencil className="h-3.5 w-3.5" /> Editar dados
                  </Button>
                )}
                {editMode && (
                  <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => setEditMode(false)}>
                    <X className="h-3.5 w-3.5" /> Cancelar
                  </Button>
                )}
              </div>

              {editMode ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div><Label className="text-xs">Nome / Razão Social</Label>
                      <Input className="mt-1" value={draft.customer_name ?? ""} onChange={(e) => setDraft(d => ({ ...d, customer_name: e.target.value }))} /></div>
                    <div><Label className="text-xs">CPF / CNPJ</Label>
                      <Input className="mt-1" value={draft.customer_document ?? ""} onChange={(e) => setDraft(d => ({ ...d, customer_document: e.target.value }))} /></div>
                    <div><Label className="text-xs">E-mail</Label>
                      <Input className="mt-1" type="email" value={draft.customer_email ?? ""} onChange={(e) => setDraft(d => ({ ...d, customer_email: e.target.value }))} /></div>
                    <div><Label className="text-xs">Telefone</Label>
                      <Input className="mt-1" value={draft.customer_phone ?? ""} onChange={(e) => setDraft(d => ({ ...d, customer_phone: e.target.value }))} /></div>
                    <div className="md:col-span-2"><Label className="text-xs">Endereço do cliente</Label>
                      <Input className="mt-1" value={draft.customer_address ?? ""} onChange={(e) => setDraft(d => ({ ...d, customer_address: e.target.value }))} /></div>
                    <div><Label className="text-xs">PN do produto</Label>
                      <Input className="mt-1" value={draft.product_pn ?? ""} onChange={(e) => setDraft(d => ({ ...d, product_pn: e.target.value }))} /></div>
                    <div><Label className="text-xs">Descrição do produto</Label>
                      <Input className="mt-1" value={draft.product_description ?? ""} onChange={(e) => setDraft(d => ({ ...d, product_description: e.target.value }))} /></div>
                    <div className="md:col-span-2"><Label className="text-xs">Endereço de instalação</Label>
                      <Input className="mt-1" value={draft.install_address ?? ""} onChange={(e) => setDraft(d => ({ ...d, install_address: e.target.value }))} /></div>
                    <div><Label className="text-xs">ID do carregador</Label>
                      <Input className="mt-1" value={draft.charger_id ?? ""} onChange={(e) => setDraft(d => ({ ...d, charger_id: e.target.value }))} placeholder="Identificador do carregador" /></div>
                    <div><Label className="text-xs">Tipo de problema</Label>
                      <Select value={draft.problem_type ?? ""} onValueChange={(v) => setDraft(d => ({ ...d, problem_type: v }))}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(PROBLEM_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                        </SelectContent>
                      </Select></div>
                    <div><Label className="text-xs">Prioridade</Label>
                      <Select value={draft.priority ?? ""} onValueChange={(v) => setDraft(d => ({ ...d, priority: v }))}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="baixa">Baixa</SelectItem>
                          <SelectItem value="media">Média</SelectItem>
                          <SelectItem value="alta">Alta</SelectItem>
                          <SelectItem value="critica">Crítica</SelectItem>
                        </SelectContent>
                      </Select></div>
                    <div className="md:col-span-2"><Label className="text-xs">Descrição do problema</Label>
                      <Textarea className="mt-1" rows={4} value={draft.problem_description ?? ""} onChange={(e) => setDraft(d => ({ ...d, problem_description: e.target.value }))} /></div>
                  </div>
                  <div className="flex justify-end">
                    <Button onClick={saveEdits}>Salvar alterações</Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 text-sm">
                  <p><strong>CPF/CNPJ:</strong> {ticket.customer_document}</p>
                  <p><strong>E-mail:</strong> {ticket.customer_email ?? "—"} · <strong>Telefone:</strong> {ticket.customer_phone ?? "—"}</p>
                  <p><strong>Endereço:</strong> {ticket.customer_address}</p>
                  <p><strong>Local de instalação:</strong> {ticket.install_address}</p>
                  <p><strong>Compra:</strong> {formatDate(ticket.purchase_date)} · <strong>NF:</strong> {ticket.invoice_number ?? "—"} · <strong>ID do carregador:</strong> {ticket.charger_id ?? "—"}</p>
                  <p><strong>Tipo de problema:</strong> {PROBLEM_LABELS[ticket.problem_type] ?? ticket.problem_type}</p>
                  <div><strong>Descrição:</strong><p className="mt-1 whitespace-pre-wrap">{ticket.problem_description}</p></div>
                </div>
              )}
            </Card>

            {attachments.length > 0 && (
              <Card className="p-6 shadow-sm">
                <h3 className="font-semibold mb-4">Mídias e documentos ({attachments.length})</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {attachments.map((att) => (
                    <AttachmentCard key={att.id} att={att} />
                  ))}
                </div>
              </Card>
            )}
          </div>
        </TabsContent>

        {!isMatriz && <TabsContent value="custos" className="space-y-4 mt-4">
          <Card className="p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">Spare parts utilizadas — {formatBRL(partsTotal)}</h3>
              <Dialog>
                <DialogTrigger asChild>
                  <Button size="sm"><Plus className="mr-1 h-3 w-3" /> Lançar peça</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Consumir spare part</DialogTitle></DialogHeader>
                  <form onSubmit={addPart} className="space-y-3">
                    <div>
                      <Label>Peça</Label>
                      <Select name="spare_part_id" required>
                        <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                        <SelectContent>
                          {spareParts.map((s) => (
                            <SelectItem key={s.id} value={String(s.id)}>
                              {s.pn} — {s.description} (estoque: {s.stock_qty})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Quantidade</Label><Input name="quantity" type="number" min={1} defaultValue={1} required /></div>
                    <Button type="submit" className="w-full">Lançar</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
            <ul className="text-sm space-y-1">
              {parts.map((p) => (
                <li key={p.id} className="flex justify-between border-b py-1">
                  <span>{p.pn} × {p.quantity}</span>
                  <span>{formatBRL(p.quantity * Number(p.unit_price))}</span>
                </li>
              ))}
              {parts.length === 0 && <li className="text-muted-foreground">Nenhuma peça lançada.</li>}
            </ul>
          </Card>

          <Card className="p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">Parceiros — {formatBRL(partnersTotal)}</h3>
              <Dialog>
                <DialogTrigger asChild>
                  <Button size="sm"><Plus className="mr-1 h-3 w-3" /> Acionar parceiro</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Acionar parceiro local</DialogTitle></DialogHeader>
                  <form onSubmit={addPartnerCost} className="space-y-3">
                    <div>
                      <Label>Parceiro</Label>
                      <Select name="partner_id" required>
                        <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                        <SelectContent>
                          {partners.map((p) => (
                            <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Descrição do serviço</Label><Input name="description" required /></div>
                    <div><Label>Valor do orçamento</Label><Input name="amount" type="number" step="0.01" required /></div>
                    <Button type="submit" className="w-full">Lançar (pendente de aprovação)</Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
            <ul className="text-sm space-y-1">
              {partnerCosts.map((p) => (
                <li key={p.id} className="flex justify-between border-b py-1">
                  <span className="flex items-center gap-1">
                    {p.partner_name} — {p.description}
                    <Badge variant="outline" className="ml-1 text-[10px]">{p.status}</Badge>
                  </span>
                  <div className="flex items-center gap-2">
                    <span>{formatBRL(Number(p.amount))}</span>
                    {isAdmin && p.status === "pendente" && (
                      <>
                        <Button size="sm" variant="outline" className="h-6 text-xs" onClick={() => aprovar("partner-costs", p.id, "aprovado")}>✓</Button>
                        <Button size="sm" variant="outline" className="h-6 text-xs" onClick={() => aprovar("partner-costs", p.id, "rejeitado")}>✗</Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
              {partnerCosts.length === 0 && <li className="text-muted-foreground">Nenhum custo de parceiro.</li>}
            </ul>
          </Card>

          <Card className="p-4 shadow-sm">
            <h3 className="font-semibold mb-3">Logística e viagem — {formatBRL(expensesTotal)}</h3>
            <form onSubmit={addExpense} className="grid gap-2 md:grid-cols-5 mb-3">
              <Select name="category" defaultValue="frete_peca">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(EXPENSE_CATEGORIES).map(([v, l]) => (
                    <SelectItem key={v} value={v}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input name="description" placeholder="Descrição" required />
              <Input name="amount" type="number" step="0.01" placeholder="Valor" required />
              <Input name="expense_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required />
              <Button type="submit" size="sm">Lançar</Button>
            </form>
            <ul className="text-sm space-y-1">
              {expenses.map((e) => (
                <li key={e.id} className="flex justify-between border-b py-1">
                  <span className="flex items-center gap-1">
                    {EXPENSE_CATEGORIES[e.category] ?? e.category} — {e.description}
                    <Badge variant="outline" className="ml-1 text-[10px]">{e.status}</Badge>
                  </span>
                  <div className="flex items-center gap-2">
                    <span>{formatBRL(Number(e.amount))}</span>
                    {isAdmin && e.status === "pendente" && (
                      <>
                        <Button size="sm" variant="outline" className="h-6 text-xs" onClick={() => aprovar("expenses", e.id, "aprovado")}>✓</Button>
                        <Button size="sm" variant="outline" className="h-6 text-xs" onClick={() => aprovar("expenses", e.id, "rejeitado")}>✗</Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
              {expenses.length === 0 && <li className="text-muted-foreground">Nenhuma despesa lançada.</li>}
            </ul>
          </Card>
        </TabsContent>}
      </Tabs>}

      <Dialog open={!!respostaModal} onOpenChange={(v) => { if (!v) setRespostaModal(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Resposta da atividade</DialogTitle></DialogHeader>
          {respostaModal && <RespostaAtividadeContent tipo={respostaModal.tipo} resposta={respostaModal.resposta} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Painel de Atendimento ────────────────────────────────────────────────────

type PainelProps = {
  histEvents: Event[];
  chatEvents: Event[];
  readOnly?: boolean;
  citando: Event | null;
  comment: string;
  onCommentChange: (v: string) => void;
  onSend: () => void;
  onCitar: (e: Event) => void;
  onCancelCitar: () => void;
  onVerResposta: (m: EventMetadata) => void;
  commentInputRef: React.RefObject<HTMLTextAreaElement>;
  chatBottomRef: React.RefObject<HTMLDivElement>;
  currentUserId?: number | null;
};

function PainelAtendimento({
  histEvents, chatEvents, readOnly = false,
  citando, comment, onCommentChange, onSend, onCitar, onCancelCitar,
  onVerResposta, commentInputRef, chatBottomRef, currentUserId,
}: PainelProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[2fr_3fr] gap-4 h-[580px]">
      {/* Histórico */}
      <Card className="p-4 flex flex-col h-full overflow-hidden">
        <h3 className="font-semibold text-sm mb-3 shrink-0 flex items-center gap-2">
          Histórico
          <span className="ml-1 text-xs font-normal text-muted-foreground">({histEvents.length})</span>
        </h3>
        <div className="flex-1 overflow-y-auto min-h-0 space-y-2 pr-1">
          <HistoricoList
            events={histEvents}
            onCitar={readOnly ? undefined : onCitar}
            onVerResposta={onVerResposta}
          />
        </div>
      </Card>

      {/* Chat */}
      <Card className="p-4 flex flex-col h-full overflow-hidden">
        <h3 className="font-semibold text-sm mb-3 shrink-0 flex items-center gap-2">
          Comentários
          <span className="ml-1 text-xs font-normal text-muted-foreground">({chatEvents.length})</span>
        </h3>
        <div className="flex-1 overflow-y-auto min-h-0 space-y-3 pr-1">
          <ChatList events={chatEvents} onCitar={readOnly ? undefined : onCitar} currentUserId={currentUserId} />
          <div ref={chatBottomRef} />
        </div>
        {!readOnly && (
          <div className="shrink-0 border-t pt-3 space-y-2 mt-2">
            {citando && (
              <div className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2">
                <CornerUpLeft className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {citando.user_nome ?? citando.event_type.replace(/_/g, " ")}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {citando.content ?? citando.event_type.replace(/_/g, " ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCancelCitar}
                  className="shrink-0 rounded-full p-0.5 hover:bg-accent transition-colors"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
            <Textarea
              ref={commentInputRef}
              value={comment}
              onChange={(e) => onCommentChange(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) onSend(); }}
              rows={3}
              placeholder="Escreva um comentário… (Ctrl+Enter para enviar)"
              className="resize-none"
            />
            <div className="flex justify-end">
              <Button onClick={onSend} size="sm" disabled={!comment.trim()}>
                Enviar
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

// ─── Listas ───────────────────────────────────────────────────────────────────

function parseMetadata(raw: EventMetadata | null | undefined): EventMetadata | null {
  if (raw == null) return null;
  if (typeof raw === "string") {
    try { return JSON.parse(raw as unknown as string); } catch { return null; }
  }
  return raw;
}

function formatarRespostaAtividade(tipo: string | undefined, resposta: Record<string, unknown> | null | undefined): string | null {
  if (!resposta || (resposta as { auto?: boolean }).auto) return null;
  if (tipo === "definir_proprietario" || tipo === "campos_obrigatorios") return null;
  if (resposta.confirmado) return "Confirmado";
  if (resposta.texto && typeof resposta.texto === "string") return resposta.texto;
  if (resposta.resposta === "sim") return `Sim${resposta.motivo ? ` — ${resposta.motivo}` : ""}`;
  if (resposta.resposta === "nao") return `Não${resposta.motivo ? ` — ${resposta.motivo}` : ""}`;
  if (resposta.encaminhado === "sim") return "Encaminhado: Sim";
  if (resposta.encaminhado === "nao") return "Encaminhado: Não";
  if (resposta.valor !== undefined) return String(resposta.valor);
  if (resposta.data && typeof resposta.data === "string") return `Data: ${formatDate(resposta.data)}`;
  if (Array.isArray(resposta.selecionados)) return (resposta.selecionados as string[]).join(", ");
  if (Array.isArray(resposta.arquivos) && (resposta.arquivos as unknown[]).length > 0)
    return `${(resposta.arquivos as unknown[]).length} arquivo(s) anexado(s)`;
  return null;
}

type ArquivoResposta = { name: string; path: string; mime: string; size: number };

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function RespostaAtividadeContent({ tipo, resposta }: { tipo?: string; resposta?: Record<string, unknown> | null }) {
  if (!resposta) return <p className="text-sm text-muted-foreground mt-2">Sem resposta registrada.</p>;

  const texto = typeof resposta.texto === "string" && resposta.texto ? resposta.texto : null;
  const arquivos: ArquivoResposta[] = Array.isArray(resposta.arquivos)
    ? (resposta.arquivos as ArquivoResposta[])
    : [];

  if (texto || arquivos.length > 0) {
    return (
      <div className="space-y-3 mt-2">
        {texto && <p className="text-sm whitespace-pre-wrap">{texto}</p>}
        {arquivos.length > 0 && (
          <div className="space-y-2">
            {arquivos.map((f, i) => {
              const isImage = f.mime?.startsWith("image/");
              const isVideo = f.mime?.startsWith("video/");
              const Icon = isImage ? Image : isVideo ? Film : FileText;
              const API = import.meta.env.VITE_API_URL ?? "";
              const href = f.path.startsWith("http") ? f.path : `${API}${f.path}`;
              return (
                <a key={i} href={href} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-lg border p-2.5 text-sm hover:bg-muted transition-colors">
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className="text-xs text-muted-foreground shrink-0">{formatBytes(f.size)}</span>
                  <Download className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </a>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const str = formatarRespostaAtividade(tipo, resposta);
  return <p className="text-sm whitespace-pre-wrap mt-2">{str ?? "Sem resposta registrada."}</p>;
}

function HistoricoList({
  events,
  onCitar,
  onVerResposta,
}: {
  events: Event[];
  onCitar?: (e: Event) => void;
  onVerResposta: (m: EventMetadata) => void;
}) {
  if (events.length === 0) {
    return <p className="text-xs text-muted-foreground">Nenhum evento ainda.</p>;
  }
  return (
    <div className="space-y-3">
      {events.map((e) => {
        const meta = parseMetadata(e.metadata);
        const temResposta =
          e.event_type === "atividade_concluida" &&
          meta?.resposta != null &&
          formatarRespostaAtividade(meta.tipo, meta.resposta as Record<string, unknown>) !== null;
        return (
          <div key={e.id} className="group border-l-2 border-primary/30 pl-3">
            <p className="text-[11px] text-muted-foreground">
              {formatDateTime(e.created_at)}
              {e.user_nome ? ` · ${e.user_nome}` : ""}
            </p>
            <p className="text-xs font-medium mt-0.5 capitalize">
              {e.event_type.replace(/_/g, " ")}
            </p>
            {e.content && (
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{e.content}</p>
            )}
            <div className="flex items-center gap-3 mt-1">
              {temResposta && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  onClick={() => onVerResposta(meta!)}
                >
                  <Eye className="h-3 w-3" /> Ver resposta
                </button>
              )}
              {onCitar && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => onCitar(e)}
                >
                  <CornerUpLeft className="h-3 w-3" /> Citar
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ChatList({
  events,
  onCitar,
  currentUserId,
}: {
  events: Event[];
  onCitar?: (e: Event) => void;
  currentUserId?: number | null;
}) {
  if (events.length === 0) {
    return (
      <p className="text-xs text-muted-foreground text-center py-6">
        Nenhum comentário ainda.
      </p>
    );
  }

  function initials(nome: string | null) {
    if (!nome) return "?";
    return nome.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase();
  }

  return (
    <div className="space-y-4 px-1">
      {events.map((e) => {
        const meta = parseMetadata(e.metadata);
        const isMe = currentUserId != null && e.user_id === currentUserId;

        const levelBorder =
          meta?.nivel === "matriz" ? "border-l-red-500"
          : meta?.nivel === "comum" ? "border-l-green-500"
          : "border-l-blue-400";

        if (isMe) {
          return (
            <div key={e.id} className="group flex flex-col items-end">
              <div className="max-w-[82%]">
                <div className="rounded-2xl rounded-tr-none bg-primary px-3.5 py-2.5 text-primary-foreground shadow-sm">
                  {meta?.citando && (
                    <div className="mb-2 rounded-lg bg-primary-foreground/15 border-l-2 border-primary-foreground/40 px-2.5 py-1.5">
                      <p className="text-[11px] font-semibold text-primary-foreground/70 truncate">
                        {meta.citando.user_nome ?? meta.citando.event_type.replace(/_/g, " ")}
                      </p>
                      <p className="text-[11px] text-primary-foreground/60 line-clamp-2">
                        {meta.citando.content ?? meta.citando.event_type.replace(/_/g, " ")}
                      </p>
                    </div>
                  )}
                  <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{e.content}</p>
                </div>
                <div className="flex items-center justify-end gap-2 mt-1 pr-1">
                  <p className="text-[10px] text-muted-foreground">{formatDateTime(e.created_at)}</p>
                  {onCitar && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => onCitar(e)}
                    >
                      <CornerUpLeft className="h-3 w-3" /> Citar
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        }

        return (
          <div key={e.id} className="group flex items-start gap-2">
            <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-[11px] font-bold text-muted-foreground shrink-0 mt-1 select-none">
              {initials(e.user_nome)}
            </div>
            <div className="max-w-[82%]">
              <p className="text-[11px] font-semibold text-muted-foreground mb-1 pl-1">{e.user_nome ?? "Sistema"}</p>
              <div className={`rounded-2xl rounded-tl-none bg-card border border-border border-l-4 ${levelBorder} px-3.5 py-2.5 shadow-sm`}>
                {meta?.citando && (
                  <div className="mb-2 rounded-lg bg-muted border-l-2 border-muted-foreground/30 px-2.5 py-1.5">
                    <p className="text-[11px] font-semibold text-muted-foreground truncate">
                      {meta.citando.user_nome ?? meta.citando.event_type.replace(/_/g, " ")}
                    </p>
                    <p className="text-[11px] text-muted-foreground line-clamp-2">
                      {meta.citando.content ?? meta.citando.event_type.replace(/_/g, " ")}
                    </p>
                  </div>
                )}
                <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{e.content}</p>
              </div>
              <div className="flex items-center gap-2 mt-1 pl-1">
                <p className="text-[10px] text-muted-foreground">{formatDateTime(e.created_at)}</p>
                {onCitar && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-primary opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => onCitar(e)}
                  >
                    <CornerUpLeft className="h-3 w-3" /> Citar
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AttachmentCard({ att }: { att: Attachment }) {
  const isImage = att.mime_type?.startsWith("image/");
  const isVideo = att.mime_type?.startsWith("video/");
  const Icon = isImage ? Image : isVideo ? Film : FileText;

  async function abrir() {
    const token = localStorage.getItem("token");
    const res = await fetch(`/api/suporte/attachments/${att.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    window.open(URL.createObjectURL(blob), "_blank");
  }

  return (
    <button
      type="button"
      onClick={abrir}
      title={att.file_name}
      className="group flex flex-col items-center gap-2 rounded-lg border bg-muted/30 p-3 text-center text-xs hover:bg-muted/60 transition-colors w-full"
    >
      <div className="relative flex h-14 w-14 items-center justify-center rounded-md bg-background">
        <Icon className="h-7 w-7 text-muted-foreground group-hover:text-primary transition-colors" />
        <Download className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
      <span className="line-clamp-2 break-all leading-tight text-muted-foreground group-hover:text-foreground">
        {att.file_name}
      </span>
    </button>
  );
}
