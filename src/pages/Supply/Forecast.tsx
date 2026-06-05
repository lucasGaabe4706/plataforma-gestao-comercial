import { useEffect, useState } from "react";
import apiFetch from "@/lib/apiFetch";
import { Plus, Save, Pencil, Trash2, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function fmt(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

const STATUS_CORES: Record<string, string> = {
  rascunho: "bg-gray-100 text-gray-700",
  ativo: "bg-green-100 text-green-700",
  arquivado: "bg-slate-100 text-slate-500",
};

export default function Forecast() {
  const [forecasts, setForecasts] = useState<any[]>([]);
  const [produtos, setProdutos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [anoFiltro, setAnoFiltro] = useState(new Date().getFullYear());

  // Forecast selecionado p/ edição de itens
  const [forecastSel, setForecastSel] = useState<any>(null);
  const [forecastItems, setForecastItems] = useState<any[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // Modal novo forecast
  const [modalNovo, setModalNovo] = useState(false);
  const [formNovo, setFormNovo] = useState({ nome: "", ano: new Date().getFullYear(), descricao: "", status: "rascunho" });
  const [savingNovo, setSavingNovo] = useState(false);

  // Grid de edição: { [part_number]: { [mes]: { qty, price } } }
  const [grid, setGrid] = useState<Record<string, Record<number, { qty: string; price: string }>>>({});
  const [savingItems, setSavingItems] = useState(false);

  async function carregarForecasts() {
    setLoading(true);
    try {
      const data = await apiFetch("/api/supply/forecast");
      setForecasts(data.filter((f: any) => f.ano === anoFiltro));
    } catch {}
    setLoading(false);
  }

  async function carregarProdutos() {
    try { setProdutos(await apiFetch("/api/supply/product-configs/from-produtos")); } catch {}
  }

  useEffect(() => { carregarForecasts(); carregarProdutos(); }, [anoFiltro]);

  async function abrirForecast(id: number) {
    setLoadingItems(true);
    try {
      const data = await apiFetch(`/api/supply/forecast/${id}`);
      setForecastSel(data);
      // Monta grid inicial
      const g: Record<string, Record<number, { qty: string; price: string }>> = {};
      for (const prod of produtos) {
        g[prod.part_number] = {};
        for (let m = 1; m <= 12; m++) {
          const it = data.items?.find((i: any) => i.part_number === prod.part_number && i.mes === m);
          g[prod.part_number][m] = {
            qty: it ? String(it.quantidade_prevista) : "0",
            price: it?.preco_venda_unitario != null ? String(it.preco_venda_unitario) : String(prod.preco_venda_base ?? ""),
          };
        }
      }
      setGrid(g);
      setForecastItems(data.items ?? []);
    } catch {}
    setLoadingItems(false);
  }

  async function criarForecast() {
    if (!formNovo.nome) return toast.error("Nome obrigatório");
    setSavingNovo(true);
    try {
      await apiFetch("/api/supply/forecast", { method: "POST", body: JSON.stringify(formNovo) });
      toast.success("Forecast criado");
      setModalNovo(false);
      setFormNovo({ nome: "", ano: new Date().getFullYear(), descricao: "", status: "rascunho" });
      carregarForecasts();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSavingNovo(false);
    }
  }

  async function salvarItens() {
    if (!forecastSel) return;
    setSavingItems(true);
    try {
      const items: any[] = [];
      for (const pn of Object.keys(grid)) {
        for (let m = 1; m <= 12; m++) {
          const cell = grid[pn]?.[m];
          const qty = Number(cell?.qty ?? 0);
          const price = cell?.price ? Number(cell.price) : null;
          items.push({
            part_number: pn,
            mes: m,
            ano: forecastSel.ano,
            quantidade_prevista: qty,
            preco_venda_unitario: price,
          });
        }
      }
      await apiFetch(`/api/supply/forecast/${forecastSel.id}/items`, { method: "POST", body: JSON.stringify({ items }) });
      toast.success("Forecast salvo");
      carregarForecasts();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSavingItems(false);
    }
  }

  async function excluirForecast(id: number) {
    if (!confirm("Excluir este forecast?")) return;
    try { await apiFetch(`/api/supply/forecast/${id}`, { method: "DELETE" }); } catch {}
    if (forecastSel?.id === id) setForecastSel(null);
    carregarForecasts();
  }

  async function ativarForecast(id: number) {
    const fc = forecasts.find(f => f.id === id);
    if (!fc) return;
    try {
      await apiFetch(`/api/supply/forecast/${id}`, { method: "PUT", body: JSON.stringify({ ...fc, status: "ativo" }) });
      toast.success("Forecast ativado");
      carregarForecasts();
    } catch {}
  }

  // Totais por mês no grid
  const totaisMes: Record<number, { qty: number; fat: number }> = {};
  for (let m = 1; m <= 12; m++) {
    let qty = 0, fat = 0;
    for (const pn of Object.keys(grid)) {
      const cell = grid[pn]?.[m];
      const q = Number(cell?.qty ?? 0);
      const p = Number(cell?.price ?? 0);
      qty += q;
      fat += q * p;
    }
    totaisMes[m] = { qty, fat };
  }

  const anoAtual = new Date().getFullYear();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Forecast Comercial</h1>
          <p className="text-muted-foreground text-sm">Monte o mapa de vendas por mês e produto</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={String(anoFiltro)} onValueChange={v => setAnoFiltro(Number(v))}>
            <SelectTrigger className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[anoAtual - 1, anoAtual, anoAtual + 1].map(a => (
                <SelectItem key={a} value={String(a)}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => setModalNovo(true)}>
            <Plus className="h-4 w-4 mr-2" /> Novo Forecast
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Lista de forecasts */}
        <div className="lg:col-span-1 space-y-3">
          <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Forecasts {anoFiltro}</h2>
          {loading ? (
            <p className="text-muted-foreground text-sm">Carregando…</p>
          ) : forecasts.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground text-sm">
                Nenhum forecast para {anoFiltro}
              </CardContent>
            </Card>
          ) : (
            forecasts.map(fc => (
              <Card
                key={fc.id}
                className={`cursor-pointer transition-colors ${forecastSel?.id === fc.id ? "border-primary" : ""}`}
                onClick={() => abrirForecast(fc.id)}
              >
                <CardContent className="py-3 px-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-semibold text-sm">{fc.nome}</p>
                      <p className="text-xs text-muted-foreground">{fc.ano} · {fc.total_itens ?? 0} itens</p>
                      <p className="text-xs font-medium mt-1">{fmt(Number(fc.faturamento_total ?? 0))}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge className={`text-xs ${STATUS_CORES[fc.status] ?? ""}`}>{fc.status}</Badge>
                      <div className="flex gap-1 mt-1">
                        {fc.status !== "ativo" && (
                          <Button size="sm" variant="ghost" className="h-6 text-xs px-2"
                            onClick={e => { e.stopPropagation(); ativarForecast(fc.id); }}>
                            Ativar
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="h-6 px-1"
                          onClick={e => { e.stopPropagation(); excluirForecast(fc.id); }}>
                          <Trash2 className="h-3 w-3 text-red-500" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* Editor de itens */}
        <div className="lg:col-span-2">
          {!forecastSel ? (
            <Card>
              <CardContent className="py-16 text-center text-muted-foreground">
                Selecione um forecast para editar as quantidades
              </CardContent>
            </Card>
          ) : loadingItems ? (
            <Card>
              <CardContent className="py-16 text-center text-muted-foreground">Carregando itens…</CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <div>
                  <CardTitle className="text-base">{forecastSel.nome}</CardTitle>
                  <p className="text-xs text-muted-foreground">{forecastSel.ano} · Edite as quantidades e preços</p>
                </div>
                <Button onClick={salvarItens} disabled={savingItems}>
                  <Save className="h-4 w-4 mr-2" />
                  {savingItems ? "Salvando…" : "Salvar"}
                </Button>
              </CardHeader>
              <CardContent className="overflow-x-auto p-0">
                {produtos.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8 text-sm">
                    Nenhum produto configurado. Acesse Parâmetros primeiro.
                  </p>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-muted/50">
                        <th className="text-left px-3 py-2 font-semibold sticky left-0 bg-muted/50 min-w-[160px]">Produto</th>
                        {MESES.map((m, i) => (
                          <th key={i} className="text-center px-2 py-2 font-semibold min-w-[70px]">{m}</th>
                        ))}
                        <th className="text-right px-3 py-2 font-semibold min-w-[100px]">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {produtos.map(prod => {
                        const pn = prod.part_number;
                        const totalQty = Object.values(grid[pn] ?? {}).reduce((s, c) => s + Number(c.qty || 0), 0);
                        const totalFat = Object.entries(grid[pn] ?? {}).reduce((s, [, c]) => s + Number(c.qty || 0) * Number(c.price || 0), 0);
                        return (
                          <tr key={pn} className="border-t hover:bg-muted/20">
                            <td className="px-3 py-1 sticky left-0 bg-background">
                              <p className="font-mono text-[10px] text-muted-foreground">{pn}</p>
                              <p className="font-medium leading-tight truncate max-w-[140px]">{prod.descricao_latam ?? prod.descricao_apac ?? "—"}</p>
                            </td>
                            {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                              <td key={m} className="px-1 py-1 text-center">
                                <Input
                                  type="number"
                                  min={0}
                                  value={grid[pn]?.[m]?.qty ?? "0"}
                                  onChange={e => setGrid(g => ({
                                    ...g,
                                    [pn]: { ...(g[pn] ?? {}), [m]: { ...(g[pn]?.[m] ?? {}), qty: e.target.value } }
                                  }))}
                                  className="h-7 w-16 text-center text-xs px-1"
                                />
                              </td>
                            ))}
                            <td className="px-3 py-1 text-right">
                              <p className="font-semibold">{totalQty}</p>
                              <p className="text-muted-foreground">{fmt(totalFat)}</p>
                            </td>
                          </tr>
                        );
                      })}
                      {/* Totais */}
                      <tr className="border-t-2 bg-muted/30 font-semibold">
                        <td className="px-3 py-2 sticky left-0 bg-muted/30">TOTAL</td>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                          <td key={m} className="px-1 py-2 text-center">
                            <p>{totaisMes[m]?.qty ?? 0}</p>
                            <p className="text-muted-foreground font-normal text-[10px]">
                              {totaisMes[m]?.fat ? fmt(totaisMes[m].fat) : ""}
                            </p>
                          </td>
                        ))}
                        <td className="px-3 py-2 text-right">
                          {fmt(Object.values(totaisMes).reduce((s, m) => s + m.fat, 0))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Modal Novo Forecast */}
      <Dialog open={modalNovo} onOpenChange={setModalNovo}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Novo Forecast</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Nome *</label>
              <Input value={formNovo.nome} onChange={e => setFormNovo(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Forecast Q2 2026" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Ano *</label>
                <Input type="number" value={formNovo.ano} onChange={e => setFormNovo(f => ({ ...f, ano: Number(e.target.value) }))} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Status</label>
                <Select value={formNovo.status} onValueChange={v => setFormNovo(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rascunho">Rascunho</SelectItem>
                    <SelectItem value="ativo">Ativo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Descrição</label>
              <Input value={formNovo.descricao} onChange={e => setFormNovo(f => ({ ...f, descricao: e.target.value }))} />
            </div>
            <Button onClick={criarForecast} disabled={savingNovo} className="w-full">
              {savingNovo ? "Criando…" : "Criar Forecast"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
