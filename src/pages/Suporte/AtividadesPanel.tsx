import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import {
  CheckCircle2, Circle, ChevronRight, Upload, ShoppingCart, Plus, Trash2,
  AlertTriangle, Loader2, FileText, X, ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { STAGES, STAGE_LABEL, formatBRL, type Stage } from "./suporte-constants";

// ─── Types ───────────────────────────────────────────────────────────────────

type Atividade = {
  id: number;
  ordem: number;
  label: string;
  tipo: string;
  config: Record<string, unknown> | null;
  obrigatoria: boolean;
  concluida: boolean;
  resposta: Record<string, unknown> | null;
  concluido_por: number | null;
  concluido_em: string | null;
};

type SparePart = {
  id: number;
  pn: string;
  description: string;
  stock_qty: number;
  unit_price: number;
  cost_price: number;
};

type OrcItem = {
  spare_part_id: number | null;
  descricao: string;
  quantidade: number;
  unit_price: number;
  cost_price: number;
};

type Props = {
  ticketId: number;
  stage: Stage;
  emGarantia: boolean;
  assigneeId: number | null;
  canEdit: boolean;
  onStageChanged: () => void;
  onGarantiaChanged: (val: boolean) => void;
};

// ─── Componente principal ─────────────────────────────────────────────────────

export default function AtividadesPanel({
  ticketId, stage, emGarantia, assigneeId, canEdit, onStageChanged, onGarantiaChanged,
}: Props) {
  const [atividades, setAtividades] = useState<Atividade[]>([]);
  const [loading, setLoading] = useState(true);
  const [avancando, setAvancando] = useState(false);
  const [modalAberto, setModalAberto] = useState<number | null>(null);

  const carregarAtividades = async () => {
    setLoading(true);
    const data = await apiFetch(`/api/suporte/tickets/${ticketId}/atividades`);
    if (data?.ok) setAtividades(data.atividades ?? []);
    setLoading(false);
  };

  useEffect(() => { carregarAtividades(); }, [ticketId, stage]);

  // Auto-completa 'definir_proprietario' se já há um responsável definido
  useEffect(() => {
    if (!assigneeId || atividades.length === 0) return;
    const dp = atividades.find((a) => a.tipo === "definir_proprietario" && !a.concluida);
    if (dp) salvarResposta(dp.id, { assignee_id: assigneeId }, true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atividades, assigneeId]);

  const concluidas = atividades.filter((a) => a.concluida).length;
  const obrigatoriasTotal = atividades.filter((a) => a.obrigatoria).length;
  const obrigatoriasConcluidas = atividades.filter((a) => a.obrigatoria && a.concluida).length;
  const podeAvancar = obrigatoriasTotal === obrigatoriasConcluidas;

  const proximaEtapa = STAGES[STAGES.indexOf(stage) + 1] as Stage | undefined;

  async function avancarEtapa() {
    if (!proximaEtapa) return;
    setAvancando(true);
    const data = await apiFetch(`/api/suporte/tickets/${ticketId}/avancar-etapa`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage: proximaEtapa }),
    });
    setAvancando(false);
    if (!data?.ok) {
      if (data?.pendentes?.length) {
        toast.error(`Atividades pendentes: ${data.pendentes.join(", ")}`);
      } else {
        toast.error(data?.error ?? "Erro ao avançar etapa.");
      }
      return;
    }
    toast.success(`Ticket movido para ${STAGE_LABEL[proximaEtapa]}.`);
    onStageChanged();
  }

  async function salvarResposta(atividadeId: number, resposta: unknown, concluida = true) {
    const data = await apiFetch(`/api/suporte/tickets/${ticketId}/atividades/${atividadeId}/responder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resposta, concluida }),
    });
    if (!data?.ok) { toast.error(data?.error ?? "Erro."); return false; }
    await carregarAtividades();
    return true;
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando atividades…
      </div>
    );
  }

  if (atividades.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        Nenhuma atividade definida para esta etapa.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Progresso */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{concluidas}/{atividades.length} atividades concluídas</span>
          {!podeAvancar && <span className="text-warning">⚠ {obrigatoriasTotal - obrigatoriasConcluidas} obrigatórias pendentes</span>}
        </div>
        <Progress value={atividades.length > 0 ? (concluidas / atividades.length) * 100 : 0} className="h-1.5" />
      </div>

      {/* Lista de atividades */}
      {atividades.map((ativ) => (
        <AtividadeRow
          key={ativ.id}
          ativ={ativ}
          ticketId={ticketId}
          emGarantia={emGarantia}
          canEdit={canEdit}
          assigneeId={assigneeId}
          modalAberto={modalAberto === ativ.id}
          onOpenModal={() => setModalAberto(ativ.id)}
          onCloseModal={() => setModalAberto(null)}
          onSalvar={salvarResposta}
          onGarantiaChanged={onGarantiaChanged}
          onRecarregar={carregarAtividades}
        />
      ))}

      {/* Botão avançar etapa */}
      {proximaEtapa && stage !== "fechado" && (
        <div className="pt-2">
          <Button
            className="w-full"
            disabled={!podeAvancar || avancando}
            onClick={avancarEtapa}
          >
            {avancando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-2 h-4 w-4" />}
            Avançar para {STAGE_LABEL[proximaEtapa]}
          </Button>
          {!podeAvancar && (
            <p className="mt-1 text-center text-xs text-muted-foreground">
              Complete todas as atividades obrigatórias para avançar.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── AtividadeRow ─────────────────────────────────────────────────────────────

type RowProps = {
  ativ: Atividade;
  ticketId: number;
  emGarantia: boolean;
  canEdit: boolean;
  assigneeId: number | null;
  modalAberto: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
  onSalvar: (id: number, resposta: unknown, concluida?: boolean) => Promise<boolean>;
  onGarantiaChanged: (val: boolean) => void;
  onRecarregar: () => void;
};

function AtividadeRow({ ativ, ticketId, emGarantia, canEdit, assigneeId, modalAberto, onOpenModal, onCloseModal, onSalvar, onGarantiaChanged, onRecarregar }: RowProps) {
  const restrito = ativ.config?.restrito_adm && !canEdit;

  return (
    <div className={`flex items-start gap-3 rounded-lg border p-3 transition-colors ${ativ.concluida ? "border-success/30 bg-success/5" : "border-border bg-card"}`}>
      <div className="mt-0.5 shrink-0">
        {ativ.concluida
          ? (
            <button
              type="button"
              title="Clique para desmarcar"
              className={canEdit && !restrito ? "cursor-pointer hover:opacity-60 transition-opacity" : "cursor-default"}
              onClick={() => { if (canEdit && !restrito) onSalvar(ativ.id, ativ.resposta, false); }}
            >
              <CheckCircle2 className="h-5 w-5 text-success" />
            </button>
          )
          : <Circle className="h-5 w-5 text-muted-foreground" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className={`text-sm font-medium ${ativ.concluida ? "line-through text-muted-foreground" : ""}`}>{ativ.label}</p>
          {ativ.obrigatoria && !ativ.concluida && <Badge variant="outline" className="text-[10px] px-1 py-0 h-4">Obrigatória</Badge>}
          {restrito && !ativ.concluida && <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4">Adm. Pós-vendas</Badge>}
        </div>

        {!ativ.concluida && !restrito && (
          <AtividadeAction
            ativ={ativ}
            ticketId={ticketId}
            emGarantia={emGarantia}
            canEdit={canEdit}
            assigneeId={assigneeId}
            modalAberto={modalAberto}
            onOpenModal={onOpenModal}
            onCloseModal={onCloseModal}
            onSalvar={onSalvar}
            onGarantiaChanged={onGarantiaChanged}
            onRecarregar={onRecarregar}
          />
        )}

        {ativ.concluida && ativ.concluido_em && (
          <p className="text-xs text-muted-foreground mt-0.5">
            Concluída em {new Date(ativ.concluido_em).toLocaleString("pt-BR")}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── AtividadeAction (switch por tipo) ───────────────────────────────────────

type ActionProps = Omit<RowProps, "modalAberto" | "onOpenModal" | "onCloseModal"> & {
  modalAberto: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
};

function GarantiaAction({ ativ, ticketId, emGarantia, onSalvar, onGarantiaChanged }: {
  ativ: Atividade;
  ticketId: number;
  emGarantia: boolean;
  onSalvar: ActionProps["onSalvar"];
  onGarantiaChanged: ActionProps["onGarantiaChanged"];
}) {
  const [selecionado, setSelecionado] = useState<"em" | "fora" | null>(
    emGarantia ? "em" : null
  );
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function confirmar() {
    const val = selecionado === "em";

    if (val) {
      const files = fileRef.current?.files;
      if (!files || files.length === 0) {
        toast.error("Anexe a nota fiscal para confirmar garantia.");
        return;
      }
      setUploading(true);
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const upload = await apiFetch(`/api/suporte/tickets/${ticketId}/atividades/${ativ.id}/upload`, { method: "POST", body: fd });
      setUploading(false);
      if (!upload?.ok) { toast.error("Erro no upload da nota fiscal."); return; }

      const patch = await apiFetch(`/api/suporte/tickets/${ticketId}/garantia`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ em_garantia: true }),
      });
      if (!patch?.ok) { toast.error("Erro ao salvar."); return; }
      onGarantiaChanged(true);
      await onSalvar(ativ.id, { em_garantia: true, arquivos: upload.arquivos ?? [] }, true);
    } else {
      const patch = await apiFetch(`/api/suporte/tickets/${ticketId}/garantia`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ em_garantia: false }),
      });
      if (!patch?.ok) { toast.error("Erro ao salvar."); return; }
      onGarantiaChanged(false);
      await onSalvar(ativ.id, { em_garantia: false }, true);
    }
  }

  return (
    <div className="mt-2 space-y-3">
      <div className="space-y-2">
        {(["em", "fora"] as const).map((opcao) => (
          <label key={opcao} className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name={`garantia-${ativ.id}`}
              checked={selecionado === opcao}
              onChange={() => setSelecionado(opcao)}
              className="accent-primary"
            />
            <span className="text-sm">{opcao === "em" ? "Em garantia" : "Fora de garantia"}</span>
          </label>
        ))}
      </div>

      {selecionado === "em" && (
        <div className="space-y-1">
          <Label className="text-xs">Nota fiscal — obrigatória <span className="text-destructive">*</span></Label>
          <Input ref={fileRef} type="file" accept=".pdf,.xml,image/*" className="text-xs" />
        </div>
      )}

      {selecionado !== null && (
        <Button size="sm" disabled={uploading} onClick={confirmar}>
          {uploading && <Loader2 className="mr-2 h-3 w-3 animate-spin" />}
          Confirmar
        </Button>
      )}
    </div>
  );
}

function AtividadeAction({ ativ, ticketId, emGarantia, canEdit, assigneeId, modalAberto, onOpenModal, onCloseModal, onSalvar, onGarantiaChanged, onRecarregar }: ActionProps) {
  switch (ativ.tipo) {

    case "toggle_garantia":
      return <GarantiaAction ativ={ativ} ticketId={ticketId} emGarantia={emGarantia} onSalvar={onSalvar} onGarantiaChanged={onGarantiaChanged} />;

    case "campos_obrigatorios":
      return <CamposObrigatoriosAction ativ={ativ} ticketId={ticketId} onSalvar={onSalvar} />;

    case "definir_proprietario":
      return assigneeId
        ? <BotaoSimples label="Proprietário definido ✓" onClick={() => onSalvar(ativ.id, { assignee_id: assigneeId }, true)} />
        : <p className="mt-1 text-xs text-muted-foreground">Atribua um responsável ao ticket para concluir esta atividade.</p>;

    case "sim_nao":
      return <SimNaoAction ativ={ativ} onSalvar={onSalvar} />;

    case "sim_nao_motivo":
      return <SimNaoMotivoAction ativ={ativ} modalAberto={modalAberto} onOpenModal={onOpenModal} onCloseModal={onCloseModal} onSalvar={onSalvar} />;

    case "encaminhado_sim_nao":
      return <SimNaoAction ativ={ativ} onSalvar={onSalvar} labelSim="Encaminhado" labelNao="Ainda não" />;

    case "checkbox_duplo":
      return <CheckboxDuploAction ativ={ativ} onSalvar={onSalvar} />;

    case "data_picker":
      return <DataPickerAction ativ={ativ} onSalvar={onSalvar} />;

    case "relatorio_modal":
      return (
        <BotaoAbrir label="Abrir relatório" onClick={onOpenModal}>
          <RelatorioModal ativ={ativ} aberto={modalAberto} onClose={onCloseModal} onSalvar={onSalvar} />
        </BotaoAbrir>
      );

    case "midia_texto":
      return (
        <BotaoAbrir label="Anexar mídia / texto" onClick={onOpenModal}>
          <MidiaTextoModal ativ={ativ} ticketId={ticketId} aberto={modalAberto} onClose={onCloseModal} onSalvar={onSalvar} onRecarregar={onRecarregar} />
        </BotaoAbrir>
      );

    case "spare_parts_cart":
      return (
        <BotaoAbrir label="Selecionar spare parts" onClick={onOpenModal}>
          <SparePartsCartModal ativ={ativ} ticketId={ticketId} aberto={modalAberto} onClose={onCloseModal} onSalvar={onSalvar} />
        </BotaoAbrir>
      );

    case "orcamento_builder":
      return (
        <BotaoAbrir label="Abrir builder de orçamento" onClick={onOpenModal}>
          <OrcamentoBuilderModal ativ={ativ} ticketId={ticketId} emGarantia={emGarantia} aberto={modalAberto} onClose={onCloseModal} onSalvar={onSalvar} />
        </BotaoAbrir>
      );

    case "aprovacao_adm":
      return <AprovacaoAdmAction ativ={ativ} ticketId={ticketId} canEdit={canEdit} onSalvar={onSalvar} onRecarregar={onRecarregar} />;

    case "reabertura":
      return <ReaberturaAction ativ={ativ} ticketId={ticketId} onSalvar={onSalvar} />;

    case "nps_link":
      return <NpsLinkAction ativ={ativ} ticketId={ticketId} onSalvar={onSalvar} />;

    case "botao_finalizar":
      return canEdit
        ? <BotaoSimples label="Encerrar ticket" variant="destructive" onClick={() => onSalvar(ativ.id, { finalizado: true }, true)} />
        : <p className="mt-1 text-xs text-muted-foreground">Apenas Staff de suporte pode encerrar o ticket.</p>;

    // ─── Tipos genéricos ───────────────────────────────────────────────────────
    case "texto":
      return <TextoAction ativ={ativ} onSalvar={onSalvar} />;

    case "numero":
      return <NumeroAction ativ={ativ} onSalvar={onSalvar} />;

    case "multipla_escolha":
      return <MultiplaEscolhaAction ativ={ativ} onSalvar={onSalvar} />;

    case "upload":
      return (
        <BotaoAbrir label="Anexar arquivo" onClick={onOpenModal}>
          <MidiaTextoModal ativ={ativ} ticketId={ticketId} aberto={modalAberto} onClose={onCloseModal} onSalvar={onSalvar} onRecarregar={onRecarregar} />
        </BotaoAbrir>
      );

    case "confirmacao":
      return <BotaoSimples label="Confirmar conclusão" onClick={() => onSalvar(ativ.id, { confirmado: true }, true)} />;

    default:
      return null;
  }
}

// ─── Componentes de ação por tipo ─────────────────────────────────────────────

function BotaoSimples({ label, onClick, variant = "outline" }: { label: string; onClick: () => void; variant?: "outline" | "destructive" }) {
  return (
    <Button size="sm" variant={variant} className="mt-2" onClick={onClick}>
      <ChevronRight className="mr-1 h-3 w-3" /> {label}
    </Button>
  );
}

function BotaoAbrir({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <>
      <Button size="sm" variant="outline" className="mt-2" onClick={onClick}>
        <ChevronRight className="mr-1 h-3 w-3" /> {label}
      </Button>
      {children}
    </>
  );
}

function CamposObrigatoriosAction({ ativ, ticketId, onSalvar }: { ativ: Atividade; ticketId: number; onSalvar: ActionProps["onSalvar"] }) {
  const [faltando, setFaltando] = useState<string[]>([]);
  const [verificado, setVerificado] = useState(false);

  async function verificar() {
    const data = await apiFetch(`/api/suporte/tickets/${ticketId}`);
    if (!data?.ok) return;
    const t = data.ticket;
    const campos: Record<string, string> = {
      customer_name: "Nome/Razão Social",
      customer_document: "CPF/CNPJ",
      customer_address: "Endereço",
      product_pn: "PN do item",
      product_description: "Descrição do item",
      priority: "Prioridade",
      problem_type: "Tipo de problema",
      problem_description: "Descrição do problema",
    };
    const missing = Object.entries(campos)
      .filter(([k]) => !t[k]?.toString().trim())
      .map(([, label]) => label);
    setFaltando(missing);
    setVerificado(true);
    if (missing.length === 0) {
      await onSalvar(ativ.id, { campos_ok: true }, true);
    }
  }

  return (
    <div className="mt-2 space-y-2">
      <Button size="sm" variant="outline" onClick={verificar}>
        <CheckCircle2 className="mr-1 h-3 w-3" /> Verificar campos
      </Button>
      {verificado && faltando.length > 0 && (
        <div className="rounded-md bg-destructive/10 p-2 text-xs text-destructive space-y-1">
          <p className="font-medium flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Campos em falta:</p>
          {faltando.map((f) => <p key={f}>• {f}</p>)}
        </div>
      )}
    </div>
  );
}

function SimNaoAction({ ativ, onSalvar, labelSim = "Sim", labelNao = "Não" }: { ativ: Atividade; onSalvar: ActionProps["onSalvar"]; labelSim?: string; labelNao?: string }) {
  return (
    <div className="mt-2 flex gap-2">
      <Button size="sm" variant="outline" onClick={() => onSalvar(ativ.id, { resposta: true }, true)}>{labelSim}</Button>
      <Button size="sm" variant="outline" onClick={() => onSalvar(ativ.id, { resposta: false }, true)}>{labelNao}</Button>
    </div>
  );
}

function SimNaoMotivoAction({ ativ, modalAberto, onOpenModal, onCloseModal, onSalvar }: {
  ativ: Atividade; modalAberto: boolean; onOpenModal: () => void; onCloseModal: () => void; onSalvar: ActionProps["onSalvar"];
}) {
  const [motivo, setMotivo] = useState("");
  const labelMotivo = (ativ.config?.label_motivo as string) ?? "Por que não?";

  return (
    <>
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="outline" onClick={() => onSalvar(ativ.id, { resposta: true }, true)}>Sim</Button>
        <Button size="sm" variant="outline" onClick={onOpenModal}>Não (justificar)</Button>
      </div>
      <Dialog open={modalAberto} onOpenChange={(o) => !o && onCloseModal()}>
        <DialogContent>
          <DialogHeader><DialogTitle>{ativ.label}</DialogTitle></DialogHeader>
          <Label>{labelMotivo}</Label>
          <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} />
          <DialogFooter>
            <Button variant="outline" onClick={onCloseModal}>Cancelar</Button>
            <Button disabled={!motivo.trim()} onClick={async () => {
              const ok = await onSalvar(ativ.id, { resposta: false, motivo }, true);
              if (ok) onCloseModal();
            }}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CheckboxDuploAction({ ativ, onSalvar }: { ativ: Atividade; onSalvar: ActionProps["onSalvar"] }) {
  const [visita, setVisita] = useState(false);
  const [parceiro, setParceiro] = useState(false);
  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-2">
        <Checkbox id={`visita-${ativ.id}`} checked={visita} onCheckedChange={(v) => setVisita(!!v)} />
        <Label htmlFor={`visita-${ativ.id}`} className="text-sm">Necessária visita técnica</Label>
      </div>
      <div className="flex items-center gap-2">
        <Checkbox id={`parceiro-${ativ.id}`} checked={parceiro} onCheckedChange={(v) => setParceiro(!!v)} />
        <Label htmlFor={`parceiro-${ativ.id}`} className="text-sm">Necessário contratação de parceiro</Label>
      </div>
      <Button size="sm" onClick={() => onSalvar(ativ.id, { visita, parceiro }, true)}>Confirmar</Button>
    </div>
  );
}

function DataPickerAction({ ativ, onSalvar }: { ativ: Atividade; onSalvar: ActionProps["onSalvar"] }) {
  const [data, setData] = useState("");
  return (
    <div className="mt-2 flex items-end gap-2">
      <div>
        <Label className="text-xs">Data</Label>
        <Input type="datetime-local" value={data} onChange={(e) => setData(e.target.value)} className="w-auto" />
      </div>
      <Button size="sm" disabled={!data} onClick={() => onSalvar(ativ.id, { data }, true)}>Confirmar</Button>
    </div>
  );
}

function RelatorioModal({ ativ, aberto, onClose, onSalvar }: {
  ativ: Atividade; aberto: boolean; onClose: () => void; onSalvar: ActionProps["onSalvar"];
}) {
  const [texto, setTexto] = useState("");
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{ativ.label}</DialogTitle></DialogHeader>
        <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} placeholder="Descreva detalhadamente..." />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={!texto.trim()} onClick={async () => {
            const ok = await onSalvar(ativ.id, { texto }, true);
            if (ok) { setTexto(""); onClose(); }
          }}>Salvar relatório</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MidiaTextoModal({ ativ, ticketId, aberto, onClose, onSalvar, onRecarregar }: {
  ativ: Atividade; ticketId: number; aberto: boolean; onClose: () => void; onSalvar: ActionProps["onSalvar"]; onRecarregar: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function enviar() {
    const files = fileRef.current?.files;
    let arquivos: unknown[] = [];
    if (files && files.length > 0) {
      setUploading(true);
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const data = await apiFetch(`/api/suporte/tickets/${ticketId}/atividades/${ativ.id}/upload`, { method: "POST", body: fd });
      setUploading(false);
      if (!data?.ok) { toast.error("Erro no upload."); return; }
      arquivos = data.arquivos ?? [];
    }
    const ok = await onSalvar(ativ.id, { texto, arquivos }, true);
    if (ok) { setTexto(""); onClose(); onRecarregar(); }
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{ativ.label}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">Arquivos (opcional)</Label>
            <Input ref={fileRef} type="file" multiple accept="image/*,video/*,.pdf,.doc,.docx" />
          </div>
          <div>
            <Label className="text-xs">Texto / observações (opcional)</Label>
            <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} placeholder="Descreva..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={uploading} onClick={enviar}>
            {uploading ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Upload className="mr-2 h-3 w-3" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SparePartsCartModal({ ativ, ticketId, aberto, onClose, onSalvar }: {
  ativ: Atividade; ticketId: number; aberto: boolean; onClose: () => void; onSalvar: ActionProps["onSalvar"];
}) {
  const [spareParts, setSpareParts] = useState<SparePart[]>([]);
  const [carrinho, setCarrinho] = useState<{ part: SparePart; qty: number }[]>([]);
  const [busca, setBusca] = useState("");
  const [solicitacoes, setSolicitacoes] = useState<{ id: string; descricao: string }[]>([]);
  const [novaSolic, setNovaSolic] = useState("");

  useEffect(() => {
    if (!aberto) return;
    apiFetch("/api/suporte/spare-parts").then((d) => { if (d?.ok) setSpareParts(d.parts ?? []); });
  }, [aberto]);

  const filtradas = spareParts.filter(
    (p) => p.pn.toLowerCase().includes(busca.toLowerCase()) || p.description.toLowerCase().includes(busca.toLowerCase())
  );

  function adicionarAoCarrinho(part: SparePart) {
    setCarrinho((prev) => {
      const ex = prev.find((c) => c.part.id === part.id);
      if (ex) return prev.map((c) => c.part.id === part.id ? { ...c, qty: c.qty + 1 } : c);
      return [...prev, { part, qty: 1 }];
    });
  }

  function adicionarSolicitacao() {
    if (!novaSolic.trim()) return;
    setSolicitacoes((prev) => [...prev, { id: crypto.randomUUID(), descricao: novaSolic.trim() }]);
    setNovaSolic("");
  }

  async function confirmar() {
    for (const s of solicitacoes) {
      await apiFetch(`/api/suporte/tickets/${ticketId}/spare-part-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ atividade_id: ativ.id, descricao: s.descricao }),
      });
    }
    const ok = await onSalvar(ativ.id, {
      partes: carrinho.map((c) => ({ spare_part_id: c.part.id, pn: c.part.pn, descricao: c.part.description, qty: c.qty })),
      solicitacoes: solicitacoes.map((s) => s.descricao),
    }, true);
    if (ok) onClose();
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader><DialogTitle>Spare Parts — {ativ.label}</DialogTitle></DialogHeader>
        <div className="flex-1 overflow-auto space-y-4">
          {/* Busca */}
          <Input placeholder="Buscar por PN ou descrição…" value={busca} onChange={(e) => setBusca(e.target.value)} />

          {/* Catálogo */}
          <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto">
            {filtradas.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded border p-2 text-sm">
                <div>
                  <span className="font-mono font-medium">{p.pn}</span>
                  <span className="ml-2 text-muted-foreground">{p.description}</span>
                  <span className="ml-2 text-xs text-muted-foreground">Estoque: {p.stock_qty}</span>
                </div>
                <Button size="sm" variant="outline" onClick={() => adicionarAoCarrinho(p)}>
                  <Plus className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>

          {/* Carrinho */}
          {carrinho.length > 0 && (
            <div>
              <p className="text-xs font-medium mb-1 flex items-center gap-1"><ShoppingCart className="h-3 w-3" /> Selecionadas</p>
              {carrinho.map((c) => (
                <div key={c.part.id} className="flex items-center justify-between rounded border p-2 text-sm mb-1">
                  <span className="font-mono">{c.part.pn}</span>
                  <div className="flex items-center gap-2">
                    <Input type="number" min={1} value={c.qty} className="w-16 h-7"
                      onChange={(e) => setCarrinho((prev) => prev.map((x) => x.part.id === c.part.id ? { ...x, qty: Number(e.target.value) } : x))} />
                    <Button size="sm" variant="ghost" onClick={() => setCarrinho((prev) => prev.filter((x) => x.part.id !== c.part.id))}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Solicitar novo spare part */}
          <div>
            <p className="text-xs font-medium mb-1">Solicitar criação de spare part</p>
            {solicitacoes.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded bg-muted/50 px-2 py-1 text-xs mb-1">
                {s.descricao}
                <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => setSolicitacoes((prev) => prev.filter((x) => x.id !== s.id))}>
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Input placeholder="Descrição do spare part…" value={novaSolic} onChange={(e) => setNovaSolic(e.target.value)} className="h-8 text-sm" />
              <Button size="sm" variant="outline" onClick={adicionarSolicitacao}><Plus className="h-3 w-3" /></Button>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={carrinho.length === 0 && solicitacoes.length === 0} onClick={confirmar}>Confirmar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OrcamentoBuilderModal({ ativ, ticketId, emGarantia, aberto, onClose, onSalvar }: {
  ativ: Atividade; ticketId: number; emGarantia: boolean; aberto: boolean; onClose: () => void; onSalvar: ActionProps["onSalvar"];
}) {
  const [spareParts, setSpareParts] = useState<SparePart[]>([]);
  const [itens, setItens] = useState<OrcItem[]>([]);
  const [frete, setFrete] = useState(0);
  const [obs, setObs] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    apiFetch("/api/suporte/spare-parts").then((d) => {
      if (d?.ok) setSpareParts(d.parts ?? []);
    });
    // Carrega orçamento existente
    apiFetch(`/api/suporte/tickets/${ticketId}/orcamento`).then((d) => {
      if (d?.ok && d.orcamento) {
        setItens(d.orcamento.itens.map((i: OrcItem & { sp_description: string }) => ({
          spare_part_id: i.spare_part_id,
          descricao: i.descricao || i.sp_description,
          quantidade: i.quantidade,
          unit_price: Number(i.unit_price),
          cost_price: Number(i.cost_price),
        })));
        setFrete(Number(d.orcamento.frete) || 0);
        setObs(d.orcamento.observacoes || "");
      }
    });
  }, [aberto, ticketId]);

  function adicionarItem(part?: SparePart) {
    setItens((prev) => [...prev, {
      spare_part_id: part?.id ?? null,
      descricao: part?.description ?? "",
      quantidade: 1,
      unit_price: part ? Number(part.unit_price) : 0,
      cost_price: part ? Number(part.cost_price) : 0,
    }]);
  }

  const totalCusto = itens.reduce((s, i) => s + i.cost_price * i.quantidade, 0) + frete;
  const totalVenda = itens.reduce((s, i) => s + i.unit_price * i.quantidade, 0) + frete;

  async function salvar(submeter = false) {
    setSalvando(true);
    const data = await apiFetch(`/api/suporte/tickets/${ticketId}/orcamento`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itens, frete, observacoes: obs }),
    });
    if (!data?.ok) { toast.error("Erro ao salvar orçamento."); setSalvando(false); return; }
    if (submeter) {
      await apiFetch(`/api/suporte/tickets/${ticketId}/orcamento/submeter`, { method: "POST" });
      toast.success("Orçamento enviado para aprovação.");
      await onSalvar(ativ.id, { orcamento_submetido: true }, true);
      onClose();
    } else {
      toast.success("Rascunho salvo.");
    }
    setSalvando(false);
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Orçamento
            <Badge variant={emGarantia ? "secondary" : "outline"}>{emGarantia ? "Em garantia (custo)" : "Fora de garantia (venda)"}</Badge>
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-auto space-y-4">
          {/* Itens */}
          <div className="space-y-2">
            {itens.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center text-sm">
                <Input className="col-span-4" placeholder="Descrição" value={item.descricao}
                  onChange={(e) => setItens((prev) => prev.map((x, i) => i === idx ? { ...x, descricao: e.target.value } : x))} />
                <Input className="col-span-1" type="number" min={1} placeholder="Qtd" value={item.quantidade}
                  onChange={(e) => setItens((prev) => prev.map((x, i) => i === idx ? { ...x, quantidade: Number(e.target.value) } : x))} />
                <Input className="col-span-2" type="number" step="0.01" placeholder="Custo unit." value={item.cost_price}
                  onChange={(e) => setItens((prev) => prev.map((x, i) => i === idx ? { ...x, cost_price: Number(e.target.value) } : x))} />
                {!emGarantia && (
                  <Input className="col-span-2" type="number" step="0.01" placeholder="Preço venda" value={item.unit_price}
                    onChange={(e) => setItens((prev) => prev.map((x, i) => i === idx ? { ...x, unit_price: Number(e.target.value) } : x))} />
                )}
                <span className="col-span-2 text-right text-muted-foreground">
                  {formatBRL(emGarantia ? item.cost_price * item.quantidade : item.unit_price * item.quantidade)}
                </span>
                <Button size="sm" variant="ghost" className="col-span-1"
                  onClick={() => setItens((prev) => prev.filter((_, i) => i !== idx))}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => adicionarItem()}>
                <Plus className="mr-1 h-3 w-3" /> Adicionar item manual
              </Button>
              <Select onValueChange={(v) => adicionarItem(spareParts.find((p) => p.id === Number(v)))}>
                <SelectTrigger className="h-8 text-xs w-48"><SelectValue placeholder="+ Spare part do catálogo" /></SelectTrigger>
                <SelectContent>
                  {spareParts.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.pn} — {p.description}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Frete */}
          <div className="flex items-center gap-3">
            <Label className="text-sm w-24">Frete</Label>
            <Input type="number" step="0.01" value={frete} onChange={(e) => setFrete(Number(e.target.value))} className="w-32" />
          </div>

          {/* Totais */}
          <Card className="p-3 bg-muted/30 space-y-1 text-sm">
            <div className="flex justify-between"><span>Total custo</span><span className="font-medium">{formatBRL(totalCusto)}</span></div>
            {!emGarantia && <div className="flex justify-between text-success"><span>Total venda</span><span className="font-bold">{formatBRL(totalVenda)}</span></div>}
            {!emGarantia && <div className="flex justify-between text-muted-foreground text-xs"><span>Margem</span><span>{totalVenda > 0 ? Math.round(((totalVenda - totalCusto) / totalVenda) * 100) : 0}%</span></div>}
          </Card>

          {/* Observações */}
          <div>
            <Label className="text-xs">Observações</Label>
            <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <Button variant="secondary" disabled={salvando} onClick={() => salvar(false)}>
            <FileText className="mr-2 h-3 w-3" /> Salvar rascunho
          </Button>
          <Button disabled={salvando || itens.length === 0} onClick={() => salvar(true)}>
            {salvando ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <ArrowRight className="mr-2 h-3 w-3" />}
            Enviar para aprovação
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AprovacaoAdmAction({ ativ, ticketId, canEdit, onSalvar, onRecarregar }: {
  ativ: Atividade; ticketId: number; canEdit: boolean; onSalvar: ActionProps["onSalvar"]; onRecarregar: () => void;
}) {
  const [orcamento, setOrcamento] = useState<{ id: number; status: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch(`/api/suporte/tickets/${ticketId}/orcamento`).then((d) => {
      if (d?.ok) setOrcamento(d.orcamento);
    });
  }, [ticketId]);

  if (!orcamento) return <p className="mt-1 text-xs text-muted-foreground">Nenhum orçamento enviado ainda.</p>;

  if (orcamento.status === "aguardando_aprovacao" && canEdit) {
    return (
      <div className="mt-2 flex gap-2">
        <Button size="sm" className="bg-success hover:bg-success/90" disabled={loading} onClick={async () => {
          setLoading(true);
          const data = await apiFetch(`/api/suporte/orcamentos/${orcamento.id}/aprovar`, { method: "POST" });
          if (!data?.ok) { toast.error("Erro."); setLoading(false); return; }
          await onSalvar(ativ.id, { aprovado: true }, true);
          setLoading(false); onRecarregar();
        }}>Aprovar</Button>
        <Button size="sm" variant="destructive" disabled={loading} onClick={async () => {
          setLoading(true);
          await apiFetch(`/api/suporte/orcamentos/${orcamento.id}/recusar`, { method: "POST" });
          setLoading(false); onRecarregar();
        }}>Recusar</Button>
      </div>
    );
  }

  const statusLabel: Record<string, string> = {
    rascunho: "Rascunho",
    aguardando_aprovacao: "Aguardando aprovação…",
    aprovado: "✓ Aprovado",
    recusado: "✗ Recusado — refaça o orçamento",
  };
  return <p className="mt-1 text-sm text-muted-foreground">{statusLabel[orcamento.status] ?? orcamento.status}</p>;
}

