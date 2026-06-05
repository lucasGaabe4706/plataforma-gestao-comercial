import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Save, Target, ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";

type Vendedor = { id_user: number; nome: string; cargo: string };
type Meta = { id: number; id_vendedor: number; mes_ano: string; meta_receita: number; nome: string; cargo: string };

const AVATAR_COLORS = [
  "bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-orange-500",
  "bg-rose-500", "bg-cyan-500", "bg-amber-500", "bg-pink-500",
];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }
function getInitials(nome: string) {
  return nome.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();
}

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);

function parseBRL(v: string): number | null {
  const clean = v.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(clean);
  return isNaN(n) ? null : n;
}

function mesLabel(mesAno: string) {
  const [ano, mes] = mesAno.split("-");
  const nomes = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  return `${nomes[Number(mes) - 1]}/${ano}`;
}

function offsetMes(mesAno: string, delta: number) {
  const [ano, mes] = mesAno.split("-").map(Number);
  const d = new Date(ano, mes - 1 + delta, 1);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}`;
}

function mesAtual() {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${m}`;
}

export default function MetasVendedores() {
  const [mes, setMes] = useState(mesAtual());
  const [metas, setMetas] = useState<Meta[]>([]);
  const [vendedores, setVendedores] = useState<Vendedor[]>([]);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);

  // Modal de criação/edição
  const [modalOpen, setModalOpen] = useState(false);
  const [editMeta, setEditMeta] = useState<Meta | null>(null);
  const [formVendedor, setFormVendedor] = useState<string>("");
  const [formMes, setFormMes] = useState(mes);
  const [formValor, setFormValor] = useState("");

  function carregarMetas(m: string) {
    setLoading(true);
    apiFetch(`/api/metas?mes=${m}`)
      .then((data) => { if (data?.ok) setMetas(data.metas ?? []); })
      .catch(() => toast.error("Erro ao carregar metas."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    apiFetch("/api/metas/vendedores")
      .then((data) => { if (data?.ok) setVendedores(data.vendedores ?? []); })
      .catch(() => {});
  }, []);

  useEffect(() => { carregarMetas(mes); }, [mes]);

  const vendedoresSemMeta = useMemo(() => {
    const comMeta = new Set(metas.map((m) => m.id_vendedor));
    return vendedores.filter((v) => !comMeta.has(v.id_user));
  }, [vendedores, metas]);

  function abrirNovaMeta() {
    setEditMeta(null);
    setFormVendedor(vendedoresSemMeta[0]?.id_user.toString() ?? "");
    setFormMes(mes);
    setFormValor("");
    setModalOpen(true);
  }

  function abrirEditarMeta(m: Meta) {
    setEditMeta(m);
    setFormVendedor(String(m.id_vendedor));
    setFormMes(m.mes_ano);
    setFormValor(String(m.meta_receita).replace(".", ","));
    setModalOpen(true);
  }

  async function salvarMeta() {
    const valor = parseBRL(formValor);
    if (!valor || valor <= 0) { toast.error("Informe um valor válido."); return; }
    if (!editMeta && !formVendedor) { toast.error("Selecione um vendedor."); return; }

    setSalvando(true);
    try {
      if (editMeta) {
        const r = await apiFetch(`/api/metas/${editMeta.id}`, {
          method: "PUT",
          body: JSON.stringify({ meta_receita: valor }),
        });
        if (!r?.ok) throw new Error(r?.error);
        toast.success("Meta atualizada.");
      } else {
        const r = await apiFetch("/api/metas", {
          method: "POST",
          body: JSON.stringify({ id_vendedor: Number(formVendedor), mes_ano: formMes, meta_receita: valor }),
        });
        if (!r?.ok) throw new Error(r?.error);
        toast.success("Meta criada.");
      }
      setModalOpen(false);
      carregarMetas(mes);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluirMeta(id: number, nome: string) {
    if (!confirm(`Remover meta de ${nome}?`)) return;
    try {
      const r = await apiFetch(`/api/metas/${id}`, { method: "DELETE" });
      if (!r?.ok) throw new Error(r?.error);
      toast.success("Meta removida.");
      setMetas((prev) => prev.filter((m) => m.id !== id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao remover.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Target className="h-6 w-6 text-primary" />
            Metas de Vendas
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Defina a meta mensal de cada vendedor.
          </p>
        </div>
        <Button onClick={abrirNovaMeta} className="gap-2 shrink-0" disabled={vendedoresSemMeta.length === 0}>
          <Plus className="h-4 w-4" /> Nova meta
        </Button>
      </div>

      {/* Navegação de mês */}
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setMes((m) => offsetMes(m, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium w-20 text-center">{mesLabel(mes)}</span>
        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setMes((m) => offsetMes(m, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        {mes !== mesAtual() && (
          <Button variant="ghost" size="sm" className="text-xs h-8" onClick={() => setMes(mesAtual())}>
            Mês atual
          </Button>
        )}
      </div>

      {/* Lista */}
      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        {loading ? (
          <div className="divide-y divide-border/40">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                <div className="h-10 w-10 rounded-full bg-muted shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-36 bg-muted rounded" />
                  <div className="h-2.5 w-20 bg-muted rounded" />
                </div>
                <div className="h-4 w-24 bg-muted rounded" />
              </div>
            ))}
          </div>
        ) : metas.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
            <Target className="h-10 w-10 opacity-20" />
            <p className="text-sm">Nenhuma meta definida para {mesLabel(mes)}.</p>
            <Button variant="outline" size="sm" onClick={abrirNovaMeta} disabled={vendedores.length === 0}>
              Definir meta
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-4 px-5 py-2.5 bg-muted/30">
              <div className="w-10" />
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Vendedor</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-32 text-right">Meta</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-20 text-right">Ações</span>
            </div>
            <div className="divide-y divide-border/40">
              {metas.map((m) => (
                <div key={m.id} className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-4 px-5 py-3.5 hover:bg-muted/20 transition-colors">
                  <div className={`h-10 w-10 rounded-full ${avatarColor(m.id_vendedor)} flex items-center justify-center shrink-0`}>
                    <span className="text-xs font-semibold text-white">{getInitials(m.nome)}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{m.nome}</p>
                    <Badge variant="outline" className="text-[10px] mt-0.5">{m.cargo}</Badge>
                  </div>
                  <div className="w-32 text-right">
                    <p className="text-sm font-semibold tabular-nums">{formatBRL(m.meta_receita)}</p>
                  </div>
                  <div className="w-20 flex items-center justify-end gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => abrirEditarMeta(m)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-rose-500 hover:bg-rose-500/10" onClick={() => excluirMeta(m.id, m.nome)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-border/40 bg-muted/20">
              <p className="text-xs text-muted-foreground">{metas.length} meta{metas.length !== 1 ? "s" : ""} definida{metas.length !== 1 ? "s" : ""}</p>
            </div>
          </>
        )}
      </div>

      {/* Modal criar/editar */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editMeta ? "Editar meta" : "Nova meta"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {!editMeta && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Vendedor</label>
                <Select value={formVendedor} onValueChange={setFormVendedor}>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="Selecionar vendedor" />
                  </SelectTrigger>
                  <SelectContent>
                    {vendedoresSemMeta.map((v) => (
                      <SelectItem key={v.id_user} value={String(v.id_user)}>{v.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {!editMeta && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Mês</label>
                <Input
                  type="month"
                  value={formMes}
                  onChange={(e) => setFormMes(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Valor da meta</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
                <Input
                  value={formValor}
                  onChange={(e) => setFormValor(e.target.value)}
                  placeholder="500.000"
                  className="pl-9 h-9 text-sm"
                  inputMode="decimal"
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={salvando}>
              Cancelar
            </Button>
            <Button onClick={salvarMeta} disabled={salvando} className="gap-2">
              <Save className="h-3.5 w-3.5" />
              {salvando ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
