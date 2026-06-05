import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import {
  Plus, Pencil, Trash2, GripVertical, ChevronDown, ChevronRight,
  Loader2, ArrowUp, ArrowDown, Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectGroup, SelectItem,
  SelectLabel, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type Etapa = { id: number; slug: string; label: string; ordem: number; cor: string; ativa: number; total_atividades: number };
type Atividade = { id: number; etapa_id: number; ordem: number; label: string; tipo: string; config: unknown; obrigatoria: number; ativa: number };

// ─── Tipos agrupados ─────────────────────────────────────────────────────────

const TIPOS_CAMPOS = [
  { value: "texto",            label: "Campo de texto" },
  { value: "numero",           label: "Campo numérico" },
  { value: "sim_nao",          label: "Sim / Não" },
  { value: "multipla_escolha", label: "Múltipla escolha" },
  { value: "data_picker",      label: "Seleção de data" },
  { value: "upload",           label: "Upload de arquivo" },
  { value: "confirmacao",      label: "Confirmação / Check" },
];

const TIPOS_SISTEMA = [
  { value: "campos_obrigatorios",  label: "Validar campos obrigatórios" },
  { value: "toggle_garantia",      label: "Definir garantia" },
  { value: "definir_proprietario", label: "Definir proprietário" },
  { value: "spare_parts_cart",     label: "Consumo de spare parts" },
  { value: "orcamento_builder",    label: "Construtor de orçamento" },
  { value: "aprovacao_adm",        label: "Aprovação administrativa" },
  { value: "nps_link",             label: "Pesquisa NPS" },
  { value: "reabertura",           label: "Reabertura de ticket" },
  { value: "botao_finalizar",      label: "Finalizar ticket" },
];

const TIPO_LABEL: Record<string, string> = Object.fromEntries(
  [...TIPOS_CAMPOS, ...TIPOS_SISTEMA].map((t) => [t.value, t.label])
);

// ─── Componente ───────────────────────────────────────────────────────────────

export default function GestaoAtividades() {
  const [etapas, setEtapas] = useState<Etapa[]>([]);
  const [atividades, setAtividades] = useState<Record<string, Atividade[]>>({});
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [podeGerenciar, setPodeGerenciar] = useState(false);

  // Modal atividade
  const [modalAtiv, setModalAtiv] = useState<{ etapaSlug: string; atividade?: Atividade } | null>(null);
  const [formAtiv, setFormAtiv] = useState({ label: "", tipo: "sim_nao", obrigatoria: true });

  // Modal nova etapa
  const [modalEtapa, setModalEtapa] = useState(false);
  const [formEtapa, setFormEtapa] = useState({ label: "" });
  const [salvandoEtapa, setSalvandoEtapa] = useState(false);

  useEffect(() => {
    const { id_user } = (() => { try { return JSON.parse(localStorage.getItem("usuario") ?? "{}"); } catch { return {}; } })();
    if (!id_user) return;
    apiFetch(`/api/autorizacoes/usuarios/${id_user}/modulos`).then((d) => {
      const mod = d?.modules?.find((m: { module_key: string }) => m.module_key === "suporte");
      setPodeGerenciar(mod?.can_edit ?? false);
    });
  }, []);

  async function carregar() {
    setLoading(true);
    const data = await apiFetch("/api/suporte/etapas");
    if (data?.ok) {
      setEtapas(data.etapas);
      const exp: Record<string, boolean> = {};
      data.etapas.forEach((e: Etapa) => { exp[e.slug] = true; });
      setExpandidos((prev) => ({ ...exp, ...prev }));
    }
    setLoading(false);
  }

  async function carregarAtividades(slug: string) {
    const data = await apiFetch(`/api/suporte/etapas/${slug}/atividades`);
    if (data?.ok) setAtividades((prev) => ({ ...prev, [slug]: data.atividades }));
  }

  useEffect(() => { carregar(); }, []);

  useEffect(() => {
    etapas.forEach((e) => { if (expandidos[e.slug]) carregarAtividades(e.slug); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapas]);

  function toggleExpand(slug: string) {
    setExpandidos((prev) => {
      const next = { ...prev, [slug]: !prev[slug] };
      if (next[slug]) carregarAtividades(slug);
      return next;
    });
  }

  // ─── Atividades ─────────────────────────────────────────────────────────────

  function abrirCriar(etapaSlug: string) {
    setFormAtiv({ label: "", tipo: "sim_nao", obrigatoria: true });
    setModalAtiv({ etapaSlug });
  }

  function abrirEditar(etapaSlug: string, atividade: Atividade) {
    setFormAtiv({ label: atividade.label, tipo: atividade.tipo, obrigatoria: !!atividade.obrigatoria });
    setModalAtiv({ etapaSlug, atividade });
  }

  async function salvarAtividade() {
    if (!modalAtiv) return;
    if (!formAtiv.label.trim()) { toast.error("Label obrigatório."); return; }

    if (modalAtiv.atividade) {
      const data = await apiFetch(`/api/suporte/atividades-template/${modalAtiv.atividade.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: formAtiv.label, tipo: formAtiv.tipo, obrigatoria: formAtiv.obrigatoria }),
      });
      if (!data?.ok) { toast.error("Erro ao atualizar."); return; }
      toast.success("Atividade atualizada.");
    } else {
      const data = await apiFetch(`/api/suporte/etapas/${modalAtiv.etapaSlug}/atividades`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: formAtiv.label, tipo: formAtiv.tipo, obrigatoria: formAtiv.obrigatoria }),
      });
      if (!data?.ok) { toast.error("Erro ao criar."); return; }
      toast.success("Atividade criada.");
    }
    setModalAtiv(null);
    carregarAtividades(modalAtiv.etapaSlug);
  }

  async function excluirAtividade(id: number, etapaSlug: string) {
    const data = await apiFetch(`/api/suporte/atividades-template/${id}`, { method: "DELETE" });
    if (!data?.ok) { toast.error("Erro ao excluir."); return; }
    toast.success("Atividade removida.");
    carregarAtividades(etapaSlug);
  }

  // ─── Etapas ─────────────────────────────────────────────────────────────────

  async function criarEtapa() {
    if (!formEtapa.label.trim()) { toast.error("Nome da etapa obrigatório."); return; }
    setSalvandoEtapa(true);
    const data = await apiFetch("/api/suporte/etapas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: formEtapa.label.trim() }),
    });
    setSalvandoEtapa(false);
    if (!data?.ok) { toast.error(data?.error ?? "Erro ao criar etapa."); return; }
    toast.success("Etapa criada.");
    setModalEtapa(false);
    setFormEtapa({ label: "" });
    carregar();
  }

  async function moverEtapa(etapa: Etapa, direcao: "up" | "down") {
    const idx = etapas.findIndex((e) => e.id === etapa.id);
    const alvo = direcao === "up" ? etapas[idx - 1] : etapas[idx + 1];
    if (!alvo) return;

    // Troca as ordens entre as duas etapas
    await Promise.all([
      apiFetch(`/api/suporte/etapas/${etapa.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ordem: alvo.ordem }),
      }),
      apiFetch(`/api/suporte/etapas/${alvo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ordem: etapa.ordem }),
      }),
    ]);
    carregar();
  }

  // ─── Render ─────────────────────────────────────────────────────────────────

  if (loading) return (
    <div className="flex items-center gap-2 text-muted-foreground p-8">
      <Loader2 className="h-4 w-4 animate-spin" /> Carregando etapas…
    </div>
  );

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Gestão de Atividades</h1>
          <p className="text-sm text-muted-foreground mt-1">Configure as atividades obrigatórias de cada etapa do kanban.</p>
        </div>
        {podeGerenciar && (
          <Button size="sm" className="gap-1.5 shrink-0" onClick={() => { setFormEtapa({ label: "" }); setModalEtapa(true); }}>
            <Layers className="h-3.5 w-3.5" /> Nova etapa
          </Button>
        )}
      </div>

      {etapas.map((etapa, idx) => {
        const ativsList = atividades[etapa.slug] ?? [];
        const expanded = expandidos[etapa.slug];
        return (
          <Card key={etapa.id} className="overflow-hidden">
            <div
              className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/30 transition-colors"
              onClick={() => toggleExpand(etapa.slug)}
            >
              <div className="flex items-center gap-3">
                {expanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                <span className="font-semibold">{etapa.label}</span>
                <Badge variant="outline" className="text-xs">{etapa.total_atividades} atividade{etapa.total_atividades !== 1 ? "s" : ""}</Badge>
              </div>

              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {podeGerenciar && (
                  <>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground"
                      disabled={idx === 0}
                      onClick={() => moverEtapa(etapa, "up")}
                      title="Mover para cima"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground"
                      disabled={idx === etapas.length - 1}
                      onClick={() => moverEtapa(etapa, "down")}
                      title="Mover para baixo"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    {expanded && (
                      <Button size="sm" variant="outline" className="ml-1 h-7 text-xs"
                        onClick={() => abrirCriar(etapa.slug)}>
                        <Plus className="mr-1 h-3 w-3" /> Adicionar
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>

            {expanded && (
              <div className="border-t">
                {ativsList.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground italic">Nenhuma atividade nesta etapa.</p>
                ) : (
                  <div className="divide-y">
                    {ativsList.map((a) => (
                      <div key={a.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/20">
                        <GripVertical className="h-4 w-4 text-muted-foreground/40 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium">{a.label}</span>
                            {a.obrigatoria ? (
                              <Badge variant="destructive" className="text-[10px] px-1 py-0 h-4">Obrigatória</Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] px-1 py-0 h-4">Opcional</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">{TIPO_LABEL[a.tipo] ?? a.tipo}</p>
                        </div>
                        {podeGerenciar && (
                          <div className="flex gap-1 shrink-0">
                            <Button size="sm" variant="ghost" className="h-7 w-7 p-0"
                              onClick={() => abrirEditar(etapa.slug, a)}>
                              <Pencil className="h-3 w-3" />
                            </Button>
                            <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                              onClick={() => excluirAtividade(a.id, etapa.slug)}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        );
      })}

      {/* Modal criar/editar atividade */}
      <Dialog open={!!modalAtiv} onOpenChange={(o) => !o && setModalAtiv(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{modalAtiv?.atividade ? "Editar atividade" : "Nova atividade"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome da atividade</Label>
              <Input
                className="mt-1"
                value={formAtiv.label}
                onChange={(e) => setFormAtiv((p) => ({ ...p, label: e.target.value }))}
                placeholder="Ex: Registrar diagnóstico no ticket"
              />
            </div>
            <div>
              <Label>Tipo de campo</Label>
              <Select value={formAtiv.tipo} onValueChange={(v) => setFormAtiv((p) => ({ ...p, tipo: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Campos de entrada</SelectLabel>
                    {TIPOS_CAMPOS.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Ações do sistema</SelectLabel>
                    {TIPOS_SISTEMA.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                checked={formAtiv.obrigatoria}
                onCheckedChange={(v) => setFormAtiv((p) => ({ ...p, obrigatoria: v }))}
              />
              <Label>Obrigatória para avançar de etapa</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalAtiv(null)}>Cancelar</Button>
            <Button onClick={salvarAtividade}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal nova etapa */}
      <Dialog open={modalEtapa} onOpenChange={(o) => !o && setModalEtapa(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova etapa</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome da etapa</Label>
              <Input
                className="mt-1"
                autoFocus
                value={formEtapa.label}
                onChange={(e) => setFormEtapa({ label: e.target.value })}
                placeholder="Ex: Validação técnica"
                onKeyDown={(e) => { if (e.key === "Enter") criarEtapa(); }}
              />
              <p className="text-xs text-muted-foreground mt-1.5">
                O slug será gerado automaticamente a partir do nome.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalEtapa(false)}>Cancelar</Button>
            <Button onClick={criarEtapa} disabled={salvandoEtapa}>
              {salvandoEtapa && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Criar etapa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