function ReaberturaAction({ ativ, ticketId, onSalvar }: { ativ: Atividade; ticketId: number; onSalvar: ActionProps["onSalvar"] }) {
  const [precisaReabertura, setPrecisaReabertura] = useState<boolean | null>(null);
  const [etapaAlvo, setEtapaAlvo] = useState<Stage>("diagnostico");

  if (precisaReabertura === false) {
    return (
      <Button size="sm" variant="outline" className="mt-2" onClick={() => onSalvar(ativ.id, { reabertura: false }, true)}>
        Confirmar — não precisa reabertura
      </Button>
    );
  }
  if (precisaReabertura === true) {
    return (
      <div className="mt-2 space-y-2">
        <Select value={etapaAlvo} onValueChange={(v) => setEtapaAlvo(v as Stage)}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            {STAGES.filter((s) => s !== "fechado" && s !== "pesquisa_satisfacao").map((s) => (
              <SelectItem key={s} value={s}>{STAGE_LABEL[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" onClick={async () => {
          const ok = await onSalvar(ativ.id, { reabertura: true, etapa_alvo: etapaAlvo }, true);
          if (ok) {
            await apiFetch(`/api/suporte/tickets/${ticketId}/avancar-etapa`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ stage: etapaAlvo }),
            });
          }
        }}>Reabrir para {STAGE_LABEL[etapaAlvo]}</Button>
      </div>
    );
  }
  return (
    <div className="mt-2 flex gap-2">
      <Button size="sm" variant="outline" onClick={() => setPrecisaReabertura(false)}>Não precisa</Button>
      <Button size="sm" variant="destructive" onClick={() => setPrecisaReabertura(true)}>Reabrir ticket</Button>
    </div>
  );
}

