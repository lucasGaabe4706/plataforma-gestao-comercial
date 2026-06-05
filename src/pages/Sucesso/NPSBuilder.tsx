import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import {
  Plus, Trash2, ChevronUp, ChevronDown, Pencil, X, GripVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type Template = { id: number; nome: string; descricao: string | null; total_campos: number };
type Campo = {
  id: number; template_id: number; ordem: number;
  tipo: string; label: string; obrigatorio: number;
  config: string | null; placeholder: string | null;
};

const TIPO_LABEL: Record<string, string> = {
  nps:     "NPS 0–10",
  rating:  "Avaliação 1–5",
  texto:   "Texto longo",
  input:   "Input curto",
  select:  "Múltipla escolha",
  simnao:  "Sim / Não",
};

const TIPO_DESC: Record<string, string> = {
  nps:    "Escala clássica 0 a 10",
  rating: "Estrelas ou notas de 1 a 5",
  texto:  "Campo de resposta aberta",
  input:  "Linha de texto curta",
  select: "Opções predefinidas",
  simnao: "Resposta binária",
};

function parseConfig(raw: string | null | Record<string, unknown>): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "object") return raw as Record<string, unknown>;
  try { return JSON.parse(raw); } catch { return {}; }
}

export default function NPSBuilder() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selecionado, setSelecionado] = useState<Template | null>(null);
  const [campos, setCampos] = useState<Campo[]>([]);

  // dialogs
  const [novoTemplateOpen, setNovoTemplateOpen] = useState(false);
  const [editTemplateOpen, setEditTemplateOpen] = useState(false);
  const [novoCampoOpen, setNovoCampoOpen] = useState(false);
  const [editCampoOpen, setEditCampoOpen] = useState<Campo | null>(null);

  // form state — novo template
  const [tNome, setTNome] = useState("");
  const [tDesc, setTDesc] = useState("");

  // form state — novo/edit campo
  const [cTipo, setCTipo] = useState("nps");
  const [cLabel, setCLabel] = useState("");
  const [cObrig, setCObrig] = useState(true);
  const [cPlaceholder, setCPlaceholder] = useState("");
  const [cOpcoes, setCOpcoes] = useState(""); // comma-separated for select
  const [salvando, setSalvando] = useState(false);

  async function carregarTemplates() {
    const d = await apiFetch("/api/sucesso/templates");
    if (d?.ok) setTemplates(d.templates ?? []);
  }

  async function carregarCampos(tid: number) {
    const d = await apiFetch(`/api/sucesso/templates/${tid}/campos`);
    if (d?.ok) setCampos(d.campos ?? []);
  }

  useEffect(() => { carregarTemplates(); }, []);
  useEffect(() => { if (selecionado) carregarCampos(selecionado.id); }, [selecionado]);

  async function criarTemplate() {
    if (!tNome.trim()) return toast.error("Nome obrigatório.");
    const d = await apiFetch("/api/sucesso/templates", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: tNome, descricao: tDesc || null }),
    });
    if (!d?.ok) return toast.error(d?.error ?? "Erro.");
    toast.success("Modelo criado.");
    setNovoTemplateOpen(false); setTNome(""); setTDesc("");
    carregarTemplates();
  }

  async function editarTemplate() {
    if (!selecionado || !tNome.trim()) return;
    const d = await apiFetch(`/api/sucesso/templates/${selecionado.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: tNome, descricao: tDesc || null }),
    });
    if (!d?.ok) return toast.error(d?.error ?? "Erro.");
    toast.success("Modelo atualizado.");
    setEditTemplateOpen(false);
    carregarTemplates();
    setSelecionado((prev) => prev ? { ...prev, nome: tNome, descricao: tDesc || null } : prev);
  }

  async function excluirTemplate(t: Template) {
    if (!confirm(`Excluir "${t.nome}"?`)) return;
    await apiFetch(`/api/sucesso/templates/${t.id}`, { method: "DELETE" });
    if (selecionado?.id === t.id) setSelecionado(null);
    carregarTemplates();
  }

  function buildConfig(): Record<string, unknown> | null {
    if (cTipo === "select") {
      const opcoes = cOpcoes.split(",").map((o) => o.trim()).filter(Boolean);
      return opcoes.length ? { opcoes } : null;
    }
    if (cTipo === "rating") return { max: 5 };
    return null;
  }

  async function criarCampo() {
    if (!selecionado || !cLabel.trim()) return toast.error("Label obrigatório.");
    if (salvando) return;
    setSalvando(true);
    try {
      const d = await apiFetch(`/api/sucesso/templates/${selecionado.id}/campos`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: cTipo, label: cLabel, obrigatorio: cObrig,
          config: buildConfig(),
          placeholder: cPlaceholder || null,
        }),
      });
      toast.success("Campo adicionado.");
      setNovoCampoOpen(false); resetCampoForm();
      carregarCampos(selecionado.id);
    } catch (err: unknown) {
      toast.error((err as { error?: string })?.error ?? "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function editarCampo() {
    if (!editCampoOpen || salvando) return;
    setSalvando(true);
    try {
      await apiFetch(`/api/sucesso/campos/${editCampoOpen.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: cLabel, obrigatorio: cObrig,
          config: buildConfig(),
          placeholder: cPlaceholder || null,
          ordem: editCampoOpen.ordem,
        }),
      });
      toast.success("Campo atualizado.");
      setEditCampoOpen(null); resetCampoForm();
      carregarCampos(selecionado!.id);
    } catch (err: unknown) {
      toast.error((err as { error?: string })?.error ?? "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluirCampo(id: number) {
    await apiFetch(`/api/sucesso/campos/${id}`, { method: "DELETE" });
    carregarCampos(selecionado!.id);
  }

  async function moverCampo(index: number, dir: -1 | 1) {
    const novo = [...campos];
    const target = index + dir;
    if (target < 0 || target >= novo.length) return;
    [novo[index], novo[target]] = [novo[target], novo[index]];
    await apiFetch(`/api/sucesso/templates/${selecionado!.id}/campos/reordenar`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: novo.map((c) => c.id) }),
    });
    carregarCampos(selecionado!.id);
  }

  function resetCampoForm() {
    setCTipo("nps"); setCLabel(""); setCObrig(true); setCPlaceholder(""); setCOpcoes("");
  }

  function abrirEditCampo(c: Campo) {
    const cfg = parseConfig(c.config);
    setCTipo(c.tipo); setCLabel(c.label); setCObrig(!!c.obrigatorio);
    setCPlaceholder(c.placeholder ?? "");
    setCOpcoes(Array.isArray(cfg.opcoes) ? (cfg.opcoes as string[]).join(", ") : "");
    setEditCampoOpen(c);
  }

  return (
    <div className="p-6 md:p-10 flex gap-6">
      {/* Lista de templates */}
      <div className="w-72 shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">Modelos de NPS</h1>
          <Button size="sm" onClick={() => { setTNome(""); setTDesc(""); setNovoTemplateOpen(true); }}>
            <Plus className="h-4 w-4 mr-1" /> Novo
          </Button>
        </div>

        {templates.length === 0 && (
          <p className="text-sm text-muted-foreground py-6 text-center">Nenhum modelo criado.</p>
        )}

        {templates.map((t) => (
          <Card
            key={t.id}
            onClick={() => setSelecionado(t)}
            className={`p-3 cursor-pointer transition-colors hover:border-primary/50 ${
              selecionado?.id === t.id ? "border-primary ring-1 ring-primary/30" : ""
            }`}
          >
            <div className="flex items-start justify-between gap-1">
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{t.nome}</p>
                {t.descricao && (
                  <p className="text-xs text-muted-foreground truncate">{t.descricao}</p>
                )}
                <Badge variant="secondary" className="mt-1 text-[10px]">
                  {t.total_campos} campo{t.total_campos !== 1 ? "s" : ""}
                </Badge>
              </div>
              <div className="flex gap-0.5 shrink-0">
                <Button
                  size="icon" variant="ghost"
                  className="h-6 w-6"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTNome(t.nome); setTDesc(t.descricao ?? "");
                    setSelecionado(t); setEditTemplateOpen(true);
                  }}
                >
                  <Pencil className="h-3 w-3" />
                </Button>
                <Button
                  size="icon" variant="ghost"
                  className="h-6 w-6 hover:text-destructive"
                  onClick={(e) => { e.stopPropagation(); excluirTemplate(t); }}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Editor de campos */}
      <div className="flex-1 min-w-0">
        {!selecionado ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed">
            <p className="text-muted-foreground text-sm">Selecione um modelo para editar seus campos</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">{selecionado.nome}</h2>
                {selecionado.descricao && (
                  <p className="text-sm text-muted-foreground">{selecionado.descricao}</p>
                )}
              </div>
              <Button onClick={() => { resetCampoForm(); setNovoCampoOpen(true); }}>
                <Plus className="h-4 w-4 mr-1" /> Adicionar campo
              </Button>
            </div>

            {campos.length === 0 && (
              <div className="flex h-40 items-center justify-center rounded-xl border border-dashed">
                <p className="text-muted-foreground text-sm">Nenhum campo adicionado</p>
              </div>
            )}

            <div className="space-y-2">
              {campos.map((c, i) => (
                <Card key={c.id} className="p-4">
                  <div className="flex items-center gap-3">
                    <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-xs">{TIPO_LABEL[c.tipo] ?? c.tipo}</Badge>
                        {c.obrigatorio ? (
                          <Badge className="text-xs bg-red-50 text-red-600 border-red-200 hover:bg-red-50">Obrigatório</Badge>
                        ) : (
                          <Badge variant="secondary" className="text-xs">Opcional</Badge>
                        )}
                      </div>
                      <p className="mt-1 font-medium text-sm">{c.label}</p>
                      {c.config && (
                        <p className="text-xs text-muted-foreground">
                          {parseConfig(c.config).opcoes
                            ? `Opções: ${(parseConfig(c.config).opcoes as string[]).join(", ")}`
                            : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => moverCampo(i, -1)} disabled={i === 0}>
                        <ChevronUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => moverCampo(i, 1)} disabled={i === campos.length - 1}>
                        <ChevronDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => abrirEditCampo(c)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" onClick={() => excluirCampo(c.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Dialog — novo template */}
      <Dialog open={novoTemplateOpen} onOpenChange={setNovoTemplateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo modelo de NPS</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input value={tNome} onChange={(e) => setTNome(e.target.value)} /></div>
            <div><Label>Descrição</Label><Textarea value={tDesc} onChange={(e) => setTDesc(e.target.value)} rows={2} /></div>
            <Button className="w-full" onClick={criarTemplate}>Criar modelo</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog — editar template */}
      <Dialog open={editTemplateOpen} onOpenChange={setEditTemplateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar modelo</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input value={tNome} onChange={(e) => setTNome(e.target.value)} /></div>
            <div><Label>Descrição</Label><Textarea value={tDesc} onChange={(e) => setTDesc(e.target.value)} rows={2} /></div>
            <Button className="w-full" onClick={editarTemplate}>Salvar</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog — novo/edit campo */}
      {(novoCampoOpen || editCampoOpen) && (
        <Dialog
          open
          onOpenChange={(v) => { if (!v) { setNovoCampoOpen(false); setEditCampoOpen(null); resetCampoForm(); setSalvando(false); } }}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editCampoOpen ? "Editar campo" : "Adicionar campo"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {!editCampoOpen && (
                <div>
                  <Label>Tipo de campo *</Label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {Object.entries(TIPO_LABEL).map(([v, l]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setCTipo(v)}
                        className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                          cTipo === v ? "border-primary bg-primary/5" : "hover:border-muted-foreground/40"
                        }`}
                      >
                        <p className="font-medium">{l}</p>
                        <p className="text-xs text-muted-foreground">{TIPO_DESC[v]}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <Label>Pergunta / Label *</Label>
                <Input
                  value={cLabel}
                  onChange={(e) => setCLabel(e.target.value)}
                  placeholder="Ex: Como você avalia nosso suporte?"
                />
              </div>

              {(cTipo === "input" || cTipo === "texto") && (
                <div>
                  <Label>Placeholder</Label>
                  <Input value={cPlaceholder} onChange={(e) => setCPlaceholder(e.target.value)} />
                </div>
              )}

              {cTipo === "select" && (
                <div>
                  <Label>Opções (separadas por vírgula)</Label>
                  <Input
                    value={cOpcoes}
                    onChange={(e) => setCOpcoes(e.target.value)}
                    placeholder="Ótimo, Bom, Regular, Ruim"
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                <Checkbox
                  id="obrig"
                  checked={cObrig}
                  onCheckedChange={(v) => setCObrig(!!v)}
                />
                <Label htmlFor="obrig" className="cursor-pointer font-normal">Resposta obrigatória</Label>
              </div>

              <Button
                className="w-full"
                disabled={salvando}
                onClick={editCampoOpen ? editarCampo : criarCampo}
              >
                {salvando ? "Salvando..." : editCampoOpen ? "Salvar alterações" : "Adicionar campo"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
