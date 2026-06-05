import { useEffect, useState } from "react";
import apiFetch from "@/lib/apiFetch";
import { Plus, Pencil, ChevronDown, ChevronUp, Link2, AlertCircle, Eye, EyeOff } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

interface ProdutoMerged {
  // Do catálogo HubOS
  id_produto: number | null;
  part_number: string;
  descricao_latam: string | null;   // nome em português (de produtos)
  // Da config supply
  config_id: number | null;
  descricao_apac: string | null;    // nome em inglês (editável)
  preco_venda_base: number | null;
  custo_fob_usd: number | null;
  custo_frete_usd: number | null;
  custo_nacionalizacao_usd: number | null;
  taxa_cambio: number | null;
  custo_total_brl: number | null;
  percentual_pagamento_entrada: number | null;
  percentual_pagamento_saldo: number | null;
  prazo_pagamento_entrada_dias: number | null;
  prazo_pagamento_saldo_dias: number | null;
  prazo_pagamento_nacionalizacao_dias: number | null;
  prazo_embarque_dias: number | null;
  prazo_transito_dias: number | null;
  lead_time_total_dias: number | null;
  usar_override_manual: number | null;
  estoque_seguranca: number | null;
  ativo: number | null;
}

const emptyForm = {
  part_number: "",
  descricao_apac: "",
  preco_venda_base: "" as any,
  estoque_seguranca: 0,
  ativo: 1,
};

function fmt(v?: number | null) {
  if (v == null || isNaN(Number(v))) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 }).format(Number(v));
}

