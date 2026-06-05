import { useEffect, useState } from "react";
import apiFetch from "@/lib/apiFetch";
import { AlertTriangle, CheckCircle2, TrendingDown, Package } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function fmt(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

export default function Projecao() {
  const [ano, setAno] = useState(new Date().getFullYear());
  const [forecastId, setForecastId] = useState<string>("auto");
  const [forecasts, setForecasts] = useState<any[]>([]);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [modo, setModo] = useState<"unidades" | "faturamento">("unidades");

  async function carregarForecasts() {
    try { setForecasts(await apiFetch("/api/supply/forecast")); } catch {}
  }

  async function carregarProjecao() {
    setLoading(true);
    const fid = forecastId !== "auto" ? `&forecast_id=${forecastId}` : "";
    try { setData(await apiFetch(`/api/supply/projecao?ano=${ano}${fid}`)); } catch {}
    setLoading(false);
  }

  useEffect(() => { carregarForecasts(); }, []);
  useEffect(() => { carregarProjecao(); }, [ano, forecastId]);

  const anoAtual = new Date().getFullYear();
  const produtos: any[] = data?.produtos ?? [];
  const kpis = data?.kpis ?? {};

  const produtosComDados = produtos.filter(p =>
    Object.values(p.meses).some((m: any) => m.demanda > 0 || m.entradas > 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Projeção Mensal</h1>
          <p className="text-muted-foreground text-sm">Saldo, ruptura e necessidade de compra por produto</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Select value={String(ano)} onValueChange={v => setAno(Number(v))}>
            <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[anoAtual - 1, anoAtual, anoAtual + 1].map(a => (
                <SelectItem key={a} value={String(a)}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={forecastId} onValueChange={setForecastId}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Forecast" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Forecast ativo</SelectItem>
              {forecasts.map(f => (
                <SelectItem key={f.id} value={String(f.id)}>{f.nome} ({f.ano})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex rounded-md border overflow-hidden">
            <Button
              size="sm" variant={modo === "unidades" ? "secondary" : "ghost"}
              className="rounded-none"
              onClick={() => setModo("unidades")}
            >Unidades</Button>
            <Button
              size="sm" variant={modo === "faturamento" ? "secondary" : "ghost"}
              className="rounded-none"
              onClick={() => setModo("faturamento")}
            >Faturamento</Button>
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground mb-1">Fat. Previsto Total</p>
            <p className="text-lg font-bold">{fmt(kpis.faturamento_previsto_total ?? 0)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground mb-1">Demanda Total</p>
            <p className="text-lg font-bold">{(kpis.total_demanda_prevista ?? 0).toLocaleString("pt-BR")} un</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground mb-1">Entradas Previstas</p>
            <p className="text-lg font-bold">{(kpis.total_entradas_previstas ?? 0).toLocaleString("pt-BR")} un</p>
          </CardContent>
        </Card>
        <Card className={kpis.produtos_com_ruptura > 0 ? "border-red-300" : "border-green-300"}>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              {kpis.produtos_com_ruptura > 0
                ? <AlertTriangle className="h-4 w-4 text-red-500" />
                : <CheckCircle2 className="h-4 w-4 text-green-500" />
              }
              <p className="text-xs text-muted-foreground">Produtos em Ruptura</p>
            </div>
            <p className={`text-lg font-bold ${kpis.produtos_com_ruptura > 0 ? "text-red-600" : "text-green-600"}`}>
              {kpis.produtos_com_ruptura ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <div className="text-center text-muted-foreground py-16">Calculando projeção…</div>
      ) : produtosComDados.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            Nenhum dado de forecast ou compras encontrado para {ano}.
            <br />
            <span className="text-sm">Cadastre um forecast ativo e/ou planos de compra.</span>
          </CardContent>
        </Card>
      ) : (
        <TooltipProvider>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-muted/50 border-b">
                  <th className="text-left px-3 py-3 font-semibold sticky left-0 bg-muted/50 min-w-[180px]">Produto</th>
                  <th className="text-right px-2 py-3 font-semibold min-w-[60px]">Estoque</th>
                  {MESES.map((m, i) => {
                    const isRuptura = (kpis.meses_com_ruptura ?? []).includes(i + 1);
                    return (
                      <th key={i} className={`text-center px-1 py-3 font-semibold min-w-[72px] ${isRuptura ? "bg-red-50 text-red-700" : ""}`}>
                        {m}
                        {isRuptura && <AlertTriangle className="h-2.5 w-2.5 inline ml-0.5 text-red-500" />}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {produtosComDados.map(p => (
                  <tr key={p.part_number} className="border-b hover:bg-muted/20">
                    <td className="px-3 py-2 sticky left-0 bg-background">
                      <p className="font-mono text-[10px] text-muted-foreground">{p.part_number}</p>
                      <p className="font-medium text-xs leading-tight">{p.descricao}</p>
                    </td>
                    <td className="px-2 py-2 text-right">
                      <span className="font-semibold">{p.estoque_atual}</span>
                      {p.em_negociacao > 0 && (
                        <p className="text-[10px] text-muted-foreground">-{p.em_negociacao} neg.</p>
                      )}
                    </td>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(m => {
                      const mes = p.meses[m];
                      const isRuptura = mes?.ruptura;
                      const temEntrada = mes?.entradas > 0;
                      const temDemanda = mes?.demanda > 0;

                      return (
                        <td key={m} className={`px-1 py-2 text-center ${isRuptura ? "bg-red-50" : ""}`}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div className="cursor-default">
                                {modo === "unidades" ? (
                                  <>
                                    {temEntrada && (
                                      <p className="text-green-600 font-semibold">+{mes.entradas}</p>
                                    )}
                                    {temDemanda && (
                                      <p className="text-slate-600">{mes.demanda}</p>
                                    )}
                                    <p className={`font-bold ${isRuptura ? "text-red-600" : "text-slate-700"}`}>
                                      {isRuptura && <span>⚠ </span>}
                                      {mes?.saldo ?? "—"}
                                    </p>
                                  </>
                                ) : (
                                  <>
                                    {temDemanda ? (
                                      <p className={`font-medium ${isRuptura ? "text-red-600" : "text-slate-700"}`}>
                                        {fmt(mes.faturamento_previsto)}
                                      </p>
                                    ) : (
                                      <p className="text-muted-foreground">—</p>
                                    )}
                                  </>
                                )}
                              </div>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs max-w-[200px]">
                              <p className="font-semibold mb-1">{p.descricao} · {MESES[m-1]}/{ano}</p>
                              <p>Demanda: <strong>{mes?.demanda ?? 0} un</strong></p>
                              <p>Entradas: <strong className="text-green-600">{mes?.entradas ?? 0} un</strong></p>
                              <p>Saldo: <strong className={isRuptura ? "text-red-600" : ""}>{mes?.saldo ?? 0} un</strong></p>
                              {mes?.faturamento_previsto > 0 && (
                                <p>Fat. previsto: <strong>{fmt(mes.faturamento_previsto)}</strong></p>
                              )}
                              {isRuptura && (
                                <p className="text-red-600 font-semibold mt-1">
                                  ⚠ RUPTURA: faltam {Math.abs(mes.saldo)} un
                                </p>
                              )}
                              {mes?.planos?.length > 0 && (
                                <div className="mt-1 border-t pt-1">
                                  {mes.planos.map((pl: any, i: number) => (
                                    <p key={i} className="text-green-700">{pl.referencia}: +{pl.quantidade}</p>
                                  ))}
                                </div>
                              )}
                            </TooltipContent>
                          </Tooltip>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Linha de faturamento total */}
                {modo === "faturamento" && (
                  <tr className="border-t-2 bg-muted/30 font-semibold">
                    <td className="px-3 py-2 sticky left-0 bg-muted/30 text-sm">TOTAL FAT.</td>
                    <td />
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(m => {
                      const total = produtosComDados.reduce((s, p) => s + (p.meses[m]?.faturamento_previsto ?? 0), 0);
                      return (
                        <td key={m} className="px-1 py-2 text-center text-sm">
                          {total > 0 ? fmt(total) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Legenda */}
          <div className="flex items-center gap-4 text-xs text-muted-foreground mt-2">
            <span className="flex items-center gap-1"><span className="text-green-600 font-semibold">+N</span> Entradas previstas (planos de compra)</span>
            <span className="flex items-center gap-1"><span className="text-slate-600">N</span> Demanda (forecast)</span>
            <span className="flex items-center gap-1"><span className="font-bold">N</span> Saldo acumulado</span>
            <span className="flex items-center gap-1"><span className="text-red-600 font-bold">⚠ N</span> Ruptura</span>
          </div>
        </TooltipProvider>
      )}
    </div>
  );
}