function TextoAction({ ativ, onSalvar }: { ativ: Atividade; onSalvar: ActionProps["onSalvar"] }) {
  const [texto, setTexto] = useState("");
  return (
    <div className="mt-2 space-y-2">
      <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} placeholder="Descreva…" />
      <Button size="sm" disabled={!texto.trim()} onClick={() => onSalvar(ativ.id, { texto }, true)}>Confirmar</Button>
    </div>
  );
}

function NumeroAction({ ativ, onSalvar }: { ativ: Atividade; onSalvar: ActionProps["onSalvar"] }) {
  const [valor, setValor] = useState("");
  const unidade = (ativ.config?.unidade as string) ?? "";
  return (
    <div className="mt-2 flex items-end gap-2">
      <div>
        <Label className="text-xs">{unidade || "Valor"}</Label>
        <Input type="number" value={valor} onChange={(e) => setValor(e.target.value)} className="w-36" />
      </div>
      <Button size="sm" disabled={!valor} onClick={() => onSalvar(ativ.id, { valor: Number(valor) }, true)}>Confirmar</Button>
    </div>
  );
}

function MultiplaEscolhaAction({ ativ, onSalvar }: { ativ: Atividade; onSalvar: ActionProps["onSalvar"] }) {
  const opcoes = (ativ.config?.opcoes as string[]) ?? [];
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [texto, setTexto] = useState("");

  if (opcoes.length === 0) {
    return (
      <div className="mt-2 space-y-2">
        <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} placeholder="Descreva sua resposta…" />
        <Button size="sm" disabled={!texto.trim()} onClick={() => onSalvar(ativ.id, { resposta: texto }, true)}>Confirmar</Button>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2">
      {opcoes.map((op) => (
        <div key={op} className="flex items-center gap-2">
          <Checkbox
            id={`op-${ativ.id}-${op}`}
            checked={selecionados.includes(op)}
            onCheckedChange={(v) => setSelecionados((prev) => v ? [...prev, op] : prev.filter((s) => s !== op))}
          />
          <Label htmlFor={`op-${ativ.id}-${op}`} className="text-sm">{op}</Label>
        </div>
      ))}
      <Button size="sm" disabled={selecionados.length === 0} onClick={() => onSalvar(ativ.id, { selecionados }, true)}>Confirmar</Button>
    </div>
  );
}