export default function Parametros() {
  const [produtos, setProdutos] = useState<ProdutoMerged[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<any>(emptyForm);
  const [editingConfigId, setEditingConfigId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [expandedPn, setExpandedPn] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "configurados" | "sem_config" | "ativos" | "inativos">("todos");
  const [toggling, setToggling] = useState<Set<string>>(new Set());

  async function carregar() {
    setLoading(true);
    try { setProdutos(await apiFetch("/api/supply/product-configs/from-produtos")); } catch {}
    setLoading(false);
  }

  async function toggleAtivo(p: ProdutoMerged) {
    setToggling(s => new Set(s).add(p.part_number));
    try {
      if (!p.config_id) {
        // Sem config: cria entrada mínima já ativa
        await apiFetch("/api/supply/product-configs", {
          method: "POST",
          body: JSON.stringify({ part_number: p.part_number, ativo: 1 }),
        });
        await carregar();
        toast.success("Produto ativado");
      } else {
        const novoAtivo = !isAtivo(p);
        await apiFetch(`/api/supply/product-configs/${p.config_id}/ativo`, {
          method: "PATCH",
          body: JSON.stringify({ ativo: novoAtivo }),
        });
        setProdutos(prev => prev.map(x =>
          x.config_id === p.config_id ? { ...x, ativo: novoAtivo ? 1 : 0 } : x
        ));
        toast.success(novoAtivo ? "Produto ativado" : "Produto inativado");
      }
    } catch {
      toast.error("Erro ao alterar status do produto");
    } finally {
      setToggling(s => { const n = new Set(s); n.delete(p.part_number); return n; });
    }
  }

  useEffect(() => { carregar(); }, []);

  function setField(key: string, value: any) {
    setForm((f: any) => ({ ...f, [key]: value }));
  }

  function abrirNovo() {
    setForm({ ...emptyForm });
    setEditingConfigId(null);
    setModalOpen(true);
  }

  function abrirConfigurar(p: ProdutoMerged) {
    if (p.config_id) {
      // já tem config — editar
      setForm({
        part_number: p.part_number,
        descricao_apac: p.descricao_apac ?? "",
        preco_venda_base: p.preco_venda_base ?? "",
        estoque_seguranca: p.estoque_seguranca ?? 0,
        ativo: p.ativo ?? 1,
      });
      setEditingConfigId(p.config_id);
    } else {
      // novo config a partir do produto do catálogo
      setForm({ ...emptyForm, part_number: p.part_number, descricao_apac: "" });
      setEditingConfigId(null);
    }
    setModalOpen(true);
  }

  async function salvar() {
    if (!form.part_number?.trim()) return toast.error("Part number obrigatório");
    setSaving(true);
    try {
      if (editingConfigId) {
        await apiFetch(`/api/supply/product-configs/${editingConfigId}`, { method: "PUT", body: JSON.stringify(form) });
      } else {
        await apiFetch("/api/supply/product-configs", { method: "POST", body: JSON.stringify(form) });
      }
      toast.success("Configuração salva");
      setModalOpen(false);
      carregar();
    } catch (e: any) {
      toast.error(e?.error || e?.message || "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  const isAtivo = (p: any) => Number(p.ativo) === 1;

  const filtrados = produtos.filter(p => {
    if (filtro === "configurados" && !p.config_id) return false;
    if (filtro === "sem_config" && p.config_id) return false;
    if (filtro === "ativos" && !(p.config_id && isAtivo(p))) return false;
    if (filtro === "inativos" && !(p.config_id && !isAtivo(p))) return false;
    if (!busca) return true;
    const q = busca.toLowerCase();
    return (
      p.part_number.toLowerCase().includes(q) ||
      (p.descricao_latam ?? "").toLowerCase().includes(q) ||
      (p.descricao_apac ?? "").toLowerCase().includes(q)
    );
  });

  const totalConfigurados = produtos.filter(p => p.config_id).length;
  const totalSemConfig = produtos.filter(p => !p.config_id).length;
  const totalAtivos = produtos.filter(p => p.config_id && isAtivo(p)).length;
  const totalInativos = produtos.filter(p => p.config_id && !isAtivo(p)).length;


  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Parâmetros de Produtos</h1>
          <p className="text-muted-foreground text-sm">Custos, prazos e descrições APAC por produto</p>
        </div>
        <Button onClick={abrirNovo} size="sm">
          <Plus className="h-4 w-4 mr-2" /> Novo
        </Button>
      </div>

      {/* Resumo */}
      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={() => setFiltro("todos")}
          className={`text-xs px-3 py-1.5 rounded-full border transition ${filtro === "todos" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
        >
          Todos ({produtos.length})
        </button>
        <button
          onClick={() => setFiltro("configurados")}
          className={`text-xs px-3 py-1.5 rounded-full border transition ${filtro === "configurados" ? "bg-green-600 text-white border-green-600" : "border-border text-muted-foreground hover:text-foreground"}`}
        >
          Configurados ({totalConfigurados})
        </button>
        <button
          onClick={() => setFiltro("sem_config")}
          className={`text-xs px-3 py-1.5 rounded-full border transition ${filtro === "sem_config" ? "bg-orange-500 text-white border-orange-500" : "border-border text-muted-foreground hover:text-foreground"}`}
        >
          Sem config ({totalSemConfig})
        </button>
        <button
          onClick={() => setFiltro("ativos")}
          className={`text-xs px-3 py-1.5 rounded-full border transition ${filtro === "ativos" ? "bg-blue-600 text-white border-blue-600" : "border-border text-muted-foreground hover:text-foreground"}`}
        >
          Ativos ({totalAtivos})
        </button>
        <button
          onClick={() => setFiltro("inativos")}
          className={`text-xs px-3 py-1.5 rounded-full border transition ${filtro === "inativos" ? "bg-slate-500 text-white border-slate-500" : "border-border text-muted-foreground hover:text-foreground"}`}
        >
          Inativos ({totalInativos})
        </button>
        <Input
          placeholder="Buscar por part number ou descrição..."
          value={busca}
          onChange={e => setBusca(e.target.value)}
          className="w-64 h-8 text-sm ml-auto"
        />
      </div>

      {loading ? (
        <div className="text-center text-muted-foreground py-16">Carregando produtos…</div>
      ) : filtrados.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground text-sm">Nenhum produto encontrado.</CardContent></Card>
      ) : (
        <div className="space-y-2">
          {filtrados.map(p => {
            const expanded = expandedPn === p.part_number;
            const temConfig = !!p.config_id;
            const temLatam = !!p.descricao_latam;
            const temApac = !!p.descricao_apac;

            return (
              <Card key={p.part_number} className={`${!temConfig ? "border-dashed opacity-80" : ""}`}>
                <CardContent className="p-0">
                  {/* Linha principal */}
                  <div className="flex items-center gap-3 px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs text-muted-foreground">{p.part_number}</span>
                        {temConfig && temLatam && (
                          <Badge variant="outline" className="text-[10px] text-green-700 border-green-300">
                            <Link2 className="h-2.5 w-2.5 mr-1" />vinculado
                          </Badge>
                        )}
                        {!temConfig && (
                          <Badge variant="outline" className="text-[10px] text-orange-600 border-orange-300">
                            sem config supply
                          </Badge>
                        )}
                        {!temApac && temConfig && (
                          <Badge variant="outline" className="text-[10px] text-yellow-600 border-yellow-300">
                            <AlertCircle className="h-2.5 w-2.5 mr-1" />sem desc. APAC
                          </Badge>
                        )}
                      </div>

                      {/* Descrição LATAM */}
                      {temLatam ? (
                        <p className="text-sm font-medium mt-0.5 truncate">{p.descricao_latam}</p>
                      ) : (
                        <p className="text-xs text-muted-foreground mt-0.5 italic">Produto não cadastrado no catálogo HubOS</p>
                      )}

                      {/* Descrição APAC */}
                      {temApac && (
                        <p className="text-xs text-muted-foreground truncate">{p.descricao_apac}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={toggling.has(p.part_number)}
                        onClick={() => toggleAtivo(p)}
                        className={isAtivo(p)
                          ? "border-blue-300 text-blue-700 hover:bg-blue-50 hover:text-blue-800"
                          : "border-slate-300 text-slate-500 hover:bg-slate-50"}
                      >
                        {isAtivo(p)
                          ? <><Eye className="h-3.5 w-3.5 mr-1" />Ativo</>
                          : <><EyeOff className="h-3.5 w-3.5 mr-1" />Inativo</>}
                      </Button>
                      <Button
                        size="sm" variant={temConfig ? "ghost" : "outline"}
                        onClick={() => abrirConfigurar(p)}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" />
                        {temConfig ? "Editar" : "Configurar"}
                      </Button>
                      {temConfig && (
                        <button
                          onClick={() => setExpandedPn(expanded ? null : p.part_number)}
                          className="p-1.5 rounded hover:bg-muted text-muted-foreground"
                        >
                          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Detalhe expandido */}
                  {expanded && temConfig && (
                    <div className="border-t px-4 py-3 grid grid-cols-2 md:grid-cols-3 gap-3 text-xs bg-muted/20">
                      <div>
                        <p className="text-muted-foreground mb-0.5">Descrição APAC</p>
                        <p className="font-medium">{p.descricao_apac || "—"}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground mb-0.5">Preço venda base</p>
                        <p className="font-medium">{fmt(p.preco_venda_base)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground mb-0.5">Estoque segurança</p>
                        <p className="font-medium">{p.estoque_seguranca ?? 0} un.</p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingConfigId ? "Editar Configuração" : "Nova Configuração"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {/* Part Number (read-only) */}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Part Number</label>
              <Input
                value={form.part_number}
                onChange={e => setField("part_number", e.target.value)}
                disabled={!!editingConfigId}
                placeholder="Ex: 60160001"
                className="mt-1"
              />
            </div>

            {/* Descrição APAC */}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Descrição APAC (inglês)</label>
              <Input
                value={form.descricao_apac}
                onChange={e => setField("descricao_apac", e.target.value)}
                placeholder="Ex: EV CHARGER DC STATION 60KW CCS2..."
                className="mt-1"
              />
            </div>

            {/* Preço de venda */}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Preço de Venda Base (R$)</label>
              <Input
                type="number" step="0.01"
                value={form.preco_venda_base}
                onChange={e => setField("preco_venda_base", e.target.value)}
                className="mt-1 h-9 text-sm"
                placeholder="Opcional"
              />
            </div>

            {/* Estoque de segurança */}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Estoque de Segurança (colchão)</label>
              <div className="flex items-center gap-3 mt-1">
                <Input
                  type="number" min={0}
                  value={form.estoque_seguranca}
                  onChange={e => setField("estoque_seguranca", e.target.value)}
                  className="w-36 h-9 text-sm"
                  placeholder="0"
                />
                <p className="text-xs text-muted-foreground">unidades reservadas no armazém (não entram no Mix)</p>
              </div>
            </div>

            {/* Visibilidade no mix */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Visibilidade no Mix de Produtos</p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setField("ativo", 1)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-sm transition ${form.ativo ? "bg-blue-600 text-white border-blue-600" : "border-border text-muted-foreground hover:text-foreground"}`}
                >
                  <Eye className="h-3.5 w-3.5" /> Ativo
                </button>
                <button
                  type="button"
                  onClick={() => setField("ativo", 0)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-sm transition ${!form.ativo ? "bg-slate-500 text-white border-slate-500" : "border-border text-muted-foreground hover:text-foreground"}`}
                >
                  <EyeOff className="h-3.5 w-3.5" /> Inativo
                </button>
                <p className="text-xs text-muted-foreground">
                  {form.ativo ? "Aparece no mix de produtos em /supply/vendas" : "Não aparece no mix de produtos"}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
              <Button onClick={salvar} disabled={saving}>
                {saving ? "Salvando…" : "Salvar"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
