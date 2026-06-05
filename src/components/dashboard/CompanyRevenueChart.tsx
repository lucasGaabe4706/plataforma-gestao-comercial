import { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Loader2 } from "lucide-react";
import { receitaPorEmpresa, type PeriodKey } from "@/data/executiveDashboardMock";
import { formatCurrency, formatUSD } from "@/lib/format";
import { getPeriodoDatas } from "@/lib/periodUtils";
import { getCotacaoUSD, getResumoEmpresas, type ResumoEmpresaItem } from "@/services/executivoService";
import { ChartCard } from "./ChartCard";

const COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))"];

const isApac = (nome: string) => nome.includes("APAC");

export const CompanyRevenueChart = ({ period }: { period: PeriodKey }) => {
  const [loading, setLoading] = useState(true);
  const [resumo, setResumo] = useState<ResumoEmpresaItem[]>([]);
  const [cotacaoUSD, setCotacaoUSD] = useState<number | null>(null);

  useEffect(() => {
    getCotacaoUSD()
      .then(({ cotacao }) => setCotacaoUSD(cotacao))
      .catch(() => setCotacaoUSD(null));
  }, []);

  useEffect(() => {
    setLoading(true);
    const { dataInicio, dataFim } = getPeriodoDatas(period);
    getResumoEmpresas({ ambiente: "PRD", dataInicio, dataFim })
      .then((res) => setResumo(res.empresas))
      .catch(() => setResumo([]))
      .finally(() => setLoading(false));
  }, [period]);

  const data =
    resumo.length > 0
      ? resumo.map((e) => ({
          empresa: e.empresa,
          value: isApac(e.empresa) && cotacaoUSD ? e.receita * cotacaoUSD : e.receita,
          valueUSD: isApac(e.empresa) ? e.receita : null,
        }))
      : receitaPorEmpresa.map((e) => ({ ...e, valueUSD: null }));

  const total = data.reduce((s, x) => s + x.value, 0);

  return (
    <ChartCard title="Receita por empresa" subtitle="Distribuição da receita do período">
      {loading ? (
        <div className="flex h-[280px] items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="flex flex-col items-center">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="empresa" innerRadius={60} outerRadius={90} paddingAngle={2}>
                {data.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="hsl(var(--background))" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                formatter={(v: number, _name: string, entry) => {
                  const usd = entry?.payload?.valueUSD;
                  if (usd != null && cotacaoUSD) {
                    return [`${formatUSD(usd)} ≈ ${formatCurrency(v)}`, "Receita"];
                  }
                  return [formatCurrency(v), "Receita"];
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 w-full space-y-2">
            {data.map((e, i) => (
              <div key={e.empresa} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="text-foreground">{e.empresa}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-muted-foreground">{total > 0 ? ((e.value / total) * 100).toFixed(1) : "0.0"}%</span>
                  <div className="text-right">
                    {e.valueUSD != null && cotacaoUSD ? (
                      <>
                        <span className="font-medium text-foreground">{formatUSD(e.valueUSD)}</span>
                        <br />
                        <span className="text-xs text-muted-foreground">≈ {formatCurrency(e.value)}</span>
                      </>
                    ) : (
                      <span className="font-medium text-foreground">{formatCurrency(e.value)}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </ChartCard>
  );
};
