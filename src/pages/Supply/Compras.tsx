import { useEffect, useState } from "react";
import apiFetch from "@/lib/apiFetch";
import { Plus, Pencil, Trash2, ChevronDown, ChevronUp, Save, X, PackagePlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  planejado:   { label: "Planejado",    color: "bg-slate-100 text-slate-700" },
  firme:       { label: "Firme",        color: "bg-blue-100 text-blue-700" },
  embarcado:   { label: "Embarcado",    color: "bg-indigo-100 text-indigo-700" },
  em_transito: { label: "Em Trânsito",  color: "bg-yellow-100 text-yellow-700" },
  porto_seco:  { label: "Porto Seco",   color: "bg-orange-100 text-orange-700" },
  recebido:    { label: "Recebido",     color: "bg-green-100 text-green-700" },
  cancelado:   { label: "Cancelado",    color: "bg-red-100 text-red-700" },
};

function fmt(v?: number | null) {
  if (v == null) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Number(v));
}

function fmtDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-BR");
}

const emptyPlan = {
  referencia: "", descricao: "",
  data_pedido: "", data_prontidao_prevista: "", data_etd_prevista: "",
  data_eta_prevista: "", data_armazem_prevista: "",
  valor_fob_usd: 0, valor_invoice_brl: 0,
  status: "planejado", observacao: "",
  items: [] as { part_number: string; quantidade: number; custo_unitario_usd: number }[],
};

