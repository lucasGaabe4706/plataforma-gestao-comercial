import { useEffect, useMemo, useState } from "react";
import { Bell, Send, History, Users, ChevronDown, ChevronUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface Cargo {
  id: number;
  nome: string;
  slug: string;
}

interface Campanha {
  id: number;
  cargo_origem: string | null;
  acao: string;
  titulo: string;
  mensagem: string;
  link: string | null;
  destinos_json: string;
  total_enviado: number;
  criado_em: string;
  enviada_por_nome: string;
}

interface PreviewData {
  total: number;
  usuarios: { id_user: number; nome: string; cargo_nome: string | null }[];
}

// ─── Constantes ───────────────────────────────────────────────────────────────

const ACOES = [
  { value: "comunicado", label: "Comunicado", color: "bg-blue-500/15 text-blue-600 border-blue-200" },
  { value: "aviso",      label: "Aviso",      color: "bg-amber-500/15 text-amber-600 border-amber-200" },
  { value: "alerta",     label: "Alerta",     color: "bg-orange-500/15 text-orange-600 border-orange-200" },
  { value: "urgente",    label: "Urgente",    color: "bg-rose-500/15 text-rose-600 border-rose-200" },
  { value: "meta",       label: "Meta",       color: "bg-emerald-500/15 text-emerald-600 border-emerald-200" },
  { value: "sistema",    label: "Sistema",    color: "bg-violet-500/15 text-violet-600 border-violet-200" },
];

const DESTINO_TODOS = { id: 0, nome: "Todos os usuários", slug: "todos" };

function acaoMeta(value: string) {
  return ACOES.find(a => a.value === value);
}

// ─── Componente ───────────────────────────────────────────────────────────────

export default function NotificacoesBuilder() {
  const [cargos, setCargos] = useState<Cargo[]>([]);

  // Form
  const [cargoOrigem, setCargoOrigem]   = useState<string>("");
  const [acao, setAcao]                 = useState<string>("");
  const [destinos, setDestinos]         = useState<number[]>([]);
  const [mensagem, setMensagem]         = useState("");
  const [link, setLink]                 = useState("");
  const [enviando, setEnviando]         = useState(false);

  // Preview
  const [preview, setPreview]           = useState<PreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [mostrarUsuarios, setMostrarUsuarios] = useState(false);

  // Histórico
  const [campanhas, setCampanhas]       = useState<Campanha[]>([]);
  const [loadingHist, setLoadingHist]   = useState(true);

  // ── Load ────────────────────────────────────────────────────────────────────

  useEffect(() => {
    apiFetch("/api/organizacao/setores").then(d => {
      if (d?.setores) {
        const todos: Cargo[] = d.setores.flatMap((s: any) => s.cargos ?? []);
        setCargos(todos);
      }
    });
    carregarHistorico();
  }, []);

  async function carregarHistorico() {
    setLoadingHist(true);
    try {
      const data = await apiFetch("/api/notificacoes/campanhas");
      setCampanhas(Array.isArray(data) ? data : []);
    } catch {
      /* silencia — TI already */
    } finally {
      setLoadingHist(false);
    }
  }

  // ── Preview de destinos ─────────────────────────────────────────────────────

  useEffect(() => {
    if (destinos.length === 0) { setPreview(null); return; }
    const timer = setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const ids = destinos.join(",");
        const d = await apiFetch(`/api/notificacoes/preview-destinos?cargos=${ids}`);
        setPreview(d);
      } finally {
        setLoadingPreview(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [destinos]);

  // ── Handlers ────────────────────────────────────────────────────────────────

  function toggleDestino(id: number) {
    if (id === 0) {
      setDestinos(prev => prev.includes(0) ? [] : [0]);
      return;
    }
    setDestinos(prev => {
      const sem0 = prev.filter(x => x !== 0);
      return sem0.includes(id) ? sem0.filter(x => x !== id) : [...sem0, id];
    });
  }

  async function enviar() {
    if (!acao)             return toast.error("Selecione uma ação.");
    if (destinos.length === 0) return toast.error("Selecione ao menos um destino.");
    if (!mensagem.trim())  return toast.error("Escreva a mensagem.");

    setEnviando(true);
    try {
      const cargoNome = cargos.find(c => String(c.id) === cargoOrigem)?.nome ?? null;
      const data = await apiFetch("/api/notificacoes/broadcast", {
        method: "POST",
        body: JSON.stringify({
          cargo_origem: cargoNome,
          acao,
          id_cargos_destino: destinos,
          mensagem: mensagem.trim(),
          link: link.trim() || null,
        }),
      });
      if (data?.ok) {
        toast.success(`Notificação enviada para ${data.total_enviado} usuário(s).`);
        setAcao("");
        setCargoOrigem("");
        setDestinos([]);
        setMensagem("");
        setLink("");
        setPreview(null);
        carregarHistorico();
      } else {
        toast.error(data?.error ?? "Erro ao enviar.");
      }
    } catch {
      toast.error("Erro ao enviar notificação.");
    } finally {
      setEnviando(false);
    }
  }

  // ── Computed ────────────────────────────────────────────────────────────────

  const destinosOpcoes = useMemo(() => [DESTINO_TODOS, ...cargos], [cargos]);
  const podeEnviar = acao && destinos.length > 0 && mensagem.trim();

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-8">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold flex items-center gap-2">
          <Bell className="h-6 w-6" />
          Notification Builder
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Crie e envie notificações para grupos de usuários.
        </p>
      </div>

      {/* Formulário */}
      <div className="rounded-xl border border-border/60 bg-card p-6 space-y-6">

        {/* Linha 1: Cargo origem + Ação */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Cargo origem */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Cargo (origem)
            </label>
            <Select value={cargoOrigem} onValueChange={setCargoOrigem}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder="Selecione o cargo de origem..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ti">TI</SelectItem>
                {cargos.map(c => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Ação */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Ação <span className="text-rose-500">*</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {ACOES.map(a => (
                <button
                  key={a.value}
                  type="button"
                  onClick={() => setAcao(a.value === acao ? "" : a.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                    acao === a.value
                      ? a.color + " ring-1 ring-current"
                      : "border-border/60 text-muted-foreground hover:border-border"
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Linha 2: Cargo recebe */}
        <div className="space-y-2">
          <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Cargo recebe <span className="text-rose-500">*</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {destinosOpcoes.map(c => {
              const sel = destinos.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleDestino(c.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                    sel
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border/60 text-muted-foreground hover:border-border hover:text-foreground"
                  }`}
                >
                  {sel && <X className="h-3 w-3" />}
                  {c.nome}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preview de destinos */}
        {preview && (
          <div className="rounded-lg bg-muted/40 border border-border/40 px-4 py-3 space-y-2">
            <button
              type="button"
              className="flex items-center gap-2 text-sm font-medium w-full text-left"
              onClick={() => setMostrarUsuarios(v => !v)}
            >
              <Users className="h-4 w-4 text-muted-foreground" />
              <span>
                {loadingPreview
                  ? "Calculando..."
                  : <><strong>{preview.total}</strong> usuário{preview.total !== 1 ? "s" : ""} serão notificados</>}
              </span>
              {preview.total > 0 && (
                mostrarUsuarios ? <ChevronUp className="h-3.5 w-3.5 ml-auto text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 ml-auto text-muted-foreground" />
              )}
            </button>
            {mostrarUsuarios && preview.usuarios.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {preview.usuarios.map(u => (
                  <span key={u.id_user} className="text-xs bg-background border border-border/60 rounded px-2 py-0.5">
                    {u.nome}
                    {u.cargo_nome && <span className="text-muted-foreground ml-1">· {u.cargo_nome}</span>}
                  </span>
                ))}
                {preview.total > 10 && (
                  <span className="text-xs text-muted-foreground px-1">
                    +{preview.total - 10} outros
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Linha 3: Mensagem */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Mensagem <span className="text-rose-500">*</span>
          </label>
          <Textarea
            placeholder="Escreva a mensagem que os usuários vão receber..."
            value={mensagem}
            onChange={e => setMensagem(e.target.value)}
            rows={4}
            className="resize-none text-sm"
          />
          <p className="text-xs text-muted-foreground text-right">{mensagem.length}/500</p>
        </div>

        {/* Linha 4: Link opcional */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Link (opcional)
          </label>
          <Input
            placeholder="/ranking ou https://..."
            value={link}
            onChange={e => setLink(e.target.value)}
            className="h-9 text-sm"
          />
        </div>

        {/* Preview da notificação */}
        {(acao || mensagem) && (
          <div className="rounded-lg border border-border/60 bg-muted/20 p-4 space-y-1">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Pré-visualização</p>
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Bell className="h-4 w-4 text-primary" />
              </div>
              <div className="min-w-0">
                {acao && (
                  <p className="text-sm font-medium">
                    {acaoMeta(acao)?.label ?? acao}
                    {cargoOrigem && cargos.find(c => String(c.id) === cargoOrigem) && (
                      <span className="text-muted-foreground font-normal">
                        {" "}— {cargos.find(c => String(c.id) === cargoOrigem)?.nome}
                      </span>
                    )}
                    {cargoOrigem === "ti" && (
                      <span className="text-muted-foreground font-normal"> — TI</span>
                    )}
                  </p>
                )}
                {mensagem && <p className="text-sm text-muted-foreground mt-0.5">{mensagem}</p>}
                {link && <p className="text-xs text-primary mt-1">{link}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Botão enviar */}
        <div className="flex justify-end">
          <Button
            onClick={enviar}
            disabled={!podeEnviar || enviando}
            className="gap-2 min-w-36"
          >
            <Send className="h-4 w-4" />
            {enviando ? "Enviando..." : `Enviar${preview?.total ? ` para ${preview.total}` : ""}`}
          </Button>
        </div>
      </div>

      {/* Histórico */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <History className="h-4 w-4 text-muted-foreground" />
          Histórico de campanhas
        </h2>

        <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
          {loadingHist ? (
            <div className="divide-y divide-border/40">
              {[1,2,3].map(i => (
                <div key={i} className="flex gap-4 px-5 py-4 animate-pulse">
                  <div className="h-5 w-20 rounded bg-muted" />
                  <div className="h-5 flex-1 rounded bg-muted" />
                  <div className="h-5 w-16 rounded bg-muted" />
                </div>
              ))}
            </div>
          ) : campanhas.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
              <Bell className="h-8 w-8 opacity-20" />
              <p className="text-sm">Nenhuma campanha enviada ainda.</p>
            </div>
          ) : (
            <>
              {/* Cabeçalho */}
              <div className="grid grid-cols-[auto_1fr_auto_auto_auto] gap-4 px-5 py-2.5 bg-muted/30 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                <span className="w-24">Ação</span>
                <span>Mensagem</span>
                <span className="w-32">Destino</span>
                <span className="w-16 text-center">Total</span>
                <span className="w-36 text-right">Enviado em</span>
              </div>
              <div className="divide-y divide-border/40">
                {campanhas.map(c => {
                  const a = acaoMeta(c.acao);
                  let destinos: {id: number; nome: string}[] = [];
                  try { destinos = JSON.parse(c.destinos_json); } catch { /**/ }
                  return (
                    <div key={c.id} className="grid grid-cols-[auto_1fr_auto_auto_auto] gap-4 px-5 py-3.5 items-center hover:bg-muted/20 transition-colors">
                      <div className="w-24">
                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium border ${a?.color ?? "bg-muted text-muted-foreground"}`}>
                          {a?.label ?? c.acao}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm truncate">{c.mensagem}</p>
                        {c.cargo_origem && (
                          <p className="text-xs text-muted-foreground">de: {c.cargo_origem}</p>
                        )}
                      </div>
                      <div className="w-32 flex flex-wrap gap-1">
                        {destinos.map(d => (
                          <Badge key={d.id} variant="outline" className="text-xs">{d.nome}</Badge>
                        ))}
                      </div>
                      <div className="w-16 text-center">
                        <span className="text-sm font-medium">{c.total_enviado}</span>
                      </div>
                      <div className="w-36 text-right">
                        <p className="text-xs text-muted-foreground">{c.criado_em}</p>
                        <p className="text-xs text-muted-foreground">{c.enviada_por_nome}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
