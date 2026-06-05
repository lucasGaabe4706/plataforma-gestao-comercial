import { useEffect, useState, useCallback } from "react";
import apiFetch from "@/lib/apiFetch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ShoppingCart, AlertCircle, CalendarClock, PackageCheck,
  PackagePlus, Plus, Pencil, Trash2, ChevronDown, ChevronUp, Save, X,
} from "lucide-react";
import { toast } from "sonner";

// ─── helpers ────────────────────────────────────────────────────────────────

const MESES_NOME: Record<number, string> = {
  1:"Janeiro",2:"Fevereiro",3:"Março",4:"Abril",5:"Maio",6:"Junho",
  7:"Julho",8:"Agosto",9:"Setembro",10:"Outubro",11:"Novembro",12:"Dezembro",
};

const STATUS_PO: Record<string, { label: string; color: string }> = {
  planejado:   { label: "Planejado",   color: "bg-slate-100 text-slate-700" },
  firme:       { label: "Firme",       color: "bg-blue-100 text-blue-700" },
  embarcado:   { label: "Embarcado",   color: "bg-indigo-100 text-indigo-700" },
  em_transito: { label: "Em Trânsito", color: "bg-yellow-100 text-yellow-700" },
  porto_seco:  { label: "Porto Seco",  color: "bg-orange-100 text-orange-700" },
  recebido:    { label: "Recebido",    color: "bg-green-100 text-green-700" },
  cancelado:   { label: "Cancelado",   color: "bg-red-100 text-red-700" },
};

function fmt(v?: number | null) {
  if (v == null) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Number(v));
}
function fmtDate(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-BR");
}
function prazoStatus(prazo: string) {
  const diff = Math.ceil((new Date(prazo).getTime() - Date.now()) / 86400000);
  if (diff < 0)  return { label: "Atrasado", className: "bg-red-100 text-red-700" };
  if (diff <= 7)  return { label: `${diff}d`, className: "bg-orange-100 text-orange-700" };
  if (diff <= 30) return { label: `${diff}d`, className: "bg-yellow-100 text-yellow-700" };
  return { label: `${diff}d`, className: "bg-green-100 text-green-700" };
}

const emptyPO = {
  referencia: "", descricao: "",
  data_pedido: "", data_prontidao_prevista: "", data_etd_prevista: "",
  data_eta_prevista: "", data_armazem_prevista: "",
  valor_fob_usd: 0, valor_invoice_brl: 0, status: "planejado", observacao: "",
  percentual_pagamento_entrada: 30, percentual_pagamento_saldo: 70,
  prazo_pagamento_entrada_dias: 30, prazo_pagamento_saldo_dias: 150,
  prazo_pagamento_nacionalizacao_dias: 90,
  items: [] as { part_number: string; quantidade: number; custo_unitario_usd: number; custo_frete_usd: number; custo_nacionalizacao_usd: number; taxa_cambio: number }[],
};

// ─── componente ─────────────────────────────────────────────────────────────

