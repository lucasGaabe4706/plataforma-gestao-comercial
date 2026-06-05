import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import apiFetch from "@/lib/apiFetch";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import {
  Target, Warehouse, ShoppingCart, Wallet, PackageCheck,
  AlertCircle, TrendingUp, ArrowRight, RefreshCw, CheckCircle2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function fmt(v?: number | null) {
  if (!v) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Number(v));
}
function fmtDt(s?: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default function SupplyDashboard() {
  const navigate = useNavigate();
  const anoAtual = new Date().getFullYear();
  const mesAtual = new Date().getMonth() + 1;
  const [ano, setAno] = useState(anoAtual);
  const [loading, setLoading] = useState(true);

  // Dados de cada seção
  const [meta, setMeta]           = useState<any>(null);
  const [estoqueStatus, setEstoqueStatus] = useState<any>(null);
  const [packComprar, setPackComprar]   = useState<any[]>([]);
  const [packNacional, setPackNacional] = useState<any[]>([]);
  const [financeiro, setFinanceiro]     = useState<any[]>([]);
  const [comite, setComite]             = useState<any>(null);
  const [planos, setPlanos]             = useState<any[]>([]);

  const carregar = useCallback(async () => {
    setLoading(true);
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const [r1,r2,r3,r4,r5,r6,r7] = await Promise.allSettled([
      apiFetch(`/api/supply/metas/${ano}`),
      apiFetch(`/api/supply/estoque/status`),
      apiFetch(`/api/supply/pack-comprar/${ano}`),
      apiFetch(`/api/supply/pack-nacional/${ano}`),
      apiFetch(`/api/supply/financeiro/${ano}`),
      apiFetch(`/api/supply/comite/${ano}`),
      apiFetch(`/api/supply/purchase-plans`),
    ]);
    if (r1.status === "fulfilled") setMeta(r1.value);
    if (r2.status === "fulfilled") setEstoqueStatus(r2.value);
    if (r3.status === "fulfilled" && Array.isArray(r3.value)) setPackComprar(r3.value);
    if (r4.status === "fulfilled" && Array.isArray(r4.value)) setPackNacional(r4.value);
    if (r5.status === "fulfilled" && Array.isArray(r5.value)) setFinanceiro(r5.value);
    if (r6.status === "fulfilled") setComite(r6.value);
    if (r7.status === "fulfilled" && Array.isArray(r7.value)) setPlanos(r7.value);
    setLoading(false);
  }, [ano]);

  useEffect(() => { carregar(); }, [carregar]);

  // ── KPIs derivados ──────────────────────────────────────────────────────────

  const metaAnual   = Number(meta?.meta_anual ?? 0);
  const faturado    = Number(meta?.faturado_real ?? 0);
  const falta       = Math.max(0, metaAnual - faturado);
  const pctMeta     = metaAnual > 0 ? (faturado / metaAnual) * 100 : 0;

  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const totalVencido  = financeiro.filter(e => e.status === "pendente" && new Date(e.data_prevista) < hoje).reduce((s,e) => s + Number(e.valor_brl ?? 0), 0);
  const totalPendente = financeiro.filter(e => e.status === "pendente").reduce((s,e) => s + Number(e.valor_brl ?? 0), 0);
  const totalPago     = financeiro.filter(e => e.status === "pago").reduce((s,e) => s + Number(e.valor_brl ?? 0), 0);

  const valorPackComprar  = packComprar.reduce((s,i) => s + Number(i.valor_total ?? 0), 0);
  const valorPackNacional = packNacional.reduce((s,i) => s + Number(i.valor_total ?? 0), 0);

  const planosAtivos = planos.filter(p => !["cancelado","recebido"].includes(p.status));
  const planosEmTransito = planos.filter(p => ["firme","embarcado","em_transito","porto_seco"].includes(p.status));

  // Gráfico: realizado (SAP) em azul, planejado em laranja
  const chartData = (comite?.meses ?? []).map((m: any) => ({
    mes: MESES[m.mes - 1],
    receita: m.realizado?.receita > 0 ? m.realizado.receita : m.planejado?.receita ?? 0,
    ehPlano: !(m.realizado?.receita > 0),
  }));

  // Receita YTD SAP e margem (usa m.realizado)
  const receitaYtd = (comite?.meses ?? []).reduce((s: number, m: any) => s + (m.realizado?.receita ?? 0), 0);
  const margemYtd  = (comite?.meses ?? []).reduce((s: number, m: any) => s + (m.realizado?.margem  ?? 0), 0);
  const margemPct  = receitaYtd > 0 ? (margemYtd / receitaYtd) * 100 : 0;

  if (loading) return <div className="flex items-center justify-center h-64 text-muted-foreground">Carregando…</div>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Supply Chain</h1>
          <p className="text-muted-foreground text-sm mt-1">Visão integrada de vendas, estoque, compras e financeiro</p>
        </div>
        <Select value={String(ano)} onValueChange={v => setAno(Number(v))}>
          <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[anoAtual-1, anoAtual, anoAtual+1].map(a => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* ── Linha 1: KPIs principais ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Meta Anual */}
        <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => navigate("/supply/vendas")}>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Target className="h-3.5 w-3.5" /> Meta {ano}</div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <p className="text-lg font-bold">{fmt(metaAnual)}</p>
            <div className="mt-1.5 h-1.5 rounded bg-muted overflow-hidden">
              <div className={`h-full rounded ${pctMeta >= 100 ? "bg-green-500" : "bg-primary"}`} style={{ width: `${Math.min(pctMeta, 100)}%` }} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              <span className="text-green-600 font-medium">{fmt(faturado)}</span> faturado · {fmt(falta)} falta
            </p>
          </CardContent>
        </Card>

        {/* Estoque */}
        <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => navigate("/supply/estoque")}>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Warehouse className="h-3.5 w-3.5" /> Estoque</div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <div className="space-y-0.5 text-sm">
              <p><span className="text-muted-foreground text-xs">Armazém:</span> <span className="font-semibold">{(estoqueStatus?.total_armazem ?? 0).toLocaleString("pt-BR")} un</span></p>
              <p><span className="text-muted-foreground text-xs">Nac.:</span> <span className="font-semibold">{(estoqueStatus?.total_porto_seco ?? 0).toLocaleString("pt-BR")} un</span></p>
            </div>
            <p className="text-xs text-muted-foreground mt-1">SAP: {fmtDt(estoqueStatus?.ultimo_sync)}</p>
          </CardContent>
        </Card>

        {/* Comitê */}
        <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => navigate("/supply/comite")}>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><TrendingUp className="h-3.5 w-3.5" /> Resultado YTD</div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            <p className="text-lg font-bold">{fmt(receitaYtd)}</p>
            <p className={`text-sm font-semibold ${margemPct >= 0 ? "text-green-600" : "text-red-600"}`}>
              Margem {margemPct.toFixed(1)}%
            </p>
            <p className="text-xs text-muted-foreground">realizado Jan–{MESES[mesAtual - 2] ?? MESES[0]}</p>
          </CardContent>
        </Card>

        {/* Financeiro */}
        <Card className={`cursor-pointer hover:border-primary/50 transition-colors ${totalVencido > 0 ? "border-red-200" : ""}`} onClick={() => navigate("/supply/financeiro")}>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Wallet className="h-3.5 w-3.5" /> Financeiro</div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
            {totalVencido > 0 && (
              <p className="text-sm font-bold text-red-600 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5" /> {fmt(totalVencido)} vencido
              </p>
            )}
            <p className="text-sm"><span className="text-muted-foreground text-xs">A pagar:</span> <span className="font-semibold text-orange-600">{fmt(totalPendente)}</span></p>
            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
              <CheckCircle2 className="h-3 w-3 text-green-500" /> {fmt(totalPago)} pago em {ano}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ── Linha 2: Gráfico + Necessidades ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Receita por mês */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base">Receita {ano}</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate("/supply/comite")}>
              Ver comitê <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
                <XAxis dataKey="mes" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={v => v > 0 ? `${(v/1e6).toFixed(1)}M` : ""} />
                <Tooltip formatter={(v: number) => fmt(v)} />
                <Bar dataKey="receita" radius={[3,3,0,0]}>
                  {chartData.map((entry: any, idx: number) => (
                    <Cell key={idx} fill={entry.ehPlano ? "#fdba74" : "#3b82f6"} opacity={entry.ehPlano ? 0.6 : 1} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><span className="w-3 h-2 rounded bg-blue-500 inline-block" /> Realizado (SAP)</span>
              <span className="flex items-center gap-1"><span className="w-3 h-2 rounded bg-orange-300 inline-block" /> Planejado</span>
            </div>
          </CardContent>
        </Card>

        {/* Necessidades */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base">Necessidades</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate("/supply/necessidades")}>
              Ver todas <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Pack Comprar */}
            <div className={`flex items-center justify-between p-3 rounded-lg ${packComprar.length > 0 ? "bg-red-50 dark:bg-red-950/20 border border-red-200" : "bg-muted/30"}`}>
              <div className="flex items-center gap-2">
                <ShoppingCart className={`h-4 w-4 ${packComprar.length > 0 ? "text-red-500" : "text-muted-foreground"}`} />
                <div>
                  <p className="text-sm font-medium">Pack Comprar</p>
                  <p className="text-xs text-muted-foreground">{packComprar.length} item(ns) sem cobertura</p>
                </div>
              </div>
              <p className={`text-sm font-bold ${packComprar.length > 0 ? "text-red-600" : "text-muted-foreground"}`}>{fmt(valorPackComprar)}</p>
            </div>

            {/* Pack Nacional */}
            <div className={`flex items-center justify-between p-3 rounded-lg ${packNacional.length > 0 ? "bg-blue-50 dark:bg-blue-950/20 border border-blue-200" : "bg-muted/30"}`}>
              <div className="flex items-center gap-2">
                <PackageCheck className={`h-4 w-4 ${packNacional.length > 0 ? "text-blue-500" : "text-muted-foreground"}`} />
                <div>
                  <p className="text-sm font-medium">Pack Nacionalizar</p>
                  <p className="text-xs text-muted-foreground">{packNacional.length} item(ns) para desembaraço</p>
                </div>
              </div>
              <p className={`text-sm font-bold ${packNacional.length > 0 ? "text-blue-600" : "text-muted-foreground"}`}>{fmt(valorPackNacional)}</p>
            </div>

            {/* POs em trânsito */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <div className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">PCs em trânsito</p>
                  <p className="text-xs text-muted-foreground">{planosEmTransito.length} pedido(s) em andamento</p>
                </div>
              </div>
              <p className="text-sm font-bold">{planosAtivos.length} ativos</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Linha 3: Próximos vencimentos ── */}
      {totalVencido > 0 && (() => {
        const vencidos = financeiro.filter(e => e.status === "pendente" && new Date(e.data_prevista) < hoje).slice(0, 5);
        return (
          <Card className="border-red-200">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-base text-red-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4" /> Pagamentos Vencidos
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/supply/financeiro")}>
                Ver financeiro <ArrowRight className="ml-1 h-3 w-3" />
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {vencidos.map((e: any) => (
                  <div key={e.id} className="flex items-center justify-between py-1.5 border-b last:border-0 text-sm">
                    <div>
                      <span className="font-medium">{e.po_referencia || `PC #${e.purchase_plan_id}`}</span>
                      <span className="text-muted-foreground ml-2 text-xs">{e.tipo_evento === "entrada_fornecedor" ? "Entrada 30%" : e.tipo_evento === "saldo_fornecedor" ? "Saldo 70%" : "Nac."}</span>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-red-600">{fmt(e.valor_brl)}</p>
                      <p className="text-xs text-muted-foreground">{new Date(e.data_prevista).toLocaleDateString("pt-BR")}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        );
      })()}
    </div>
  );
}
