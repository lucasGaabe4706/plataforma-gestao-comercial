import { useEffect, useState, useCallback } from "react";
import apiFetch from "@/lib/apiFetch";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, Pencil, Save, X } from "lucide-react";

const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function fmt(v?: number | null) {
  if (!v && v !== 0) return "—";
  if (v === 0) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Number(v));
}
function fmtPct(v?: number | null) {
  if (v == null) return "—";
  return `${Number(v).toFixed(1)}%`;
}
function gap(plan: number, real: number) {
  if (!plan) return null;
  const pct = ((real - plan) / plan) * 100;
  return pct;
}

type MesData = {
  mes: number;
  realizado: { receita: number; cmv: number; margem: number; margem_pct: number };
  planejado: { receita: number; cmv: number; margem: number; margem_pct: number };
};

export default function Comite() {
  const anoAtual = new Date().getFullYear();
  const mesAtual = new Date().getMonth() + 1;
  const [ano, setAno] = useState(anoAtual);
  const [dados, setDados] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editandoMeta, setEditandoMeta] = useState(false);
  const [inputMeta, setInputMeta] = useState("");
  const [salvandoMeta, setSalvandoMeta] = useState(false);

  const carregar = useCallback(async () => {
    setLoading(true);
    try { setDados(await apiFetch(`/api/supply/comite/${ano}`)); }
    catch { setDados(null); }
    finally { setLoading(false); }
  }, [ano]);

  useEffect(() => { carregar(); }, [carregar]);

  async function salvarMeta() {
    const valor = parseFloat(inputMeta.replace(/\./g, "").replace(",", ".")) || 0;
    if (!valor) return;
    setSalvandoMeta(true);
    try {
      await apiFetch(`/api/supply/metas/${ano}`, {
        method: "POST",
        body: JSON.stringify({ meta_anual: valor }),
      });
      setEditandoMeta(false);
      await carregar();
    } catch {
      // silencioso
    } finally {
      setSalvandoMeta(false);
    }
  }

  if (loading) return <div className="flex items-center justify-center h-64 text-muted-foreground">Carregando…</div>;
  if (!dados) return <div className="text-muted-foreground p-4">Erro ao carregar dados.</div>;

  const { totais, meses } = dados;

  // Cards de comparação
  const kpis = [
    { label: "Receita",   plan: totais.planejado.receita,   real: totais.realizado.receita,   fmt: fmt  },
    { label: "CMV",       plan: totais.planejado.cmv,       real: totais.realizado.cmv,       fmt: fmt  },
    { label: "Margem R$", plan: totais.planejado.margem,    real: totais.realizado.margem,    fmt: fmt  },
    { label: "Margem %",  plan: totais.planejado.margem_pct, real: totais.realizado.margem_pct, fmt: fmtPct },
  ];

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <TrendingUp className="h-6 w-6" /> Comitê — Visão Estratégica
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Planejado vs Realizado · {ano}</p>
          <div className="flex items-center gap-2 mt-2">
            {editandoMeta ? (
              <>
                <span className="text-xs text-muted-foreground">Meta Anual:</span>
                <Input
                  value={inputMeta}
                  onChange={e => setInputMeta(e.target.value)}
                  placeholder="Ex: 60000000"
                  className="h-7 w-40 text-sm"
                  type="number"
                />
                <Button size="sm" onClick={salvarMeta} disabled={salvandoMeta}>
                  <Save className="h-3.5 w-3.5 mr-1" />{salvandoMeta ? "Salvando…" : "Salvar"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditandoMeta(false)}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={() => { setInputMeta(String(dados?.meta_anual ?? "")); setEditandoMeta(true); }}>
                <Pencil className="h-3.5 w-3.5 mr-1" /> Definir Meta Anual
              </Button>
            )}
          </div>
        </div>
        <Select value={String(ano)} onValueChange={v => setAno(Number(v))}>
          <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[anoAtual - 1, anoAtual, anoAtual + 1].map(a => (
              <SelectItem key={a} value={String(a)}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Cards comparativos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(k => {
          const g = gap(k.plan, k.real);
          const temReal = k.real > 0;
          return (
            <Card key={k.label}>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-3">{k.label} {ano}</p>
                <div className="space-y-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Planejado</p>
                    <p className="text-xl font-bold text-muted-foreground">{k.fmt(k.plan)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Realizado</p>
                    <p className={`text-xl font-bold ${temReal ? (k.real >= 0 ? "text-green-600" : "text-red-600") : "text-muted-foreground"}`}>
                      {k.fmt(k.real)}
                    </p>
                  </div>
                  {g !== null && temReal && (
                    <Badge variant="outline" className={`text-xs ${g >= 0 ? "text-green-600 border-green-300" : "text-red-500 border-red-300"}`}>
                      {g >= 0 ? "+" : ""}{g.toFixed(1)}% vs plano
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Tabela comparativa mensal */}
      <Card>
        <CardContent className="pt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left text-xs text-muted-foreground uppercase py-2 pr-3 w-16">Mês</th>
                {/* Receita */}
                <th className="text-right text-xs text-muted-foreground uppercase py-2 px-2">Rec. Plan.</th>
                <th className="text-right text-xs text-muted-foreground uppercase py-2 px-2">Rec. Real.</th>
                {/* CMV */}
                <th className="text-right text-xs text-muted-foreground uppercase py-2 px-2">CMV Plan.</th>
                <th className="text-right text-xs text-muted-foreground uppercase py-2 px-2">CMV Real.</th>
                {/* Margem */}
                <th className="text-right text-xs text-muted-foreground uppercase py-2 px-2">Marg. Plan.</th>
                <th className="text-right text-xs text-muted-foreground uppercase py-2 px-2">Marg. Real.</th>
                {/* % */}
                <th className="text-right text-xs text-muted-foreground uppercase py-2 px-2">% Plan.</th>
                <th className="text-right text-xs text-muted-foreground uppercase py-2 pl-2">% Real.</th>
              </tr>
            </thead>
            <tbody>
              {(meses as MesData[]).map(m => {
                const ehAtual  = ano === anoAtual && m.mes === mesAtual;
                const temReal  = m.realizado.receita > 0;
                const temPlan  = m.planejado.receita > 0;
                const semDados = !temReal && !temPlan;
                const gapRec   = gap(m.planejado.receita, m.realizado.receita);

                return (
                  <tr key={m.mes} className={`border-b last:border-0 ${ehAtual ? "bg-primary/5" : ""} ${semDados ? "opacity-30" : ""}`}>
                    <td className="py-2.5 pr-3 font-medium text-sm">
                      {MESES[m.mes - 1]}
                      {ehAtual && <span className="ml-1 text-xs text-primary">(atual)</span>}
                    </td>
                    {/* Receita */}
                    <td className="text-right px-2 font-mono text-muted-foreground text-xs">{fmt(m.planejado.receita)}</td>
                    <td className={`text-right px-2 font-mono text-xs font-medium ${temReal ? "" : "text-muted-foreground"}`}>
                      {fmt(m.realizado.receita)}
                      {gapRec !== null && temReal && temPlan && (
                        <span className={`ml-1 text-xs ${gapRec >= 0 ? "text-green-500" : "text-red-400"}`}>
                          ({gapRec >= 0 ? "+" : ""}{gapRec.toFixed(0)}%)
                        </span>
                      )}
                    </td>
                    {/* CMV */}
                    <td className="text-right px-2 font-mono text-muted-foreground text-xs">{fmt(m.planejado.cmv)}</td>
                    <td className={`text-right px-2 font-mono text-xs ${temReal && m.realizado.cmv > 0 ? "text-red-500" : "text-muted-foreground"}`}>{fmt(m.realizado.cmv)}</td>
                    {/* Margem */}
                    <td className="text-right px-2 font-mono text-muted-foreground text-xs">{fmt(m.planejado.margem)}</td>
                    <td className={`text-right px-2 font-mono text-xs font-medium ${temReal ? (m.realizado.margem >= 0 ? "text-green-600" : "text-red-600") : "text-muted-foreground"}`}>{fmt(m.realizado.margem)}</td>
                    {/* % */}
                    <td className="text-right px-2 text-xs text-muted-foreground">{temPlan ? fmtPct(m.planejado.margem_pct) : "—"}</td>
                    <td className={`text-right pl-2 text-xs font-medium ${temReal ? (m.realizado.margem_pct >= 0 ? "text-green-600" : "text-red-600") : "text-muted-foreground"}`}>
                      {temReal ? fmtPct(m.realizado.margem_pct) : "—"}
                    </td>
                  </tr>
                );
              })}

              {/* Total */}
              <tr className="border-t-2 font-bold bg-muted/20 text-sm">
                <td className="py-3 pr-3">Total {ano}</td>
                <td className="text-right px-2 font-mono text-muted-foreground text-xs">{fmt(totais.planejado.receita)}</td>
                <td className="text-right px-2 font-mono">{fmt(totais.realizado.receita)}</td>
                <td className="text-right px-2 font-mono text-muted-foreground text-xs">{fmt(totais.planejado.cmv)}</td>
                <td className="text-right px-2 font-mono text-red-600">{fmt(totais.realizado.cmv)}</td>
                <td className="text-right px-2 font-mono text-muted-foreground text-xs">{fmt(totais.planejado.margem)}</td>
                <td className={`text-right px-2 font-mono ${totais.realizado.margem >= 0 ? "text-green-600" : "text-red-600"}`}>{fmt(totais.realizado.margem)}</td>
                <td className="text-right px-2 text-xs text-muted-foreground">{fmtPct(totais.planejado.margem_pct)}</td>
                <td className={`text-right pl-2 text-xs ${totais.realizado.margem_pct >= 0 ? "text-green-600" : "text-red-600"}`}>{fmtPct(totais.realizado.margem_pct)}</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        <strong>Plan.</strong> = receita do mix planejado + CMV estimado pelo custo médio das POs &nbsp;·&nbsp;
        <strong>Real.</strong> = faturamento SAP (receita_bruta, custo_total, margem_contribuicao)
      </p>
    </div>
  );
}