export default function Necessidades() {
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);

  // dados
  const [comprasNec, setComprasNec]     = useState<any[]>([]);
  const [packComprar, setPackComprar]   = useState<any[]>([]);
  const [packNacional, setPackNacional] = useState<any[]>([]);
  const [planos, setPlanos]             = useState<any[]>([]);
  const [produtos, setProdutos]         = useState<any[]>([]);
  const [loading, setLoading]           = useState(true);

  // filtro dos POs
  const [filtroPO, setFiltroPO] = useState<"todos" | "planejado" | "a_caminho" | "desembaco" | "finalizar">("todos");

  // modal de alocação de item de pack em PO(s)
  const [allocModal, setAllocModal] = useState<{
    packItem: any;
    allocs: Record<number, { quantidade: string; custo_unitario_usd: string }>;
  } | null>(null);
  const [savingAlloc, setSavingAlloc] = useState(false);

  // detalhe de PO expandido
  const [expandedId, setExpandedId]       = useState<number | null>(null);
  const [expandedDetail, setExpandedDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // modal de PO
  const [modalOpen, setModalOpen]   = useState(false);
  const [poForm, setPoForm]         = useState<any>(emptyPO);
  const [editingPoId, setEditingPoId] = useState<number | null>(null);
  const [saving, setSaving]         = useState(false);

  // ─── carregamento ──────────────────────────────────────────────────────────

  const carregar = useCallback(async () => {
    setLoading(true);
    const [r1, r2, r3, r4, r5] = await Promise.allSettled([
      apiFetch(`/api/supply/plano-vendas/${ano}/compras-necessarias`),
      apiFetch(`/api/supply/pack-comprar/${ano}`),
      apiFetch(`/api/supply/pack-nacional/${ano}`),
      apiFetch("/api/supply/purchase-plans"),
      apiFetch("/api/supply/product-configs"),
    ]);
    setComprasNec(r1.status === "fulfilled" && Array.isArray(r1.value) ? r1.value : []);
    setPackComprar(r2.status === "fulfilled" && Array.isArray(r2.value) ? r2.value : []);
    setPackNacional(r3.status === "fulfilled" && Array.isArray(r3.value) ? r3.value : []);
    setPlanos(r4.status === "fulfilled" && Array.isArray(r4.value) ? r4.value : []);
    setProdutos(r5.status === "fulfilled" && Array.isArray(r5.value) ? r5.value : []);
    setLoading(false);
  }, [ano]);

  useEffect(() => { carregar(); }, [carregar]);

  // ─── PO helpers ────────────────────────────────────────────────────────────

  async function expandirPO(id: number) {
    if (expandedId === id) { setExpandedId(null); setExpandedDetail(null); return; }
    setExpandedId(id);
    setLoadingDetail(true);
    try { setExpandedDetail(await apiFetch(`/api/supply/purchase-plans/${id}`)); } catch {}
    setLoadingDetail(false);
  }

  function abrirNovaPO(itensPre?: { part_number: string; quantidade: number }[]) {
    setPoForm({
      ...emptyPO,
      items: (itensPre ?? []).map(i => ({
        part_number: i.part_number,
        quantidade: i.quantidade,
        custo_unitario_usd: 0,
        custo_frete_usd: 0,
        custo_nacionalizacao_usd: 0,
        taxa_cambio: 5.50,
      })),
    });
    setEditingPoId(null);
    setModalOpen(true);
  }

  async function abrirEditarPO(id: number) {
    try {
      const data = await apiFetch(`/api/supply/purchase-plans/${id}`);
      setPoForm({ ...data, items: data.items ?? [] });
      setEditingPoId(id);
      setModalOpen(true);
    } catch {}
  }

  function addItemPO() {
    setPoForm((f: any) => ({ ...f, items: [...(f.items ?? []), { part_number: "", quantidade: 0, custo_unitario_usd: 0 }] }));
  }

  function removeItemPO(idx: number) {
    setPoForm((f: any) => ({ ...f, items: f.items.filter((_: any, i: number) => i !== idx) }));
  }

  function setItemPO(idx: number, key: string, value: any) {
    setPoForm((f: any) => {
      const items = [...f.items];
      items[idx] = { ...items[idx], [key]: value };
      const totalUsd = items.reduce((s: number, it: any) => s + Number(it.custo_unitario_usd ?? 0) * Number(it.quantidade ?? 0), 0);
      return { ...f, items, valor_fob_usd: totalUsd };
    });
  }

  async function salvarPO() {
    setSaving(true);
    try {
      const url    = editingPoId ? `/api/supply/purchase-plans/${editingPoId}` : "/api/supply/purchase-plans";
      const method = editingPoId ? "PUT" : "POST";
      await apiFetch(url, { method, body: JSON.stringify(poForm) });
      toast.success(editingPoId ? "Plano atualizado" : "Plano criado");
      setModalOpen(false);
      setExpandedId(null);
      carregar();
    } catch (e: any) {
      toast.error(e.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  async function cancelarPO(id: number) {
    if (!confirm("Cancelar este plano de compra?")) return;
    try { await apiFetch(`/api/supply/purchase-plans/${id}`, { method: "DELETE" }); } catch {}
    carregar();
  }

  // ─── alocação de pack em PO ────────────────────────────────────────────────

  function abrirAllocModal(packItem: any) {
    const init: Record<number, { quantidade: string; custo_unitario_usd: string }> = {};
    const custoPadrao = String(
      Number(produtos.find((p: any) => p.part_number === packItem.part_number)?.custo_fob_usd ?? 0)
    );
    planos
      .filter(p => p.status !== "cancelado" && p.status !== "recebido")
      .forEach(p => { init[p.id] = { quantidade: "", custo_unitario_usd: custoPadrao }; });
    setAllocModal({ packItem, allocs: init });
  }

  async function salvarAlloc() {
    if (!allocModal) return;
    setSavingAlloc(true);
    try {
      const poIds = Object.keys(allocModal.allocs).map(Number).filter(id => {
        const a = allocModal.allocs[id];
        return parseInt(a.quantidade, 10) > 0;
      });
      if (poIds.length === 0) { toast.error("Insira pelo menos uma quantidade."); return; }
      await Promise.all(poIds.map(id =>
        apiFetch(`/api/supply/purchase-plans/${id}/items`, {
          method: "PATCH",
          body: JSON.stringify({
            items: [{
              part_number: allocModal.packItem.part_number,
              quantidade: parseInt(allocModal.allocs[id].quantidade, 10),
              custo_unitario_usd: parseFloat(allocModal.allocs[id].custo_unitario_usd) || 0,
            }],
          }),
        })
      ));
      toast.success("Alocado com sucesso");
      setAllocModal(null);
      carregar();
    } catch {
      toast.error("Erro ao alocar");
    } finally {
      setSavingAlloc(false);
    }
  }

  // ─── agrupamentos ──────────────────────────────────────────────────────────

  function agruparPorMes(lista: any[]) {
    const map: Record<number, any[]> = {};
    for (const item of lista) {
      if (!map[item.mes]) map[item.mes] = [];
      map[item.mes].push(item);
    }
    return Object.keys(map).map(Number).sort((a, b) => a - b).map(mes => ({ mes, itens: map[mes] }));
  }

  const gruposComprar  = agruparPorMes(packComprar);
  const gruposNacional = agruparPorMes(packNacional);

  const FILTROS_PO = [
    { key: "todos",      label: "Todos" },
    { key: "planejado",  label: "Planejado" },
    { key: "a_caminho",  label: "A caminho" },
    { key: "desembaco",  label: "Desembaraço" },
    { key: "finalizar",  label: "Finalizar" },
  ] as const;

  const STATUS_PO_FILTRO: Record<string, string[]> = {
    todos:     ["planejado","firme","embarcado","em_transito","porto_seco","recebido"],
    planejado: ["planejado"],
    a_caminho: ["firme","embarcado","em_transito"],
    desembaco: ["porto_seco"],
    finalizar: ["recebido"],
  };

  const planosFiltrados = planos.filter(p =>
    p.status !== "cancelado" && STATUS_PO_FILTRO[filtroPO].includes(p.status)
  );

  // POs disponíveis para alocação (não cancelados, não recebidos)
  const planosAlocaveis = planos.filter(p => p.status !== "cancelado" && p.status !== "recebido");

  return (
    <div className="space-y-8">
      {/* ── Cabeçalho ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Necessidades & Compras</h1>
          <p className="text-sm text-muted-foreground mt-1">Itens a comprar, a nacionalizar e pedidos de compra</p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={() => abrirNovaPO()}>
            <Plus className="h-4 w-4 mr-2" /> Novo Pedido
          </Button>
          <Select value={String(ano)} onValueChange={v => setAno(Number(v))}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[anoAtual - 1, anoAtual, anoAtual + 1].map(a => (
                <SelectItem key={a} value={String(a)}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading ? <p className="text-sm text-muted-foreground">Carregando...</p> : (
        <>
          {/* ══ Seção 1: Pack Comprar ══ */}
          {gruposComprar.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-red-600" />
                <h2 className="text-lg font-semibold">Pack Comprar</h2>
                <Badge className="bg-red-100 text-red-700 text-xs">Comprar</Badge>
                <p className="text-sm text-muted-foreground ml-1">Itens do plano sem cobertura — precisam de pedido de compra</p>
              </div>

              {gruposComprar.map(({ mes, itens }) => {
                const total = itens.reduce((s: number, i: any) => s + Number(i.valor_total ?? 0), 0);
                return (
                  <Card key={mes} className="border-red-200">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <CalendarClock className="h-4 w-4 text-red-600" />
                          {MESES_NOME[mes]} {ano}
                        </CardTitle>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground">{itens.length} {itens.length === 1 ? "item" : "itens"}</span>
                          {total > 0 && <span className="text-sm font-semibold text-red-600">{fmt(total)}</span>}
                          <Button
                            size="sm"
                            onClick={() => abrirNovaPO(itens.map((i: any) => ({ part_number: i.part_number, quantidade: i.precisa_comprar })))}
                          >
                            <PackagePlus className="h-3.5 w-3.5 mr-1" /> Criar PO
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-1">
                        <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-3 px-3 py-1">
                          <span className="text-xs text-muted-foreground uppercase">Produto</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">Planejado</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">Disponível</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">Precisa Comprar</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">Valor Est.</span>
                          <span />
                        </div>
                        {itens.map((item: any) => (
                          <div key={item.part_number} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-3 items-center px-3 py-2 rounded-lg hover:bg-red-50/50">
                            <div>
                              <p className="text-sm font-medium">{item.descricao || item.part_number}</p>
                              <p className="text-xs font-mono text-muted-foreground">{item.descricao ? item.part_number : ""}</p>
                            </div>
                            <span className="text-sm text-right font-mono">{Number(item.planejado).toLocaleString("pt-BR")}</span>
                            <span className="text-sm text-right font-mono text-muted-foreground">{Number(item.total_disponivel).toLocaleString("pt-BR")}</span>
                            <div className="flex items-center justify-end gap-1">
                              <AlertCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />
                              <span className="text-sm font-semibold text-red-600">{Number(item.precisa_comprar).toLocaleString("pt-BR")}</span>
                            </div>
                            <span className="text-sm text-right font-semibold">{fmt(item.valor_total)}</span>
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => abrirAllocModal(item)}>
                              Alocar em PO
                            </Button>
                          </div>
                        ))}
                        <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-3 items-center px-3 py-2 border-t mt-1">
                          <span className="text-sm font-semibold col-span-4 text-right">Total {MESES_NOME[mes]}</span>
                          <span className="text-sm font-bold text-red-600 text-right">{fmt(total)}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* ══ Seção 2: Pack Nacionalizar ══ */}
          {gruposNacional.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-blue-600" />
                <h2 className="text-lg font-semibold">Pack Nacionalizar</h2>
                <Badge className="bg-blue-100 text-blue-700 text-xs">Nacionalizar</Badge>
                <p className="text-sm text-muted-foreground ml-1">Itens do plano que precisam de nacionalização</p>
              </div>

              {gruposNacional.map(({ mes, itens }) => {
                const total = itens.reduce((s: number, i: any) => s + Number(i.valor_total ?? 0), 0);
                return (
                  <Card key={mes} className="border-blue-200">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <CalendarClock className="h-4 w-4 text-blue-600" />
                          {MESES_NOME[mes]} {ano}
                        </CardTitle>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground">{itens.length} {itens.length === 1 ? "item" : "itens"}</span>
                          {total > 0 && <span className="text-sm font-semibold text-blue-600">{fmt(total)}</span>}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-1">
                        <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr] gap-3 px-3 py-1">
                          <span className="text-xs text-muted-foreground uppercase">Produto</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">Planejado</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">Arm.+Nac.</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">Precisa Nac.</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">P/ Nac. disp.</span>
                          <span className="text-xs text-muted-foreground uppercase text-right">Valor</span>
                        </div>
                        {itens.map((item: any) => (
                          <div key={item.part_number} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr] gap-3 items-center px-3 py-2 rounded-lg hover:bg-blue-50/50">
                            <div>
                              <p className="text-sm font-medium">{item.descricao || item.part_number}</p>
                              <p className="text-xs font-mono text-muted-foreground">{item.descricao ? item.part_number : ""}</p>
                            </div>
                            <span className="text-sm text-right font-mono">{Number(item.planejado).toLocaleString("pt-BR")}</span>
                            <span className="text-sm text-right font-mono">{Number(item.disponivel_livre).toLocaleString("pt-BR")}</span>
                            <div className="flex items-center justify-end gap-1">
                              <AlertCircle className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                              <span className="text-sm font-semibold text-blue-600">{Number(item.precisa_nacionalizar).toLocaleString("pt-BR")}</span>
                            </div>
                            <span className={`text-sm text-right font-mono ${item.coberto_p_nac < item.precisa_nacionalizar ? "text-orange-500" : "text-green-600"}`}>
                              {Number(item.coberto_p_nac).toLocaleString("pt-BR")}
                              {item.deficit_sem_cobertura > 0 && (
                                <span className="text-xs text-orange-500 ml-1">(-{Number(item.deficit_sem_cobertura).toLocaleString("pt-BR")})</span>
                              )}
                            </span>
                            <span className="text-sm text-right font-semibold text-blue-700">{fmt(item.valor_total)}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {gruposComprar.length === 0 && gruposNacional.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground text-sm">
                Nenhuma necessidade de compra ou nacionalização para {ano}.
              </CardContent>
            </Card>
          )}

          {/* ══ Seção 3: Pedidos de Compra ══ */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <ShoppingCart className="h-5 w-5" />
              <h2 className="text-lg font-semibold">Pedidos de Compra</h2>
              {/* Filtros */}
              <div className="flex border rounded-md overflow-hidden ml-2">
                {FILTROS_PO.map(f => (
                  <button
                    key={f.key}
                    className={`px-3 py-1 text-xs font-medium border-l first:border-l-0 transition-colors ${
                      filtroPO === f.key ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"
                    }`}
                    onClick={() => setFiltroPO(f.key)}
                  >
                    {f.label}
                    {f.key !== "todos" && (
                      <span className="ml-1 opacity-60">
                        ({planos.filter(p => STATUS_PO_FILTRO[f.key].includes(p.status)).length})
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {planosFiltrados.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-muted-foreground text-sm">
                  Nenhum pedido de compra{filtroPO !== "todos" ? ` com filtro "${FILTROS_PO.find(f => f.key === filtroPO)?.label}"` : ""}.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {planosFiltrados.map(p => {
                  const si = STATUS_PO[p.status] ?? { label: p.status, color: "bg-gray-100 text-gray-700" };
                  const expanded = expandedId === p.id;
                  return (
                    <Card key={p.id} className="overflow-hidden">
                      <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/30" onClick={() => expandirPO(p.id)}>
                        <div className="flex items-center gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{p.referencia || `Pedido #${p.id}`}</span>
                              <Badge className={`text-xs ${si.color}`}>{si.label}</Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">{p.descricao || "Sem descrição"}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right hidden md:block">
                            <p className="text-xs text-muted-foreground">ETA</p>
                            <p className="text-sm font-semibold">{fmtDate(p.data_eta_prevista)}</p>
                          </div>
                          <div className="text-right hidden md:block">
                            <p className="text-xs text-muted-foreground">Armazém</p>
                            <p className="text-sm font-semibold">{fmtDate(p.data_armazem_prevista)}</p>
                          </div>
                          <div className="text-right hidden md:block">
                            <p className="text-xs text-muted-foreground">Invoice</p>
                            <p className="text-sm font-semibold">{fmt(p.valor_invoice_brl)}</p>
                          </div>
                          <p className="text-xs text-muted-foreground">{p.total_itens ?? 0} SKUs · {p.total_unidades ?? 0} un</p>
                          <div className="flex items-center gap-1">
                            <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); abrirEditarPO(p.id); }}>
                              <Pencil className="h-3 w-3" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); cancelarPO(p.id); }}>
                              <Trash2 className="h-3 w-3 text-red-500" />
                            </Button>
                            {expanded ? <ChevronUp className="h-4 w-4 ml-1" /> : <ChevronDown className="h-4 w-4 ml-1" />}
                          </div>
                        </div>
                      </div>

                      {expanded && (
                        <div className="border-t px-4 py-4 bg-muted/10 space-y-4">
                          {loadingDetail ? (
                            <p className="text-sm text-muted-foreground">Carregando...</p>
                          ) : expandedDetail ? (
                            <>
                              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                                {[["Pedido", expandedDetail.data_pedido],["Prontidão", expandedDetail.data_prontidao_prevista],["ETD", expandedDetail.data_etd_prevista],["ETA", expandedDetail.data_eta_prevista],["Armazém", expandedDetail.data_armazem_prevista]].map(([l, d]) => (
                                  <div key={l as string}>
                                    <p className="text-xs text-muted-foreground">{l}</p>
                                    <p className="font-semibold">{fmtDate(d as string)}</p>
                                  </div>
                                ))}
                              </div>
                              {expandedDetail.items?.length > 0 && (
                                <div>
                                  <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">Produtos</p>
                                  <div className="space-y-1">
                                    {expandedDetail.items.map((it: any) => (
                                      <div key={it.id} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
                                        <div>
                                          <span className="font-mono text-xs text-muted-foreground">{it.part_number}</span>
                                          <p>{it.descricao_produto ?? "—"}</p>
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
                              {expandedDetail.cashflow?.length > 0 && (
                                <div>
                                  <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">Eventos Financeiros</p>
                                  <div className="space-y-1">
                                    {expandedDetail.cashflow.map((cf: any) => (
                                      <div key={cf.id} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
                                        <div>
                                          <p>{cf.descricao}</p>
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
          </div>
        </>
      )}

      {/* ── Modal Alocação em PO ── */}
      <Dialog open={!!allocModal} onOpenChange={v => { if (!v) setAllocModal(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Alocar em Pedidos de Compra</DialogTitle>
          </DialogHeader>
          {allocModal && (
            <div className="space-y-4">
              {/* Item */}
              <div className="p-3 bg-muted/30 rounded-lg text-sm">
                <p className="font-semibold">{allocModal.packItem.descricao || allocModal.packItem.part_number}</p>
                <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                  <span className="font-mono">{allocModal.packItem.part_number}</span>
                  <span>Precisa comprar: <strong className="text-red-600">{Number(allocModal.packItem.precisa_comprar).toLocaleString("pt-BR")} un</strong></span>
                  {(() => {
                    const totalAlocado = Object.values(allocModal.allocs).reduce(
                      (s, a) => s + (parseInt(a.quantidade, 10) || 0), 0
                    );
                    return totalAlocado > 0 ? (
                      <span>Alocado: <strong className={totalAlocado >= allocModal.packItem.precisa_comprar ? "text-green-600" : "text-orange-500"}>{totalAlocado.toLocaleString("pt-BR")}</strong></span>
                    ) : null;
                  })()}
                </div>
              </div>

              {/* Lista de POs disponíveis */}
              {planosAlocaveis.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Nenhum pedido de compra disponível para alocação.
                  <br />Crie um pedido primeiro.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-[2fr_0.8fr_1fr_0.8fr] gap-3 px-2 py-1">
                    <span className="text-xs text-muted-foreground uppercase">Pedido</span>
                    <span className="text-xs text-muted-foreground uppercase">Status</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Qtd a alocar</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Custo USD/un</span>
                  </div>
                  {planosAlocaveis.map(po => {
                    const si = STATUS_PO[po.status] ?? { label: po.status, color: "bg-gray-100 text-gray-700" };
                    const alloc = allocModal.allocs[po.id] ?? { quantidade: "", custo_unitario_usd: "" };
                    return (
                      <div key={po.id} className="grid grid-cols-[2fr_0.8fr_1fr_0.8fr] gap-3 items-center px-2 py-2 rounded-lg hover:bg-muted/20">
                        <div>
                          <p className="text-sm font-medium">{po.referencia || `Pedido #${po.id}`}</p>
                          <p className="text-xs text-muted-foreground">{po.descricao || ""}</p>
                        </div>
                        <Badge className={`text-xs w-fit ${si.color}`}>{si.label}</Badge>
                        <Input
                          type="number" min={0} placeholder="0"
                          value={alloc.quantidade}
                          onChange={e => setAllocModal(prev => prev ? ({
                            ...prev,
                            allocs: { ...prev.allocs, [po.id]: { ...prev.allocs[po.id], quantidade: e.target.value } }
                          }) : null)}
                          className="h-7 text-xs text-right"
                        />
                        <Input
                          type="number" min={0} step="0.01" placeholder="0.00"
                          value={alloc.custo_unitario_usd}
                          onChange={e => setAllocModal(prev => prev ? ({
                            ...prev,
                            allocs: { ...prev.allocs, [po.id]: { ...prev.allocs[po.id], custo_unitario_usd: e.target.value } }
                          }) : null)}
                          className="h-7 text-xs text-right"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <Button onClick={salvarAlloc} disabled={savingAlloc} className="flex-1">
                  <Save className="h-4 w-4 mr-2" />
                  {savingAlloc ? "Salvando…" : "Alocar"}
                </Button>
                <Button variant="outline" onClick={() => setAllocModal(null)}>Cancelar</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Modal PO ── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingPoId ? "Editar Pedido de Compra" : "Novo Pedido de Compra"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            {/* Identificação */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Identificação</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Referência (ex: TSJN260123)</label>
                  <Input value={poForm.referencia} onChange={e => setPoForm((f: any) => ({ ...f, referencia: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
                  <Input value={poForm.descricao} onChange={e => setPoForm((f: any) => ({ ...f, descricao: e.target.value }))} />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Status</label>
                  <Select value={poForm.status} onValueChange={v => setPoForm((f: any) => ({ ...f, status: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS_PO).map(([k, { label }]) => (
                        <SelectItem key={k} value={k}>{label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Invoice Total (BRL)</label>
                  <Input type="number" value={poForm.valor_invoice_brl} onChange={e => setPoForm((f: any) => ({ ...f, valor_invoice_brl: Number(e.target.value) }))} />
                </div>
              </div>
            </div>

            {/* Condições de Pagamento */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Condições de Pagamento</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {[
                  ["Entrada %", "percentual_pagamento_entrada"],
                  ["Prazo entrada (dias)", "prazo_pagamento_entrada_dias"],
                  ["Saldo %", "percentual_pagamento_saldo"],
                  ["Prazo saldo (dias)", "prazo_pagamento_saldo_dias"],
                  ["Prazo nac. (dias)", "prazo_pagamento_nacionalizacao_dias"],
                ].map(([label, key]) => (
                  <div key={key}>
                    <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
                    <Input type="number" value={poForm[key]} onChange={e => setPoForm((f: any) => ({ ...f, [key]: Number(e.target.value) }))} className="h-8 text-sm" />
                  </div>
                ))}
              </div>
            </div>

            {/* Datas */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Datas Logísticas</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {[["Pedido","data_pedido"],["Prontidão","data_prontidao_prevista"],["ETD","data_etd_prevista"],["ETA","data_eta_prevista"],["Armazém","data_armazem_prevista"]].map(([label, key]) => (
                  <div key={key}>
                    <label className="text-xs text-muted-foreground mb-1 block">{label}</label>
                    <Input type="date" value={poForm[key] ? String(poForm[key]).slice(0, 10) : ""} onChange={e => setPoForm((f: any) => ({ ...f, [key]: e.target.value || null }))} />
                  </div>
                ))}
              </div>
            </div>

            {/* Produtos */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Produtos</p>
                <Button size="sm" variant="outline" onClick={addItemPO}>
                  <PackagePlus className="h-3 w-3 mr-1" /> Adicionar
                </Button>
              </div>
              {(poForm.items ?? []).length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-4">Nenhum produto adicionado</p>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-[2fr_0.6fr_0.7fr_0.7fr_0.7fr_0.6fr_auto] gap-2 px-1 py-0.5">
                    <span className="text-xs text-muted-foreground">Produto</span>
                    <span className="text-xs text-muted-foreground text-right">Qtd</span>
                    <span className="text-xs text-muted-foreground text-right">FOB USD/un</span>
                    <span className="text-xs text-muted-foreground text-right">Frete USD/un</span>
                    <span className="text-xs text-muted-foreground text-right">Nac. USD/un</span>
                    <span className="text-xs text-muted-foreground text-right">Câmbio</span>
                    <span />
                  </div>
                  {(poForm.items ?? []).map((item: any, idx: number) => (
                    <div key={idx} className="grid grid-cols-[2fr_0.6fr_0.7fr_0.7fr_0.7fr_0.6fr_auto] gap-2 items-center">
                      <Select value={item.part_number} onValueChange={v => setItemPO(idx, "part_number", v)}>
                        <SelectTrigger className="text-xs h-8"><SelectValue placeholder="Produto" /></SelectTrigger>
                        <SelectContent>
                          {produtos.map((p: any) => (
                            <SelectItem key={p.part_number} value={p.part_number}>
                              {p.part_number} — {p.descricao}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input type="number" min={0} placeholder="0" value={item.quantidade} onChange={e => setItemPO(idx, "quantidade", Number(e.target.value))} className="h-8 text-xs text-right" />
                      <Input type="number" min={0} step="0.01" placeholder="0.00" value={item.custo_unitario_usd} onChange={e => setItemPO(idx, "custo_unitario_usd", Number(e.target.value))} className="h-8 text-xs text-right" />
                      <Input type="number" min={0} step="0.01" placeholder="0.00" value={item.custo_frete_usd ?? 0} onChange={e => setItemPO(idx, "custo_frete_usd", Number(e.target.value))} className="h-8 text-xs text-right" />
                      <Input type="number" min={0} step="0.01" placeholder="0.00" value={item.custo_nacionalizacao_usd ?? 0} onChange={e => setItemPO(idx, "custo_nacionalizacao_usd", Number(e.target.value))} className="h-8 text-xs text-right" />
                      <Input type="number" min={0} step="0.01" placeholder="5.50" value={item.taxa_cambio ?? 5.50} onChange={e => setItemPO(idx, "taxa_cambio", Number(e.target.value))} className="h-8 text-xs text-right" />
                      <Button size="sm" variant="ghost" onClick={() => removeItemPO(idx)} className="h-8 w-8 p-0">
                        <X className="h-3 w-3 text-red-500" />
                      </Button>
                    </div>
                  ))}
                  <p className="text-xs text-muted-foreground text-right">FOB Total: $ {Number(poForm.valor_fob_usd ?? 0).toFixed(2)}</p>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <Button onClick={salvarPO} disabled={saving} className="flex-1">
                <Save className="h-4 w-4 mr-2" />
                {saving ? "Salvando…" : "Salvar Pedido"}
              </Button>
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
