import { useEffect, useState } from "react";
import apiFetch from "@/lib/apiFetch";
import { Wallet, TrendingDown, Calendar, Package } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, CartesianGrid, Legend,
} from "recharts";

const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

// tipo_evento vem do banco com esses valores
const TIPO_CONFIG: Record<string, { label: string; color: string; barColor: string }> = {
  entrada_fornecedor: { label: "Entrada (30%)",  color: "bg-blue-100 text-blue-700",    barColor: "#3b82f6" },
  saldo_fornecedor:   { label: "Saldo (70%)",    color: "bg-indigo-100 text-indigo-700", barColor: "#6366f1" },
  nacionalizacao:     { label: "Nacionalização", color: "bg-orange-100 text-orange-700", barColor: "#f97316" },
};

type MesAgg = { entrada_fornecedor: number; saldo_fornecedor: number; nacionalizacao: number; eventos: any[] };

function fmt(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

function fmtShort(v: number) {
  if (v >= 1_000_000) return `R$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `R$${(v / 1_000).toFixed(0)}k`;
  return fmt(v);
}

export default function Caixa() {
  const [ano, setAno] = useState(new Date().getFullYear());
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function carregar() {
    setLoading(true);
    try {
      const json = await apiFetch(`/api/supply/cashflow?ano=${ano}`);
      setData(json.eventos ?? []);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { carregar(); }, [ano]);

  const anoAtual = new Date().getFullYear();

  // Agrupa por mês usando tipo_evento como chave
  const porMes: Record<number, MesAgg> = {};
  for (let m = 1; m <= 12; m++) {
    porMes[m] = { entrada_fornecedor: 0, saldo_fornecedor: 0, nacionalizacao: 0, eventos: [] };
  }

  let totalGeral = 0;
  for (const ev of data) {
    const d = new Date(ev.data_prevista);
    const m = d.getMonth() + 1;
    if (d.getFullYear() !== ano || m < 1 || m > 12) continue;
    const tipo = ev.tipo_evento as keyof MesAgg;
    const valor = Number(ev.valor_brl ?? 0);
    if (tipo in porMes[m]) (porMes[m] as any)[tipo] += valor;
    porMes[m].eventos.push(ev);
    totalGeral += valor;
  }

  const chartData = MESES.map((mes, idx) => {
    const mm = porMes[idx + 1];
    return {
      mes,
      entrada: mm.entrada_fornecedor,
      saldo: mm.saldo_fornecedor,
      nacionalizacao: mm.nacionalizacao,
      total: mm.entrada_fornecedor + mm.saldo_fornecedor + mm.nacionalizacao,
    };
  });

  const mesAtual = new Date().getMonth() + 1;
  const proximosPagamentos = data
    .filter(ev => {
      const d = new Date(ev.data_prevista);
      return d.getFullYear() === ano && d.getMonth() + 1 >= mesAtual;
    })
    .sort((a, b) => new Date(a.data_prevista).getTime() - new Date(b.data_prevista).getTime())
    .slice(0, 10);

  let acum = 0;
  const chartAcumulado = chartData.map(d => {
    acum += d.total;
    return { mes: d.mes, acumulado: acum };
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Projeção de Caixa</h1>
          <p className="text-muted-foreground text-sm">Saídas previstas de pagamentos de compras</p>
        </div>
        <Select value={String(ano)} onValueChange={v => setAno(Number(v))}>
          <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[anoAtual - 1, anoAtual, anoAtual + 1].map(a => (
              <SelectItem key={a} value={String(a)}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              <Wallet className="h-4 w-4 text-red-500" />
              <p className="text-xs text-muted-foreground">Total Saída {ano}</p>
            </div>
            <p className="text-lg font-bold text-red-600">{fmt(totalGeral)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              <TrendingDown className="h-4 w-4 text-blue-500" />
              <p className="text-xs text-muted-foreground">Entradas (30%)</p>
            </div>
            <p className="text-lg font-bold">
              {fmt(Object.values(porMes).reduce((s, m) => s + m.entrada_fornecedor, 0))}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              <TrendingDown className="h-4 w-4 text-indigo-500" />
              <p className="text-xs text-muted-foreground">Saldos (70%)</p>
            </div>
            <p className="text-lg font-bold">
              {fmt(Object.values(porMes).reduce((s, m) => s + m.saldo_fornecedor, 0))}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-1">
              <Package className="h-4 w-4 text-orange-500" />
              <p className="text-xs text-muted-foreground">Nacionalizações</p>
            </div>
            <p className="text-lg font-bold">
              {fmt(Object.values(porMes).reduce((s, m) => s + m.nacionalizacao, 0))}
            </p>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <div className="text-center text-muted-foreground py-16">Carregando cashflow…</div>
      ) : data.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            Nenhum evento de cashflow encontrado para {ano}.
            <br />
            <span className="text-sm">Importe a planilha ou cadastre planos de compra para gerar os eventos de pagamento.</span>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Saídas por Mês</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={chartData} margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
                    <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={fmtShort} />
                    <Tooltip formatter={(v: number) => fmt(v)} />
                    <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="entrada"       name="Entrada 30%"   stackId="a" fill={TIPO_CONFIG.entrada_fornecedor.barColor} />
                    <Bar dataKey="saldo"         name="Saldo 70%"     stackId="a" fill={TIPO_CONFIG.saldo_fornecedor.barColor} />
                    <Bar dataKey="nacionalizacao" name="Nacionalização" stackId="a" fill={TIPO_CONFIG.nacionalizacao.barColor} radius={[3,3,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Saída Acumulada no Ano</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={chartAcumulado} margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={fmtShort} />
                    <Tooltip formatter={(v: number) => fmt(v)} />
                    <Line type="monotone" dataKey="acumulado" name="Acumulado" stroke="#ef4444" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Tabela mensal */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Detalhamento Mensal</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/50 border-b">
                      <th className="text-left px-3 py-2 font-semibold">Mês</th>
                      <th className="text-right px-3 py-2 font-semibold text-blue-700">Entrada (30%)</th>
                      <th className="text-right px-3 py-2 font-semibold text-indigo-700">Saldo (70%)</th>
                      <th className="text-right px-3 py-2 font-semibold text-orange-700">Nacionalização</th>
                      <th className="text-right px-3 py-2 font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((row, idx) => {
                      const total = row.entrada + row.saldo + row.nacionalizacao;
                      const isHoje = idx + 1 === mesAtual && ano === anoAtual;
                      return (
                        <tr key={idx} className={`border-b ${isHoje ? "bg-yellow-50 font-semibold" : "hover:bg-muted/20"}`}>
                          <td className="px-3 py-2">
                            {row.mes}{isHoje && <span className="ml-1 text-[10px] text-yellow-600">(atual)</span>}
                          </td>
                          <td className="px-3 py-2 text-right text-blue-700">{row.entrada > 0 ? fmt(row.entrada) : "—"}</td>
                          <td className="px-3 py-2 text-right text-indigo-700">{row.saldo > 0 ? fmt(row.saldo) : "—"}</td>
                          <td className="px-3 py-2 text-right text-orange-700">{row.nacionalizacao > 0 ? fmt(row.nacionalizacao) : "—"}</td>
                          <td className={`px-3 py-2 text-right font-semibold ${total > 0 ? "text-red-600" : "text-muted-foreground"}`}>
                            {total > 0 ? fmt(total) : "—"}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 bg-muted/30 font-semibold text-sm">
                      <td className="px-3 py-2">TOTAL</td>
                      <td className="px-3 py-2 text-right text-blue-700">{fmt(chartData.reduce((s, r) => s + r.entrada, 0))}</td>
                      <td className="px-3 py-2 text-right text-indigo-700">{fmt(chartData.reduce((s, r) => s + r.saldo, 0))}</td>
                      <td className="px-3 py-2 text-right text-orange-700">{fmt(chartData.reduce((s, r) => s + r.nacionalizacao, 0))}</td>
                      <td className="px-3 py-2 text-right text-red-600">{fmt(totalGeral)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Próximos pagamentos */}
          {proximosPagamentos.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Próximos Pagamentos
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {proximosPagamentos.map((ev, i) => {
                    const cfg = TIPO_CONFIG[ev.tipo_evento as string] ?? { label: ev.tipo_evento, color: "bg-gray-100 text-gray-700", barColor: "" };
                    const dataFmt = new Date(ev.data_prevista).toLocaleDateString("pt-BR");
                    return (
                      <div key={i} className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                        <div>
                          <p className="font-medium text-sm">{ev.referencia || `Plano #${ev.purchase_plan_id}`}</p>
                          <p className="text-xs text-muted-foreground">{dataFmt}</p>
                        </div>
                        <div className="text-right flex items-center gap-3">
                          <Badge className={`text-xs ${cfg.color}`}>{cfg.label}</Badge>
                          <p className="font-semibold text-sm text-red-600">{fmt(Number(ev.valor_brl ?? 0))}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