function NpsLinkAction({ ativ, ticketId, onSalvar }: { ativ: Atividade; ticketId: number; onSalvar: ActionProps["onSalvar"] }) {
  const [npss, setNpss] = useState<{ id: number; titulo: string; link?: string }[]>([]);
  const [npsId, setNpsId] = useState<string>("");
  const navigate = useNavigate();

  useEffect(() => {
    apiFetch("/api/sucesso/nps").then((d) => { if (d?.ok) setNpss(d.nps ?? []); });
  }, []);

  async function confirmarEnviado() {
    const nps = npss.find((n) => n.id === Number(npsId));
    const link = nps ? (nps.link ?? `${window.location.origin}/nps/${nps.id}?ticket=${ticketId}`) : null;
    await onSalvar(ativ.id, { nps_id: npsId ? Number(npsId) : null, link, confirmado: true }, true);
  }

  return (
    <div className="mt-2 space-y-2">
      <div>
        <Label className="text-xs">Pesquisa NPS</Label>
        <Select value={npsId} onValueChange={setNpsId}>
          <SelectTrigger className="w-48 h-8"><SelectValue placeholder="Selecionar…" /></SelectTrigger>
          <SelectContent>
            {npss.map((n) => <SelectItem key={n.id} value={String(n.id)}>{n.titulo}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => navigate("/sucesso/clientes")}>Enviar pesquisa</Button>
        <Button size="sm" disabled={!npsId} onClick={confirmarEnviado}>NPS Enviado</Button>
      </div>
    </div>
  );
}