export default function Compras() {
  const [planos, setPlanos] = useState<any[]>([]);
  const [produtos, setProdutos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedDetail, setExpandedDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<any>(emptyPlan);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  async function carregar() {
    setLoading(true);
    try {
      const [pl, pr] = await Promise.all([
        apiFetch("/api/supply/purchase-plans"),
        apiFetch("/api/supply/product-configs"),
      ]);
      setPlanos(pl);
      setProdutos(pr);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { carregar(); }, []);

  async function expandir(id: number) {
    if (expandedId === id) { setExpandedId(null); setExpandedDetail(null); return; }
    setExpandedId(id);
    setLoadingDetail(true);
    try { setExpandedDetail(await apiFetch(`/api/supply/purchase-plans/${id}`)); } catch {}
    setLoadingDetail(false);
  }

  function abrirNovo() {
    setForm({ ...emptyPlan, items: [] });
    setEditingId(null);
    setModalOpen(true);
  }

  async function abrirEditar(id: number) {
    try {
      const data = await apiFetch(`/api/supply/purchase-plans/${id}`);
      setForm({ ...data, items: data.items ?? [] });
      setEditingId(id);
      setModalOpen(true);
    } catch {}
  }

  function addItem() {
    setForm((f: any) => ({
      ...f,
      items: [...(f.items ?? []), { part_number: "", quantidade: 0, custo_unitario_usd: 0 }],
    }));
  }

  function removeItem(idx: number) {
    setForm((f: any) => ({ ...f, items: f.items.filter((_: any, i: number) => i !== idx) }));
  }

  function setItemField(idx: number, key: string, value: any) {
    setForm((f: any) => {
      const items = [...f.items];
      items[idx] = { ...items[idx], [key]: value };
      // recalcular invoice_brl automático
      const totalUsd = items.reduce((s: number, it: any) => s + (Number(it.custo_unitario_usd ?? 0) * Number(it.quantidade ?? 0)), 0);
      return { ...f, items, valor_fob_usd: totalUsd };
    });
  }

  async function salvar() {
    setSaving(true);
    try {
      const url = editingId ? `/api/supply/purchase-plans/${editingId}` : "/api/supply/purchase-plans";
      const method = editingId ? "PUT" : "POST";
      await apiFetch(url, { method, body: JSON.stringify(form) });
      toast.success(editingId ? "Plano atualizado" : "Plano criado");
      setModalOpen(false);
      setExpandedId(null);
      carregar();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function cancelar(id: number) {
    if (!confirm("Cancelar este plano de compra?")) return;
    try { await apiFetch(`/api/supply/purchase-plans/${id}`, { method: "DELETE" }); } catch {}
    carregar();
  }

  // Totais
  const totalInvoice = planos.reduce((s, p) => s + Number(p.valor_invoice_brl ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Planos de Compra</h1>
          <p className="text-muted-foreground text-sm">Containers, invoices e datas de chegada</p>
        </div>
        <Button onClick={abrirNovo}>
          <Plus className="h-4 w-4 mr-2" /> Novo Plano
        </Button>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Object.entries(STATUS_LABELS).filter(([k]) => k !== "cancelado").map(([status, { label, color }]) => {
          const count = planos.filter(p => p.status === status).length;
          if (count === 0) return null;
          return (
            <Card key={status}>
              <CardContent className="pt-4">
                <Badge className={`text-xs ${color} mb-2`}>{label}</Badge>
                <p className="text-2xl font-bold">{count}</p>
                <p className="text-xs text-muted-foreground">
                  {fmt(planos.filter(p => p.status === status).reduce((s, p) => s + Number(p.valor_invoice_brl ?? 0), 0))}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {loading ? (
        <div className="text-center text-muted-foreground py-12">Carregando…</div>
      ) : planos.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            Nenhum plano de compra cadastrado.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {planos.map(p => {
            const statusInfo = STATUS_LABELS[p.status] ?? { label: p.status, color: "bg-gray-100 text-gray-700" };
            const expanded = expandedId === p.id;
            return (
              <Card key={p.id} className="overflow-hidden">
                <div
                  className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/30"
                  onClick={() => expandir(p.id)}
                >
                  <div className="flex items-center gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{p.referencia || `Plano #${p.id}`}</span>
                        <Badge className={`text-xs ${statusInfo.color}`}>{statusInfo.label}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{p.descricao || "Sem descrição"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right hidden md:block">
                      <p className="text-xs text-muted-foreground">ETA</p>
                      <p className="font-semibold text-sm">{fmtDate(p.data_eta_prevista)}</p>
                    </div>
                    <div className="text-right hidden md:block">
                      <p className="text-xs text-muted-foreground">Armazém</p>
                      <p className="font-semibold text-sm">{fmtDate(p.data_armazem_prevista)}</p>
                    </div>
                    <div className="text-right hidden md:block">
                      <p className="text-xs text-muted-foreground">Invoice</p>
                      <p className="font-semibold text-sm">{fmt(p.valor_invoice_brl)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">{p.total_itens ?? 0} SKUs · {p.total_unidades ?? 0} un</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); abrirEditar(p.id); }}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); cancelar(p.id); }}>
                        <Trash2 className="h-3 w-3 text-red-500" />
                      </Button>
                      {expanded ? <ChevronUp className="h-4 w-4 ml-1" /> : <ChevronDown className="h-4 w-4 ml-1" />}
                    </div>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t px-4 py-4 bg-muted/10 space-y-4">
                    {loadingDetail ? (
                      <p className="text-muted-foreground text-sm">Carregando detalhes…</p>
                    ) : expandedDetail ? (
                      <>
                        {/* Datas */}
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                          {[
                            ["Pedido", expandedDetail.data_pedido],
                            ["Prontidão", expandedDetail.data_prontidao_prevista],
                            ["ETD", expandedDetail.data_etd_prevista],
                            ["ETA", expandedDetail.data_eta_prevista],
                            ["Armazém", expandedDetail.data_armazem_prevista],
                          ].map(([label, date]) => (
                            <div key={label as string}>
                              <p className="text-xs text-muted-foreground">{label}</p>
                              <p className="font-semibold">{fmtDate(date as string)}</p>
                            </div>
                          ))}
                        </div>

                        {/* Itens */}
                        {expandedDetail.items?.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">Produtos</p>
                            <div className="space-y-1">
                              {expandedDetail.items.map((it: any) => (
                                <div key={it.id} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
                                  <div>
                                    <span className="font-mono text-xs text-muted-foreground">{it.part_number}</span>
                                    <p className="text-sm">{it.descricao_produto ?? "—"}</p>
                                  </div>
                                  <div className="text-right">
                                    <p className="font-semibold">{it.quantidade} un</p>
                                    <p className="text-xs text-muted-foreground">$ {Number(it.custo_unitario_usd ?? 0).toFixed(2)}/un</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Cashflow */}
                        {expandedDetail.cashflow?.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">Eventos Financeiros</p>
                            <div className="space-y-1">
                              {expandedDetail.cashflow.map((cf: any) => (
                                <div key={cf.id} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
                                  <div>
                                    <p className="text-sm">{cf.descricao}</p>
                                    <p className="text-xs text-muted-foreground">{fmtDate(cf.data_prevista)}</p>
                                  </div>
                                  <p className="font-semibold text-red-600">{fmt(cf.valor_brl)}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    ) : null}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Plano de Compra" : "Novo Plano de Compra"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            {/* Identificação */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Identificação</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Referência (ex: TSJN260123)</label>
                  <Input value={form.referencia} onChange={e => setForm((f: any) => ({ ...f, referencia: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
                  <Input value={form.descricao} onChange={e => setForm((f: any) => ({ ...f, descricao: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Status</label>
                  <Select value={form.status} onValueChange={v => setForm((f: any) => ({ ...f, status: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS_LABELS).map(([k, { label }]) => (
                        <SelectItem key={k} value={k}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Invoice Total (BRL)</label>
                  <Input type="number" value={form.valor_invoice_brl} onChange={e => setForm((f: any) => ({ ...f, valor_invoice_brl: Number(e.target.value) }))} />
                </div>
              </div>
            </div>

            {/* Datas */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Datas Logísticas</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {[
                  ["Pedido", "data_pedido"],
                  ["Prontidão", "data_prontidao_prevista"],
                  ["ETD", "data_etd_prevista"],
                  ["ETA", "data_eta_prevista"],
                  ["Armazém", "data_armazem_prevista"],
                ].map(([label, key]) => (
                  <div key={key}>
                    <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
                    <Input
                      type="date"
                      value={form[key] ? String(form[key]).slice(0, 10) : ""}
                      onChange={e => setForm((f: any) => ({ ...f, [key]: e.target.value || null }))}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Produtos */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Produtos</p>
                <Button size="sm" variant="outline" onClick={addItem}>
                  <PackagePlus className="h-3 w-3 mr-1" /> Adicionar
                </Button>
              </div>
              {(form.items ?? []).length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-4">Nenhum produto adicionado</p>
              ) : (
                <div className="space-y-2">
                  {(form.items ?? []).map((item: any, idx: number) => (
                    <div key={idx} className="grid grid-cols-7 gap-2 items-center">
                      <div className="col-span-3">
                        <Select
                          value={item.part_number}
                          onValueChange={v => {
                            const prod = produtos.find(p => p.part_number === v);
                            setItemField(idx, "part_number", v);
                            if (prod?.custo_fob_usd) setItemField(idx, "custo_unitario_usd", Number(prod.custo_fob_usd));
                          }}
                        >
                          <SelectTrigger className="text-xs h-8">
                            <SelectValue placeholder="Produto" />
                          </SelectTrigger>
                          <SelectContent>
                            {produtos.map(p => (
                              <SelectItem key={p.part_number} value={p.part_number}>
                                {p.part_number} — {p.descricao}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-1">
                        <Input
                          type="number" min={0} placeholder="Qtd"
                          value={item.quantidade}
                          onChange={e => setItemField(idx, "quantidade", Number(e.target.value))}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="col-span-2">
                        <Input
                          type="number" min={0} step="0.01" placeholder="Custo USD/un"
                          value={item.custo_unitario_usd}
                          onChange={e => setItemField(idx, "custo_unitario_usd", Number(e.target.value))}
                          className="h-8 text-xs"
                        />
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => removeItem(idx)} className="h-8 w-8 p-0">
                        <X className="h-3 w-3 text-red-500" />
                      </Button>
                    </div>
                  ))}
                  <p className="text-xs text-muted-foreground text-right">
                    FOB Total: $ {Number(form.valor_fob_usd ?? 0).toFixed(2)}
                  </p>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <Button onClick={salvar} disabled={saving} className="flex-1">
                <Save className="h-4 w-4 mr-2" />
                {saving ? "Salvando…" : "Salvar Plano"}
              </Button>
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
