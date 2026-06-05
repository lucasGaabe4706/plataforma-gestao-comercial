import { useEffect, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { margemMensal, type CompanyKey, type PeriodKey } from "@/data/executiveDashboardMock";
import { formatCompact, formatCurrency, formatPercent } from "@/lib/format";
import { getPeriodoDatas } from "@/lib/periodUtils";
import { getReceitaMensal, type ReceitaMensalItem } from "@/services/executivoService";
import { ChartCard } from "./ChartCard";

export const MarginChart = ({ company, period }: { company: CompanyKey; period: PeriodKey }) => {
  const [loading, setLoading] = useState(true);
  const [meses, setMeses] = useState<ReceitaMensalItem[]>([]);

  useEffect(() => {
    setLoading(true);
    const { dataInicio, dataFim } = getPeriodoDatas(period);
    getReceitaMensal({ ambiente: "PRD", dataInicio, dataFim })
      .then((res) => setMeses(res.meses))
      .catch(() => setMeses([]))
      .finally(() => setLoading(false));
  }, [period]);

  const displayData =
    meses.length > 0
      ? meses.map((m) => {
          let margemRS: number;
          let margemPct: number;
          if (company === "APAC") {
            margemRS = m.margemApac;
            margemPct = m.margemPctApac;
          } else if (company === "LATAM") {
            margemRS = m.margemLatam;
            margemPct = m.margemPctLatam;
          } else {
            margemRS = m.margemLatam + m.margemApac;
            const totalReceita = m.LATAM + m.APAC;
            margemPct = totalReceita > 0 ? (margemRS / totalReceita) * 100 : 0;
          }
          return { mes: m.mes, margemRS, margemPct };
        })
      : margemMensal;

  return (
    <ChartCard title="Margem por mês" subtitle="Margem de contribuição em R$ e %">
      {loading ? (
        <div className="flex h-[280px] items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={displayData} margin={{ left: -10, right: 10, top: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="mes" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <YAxis yAxisId="left" tickFormatter={formatCompact} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <YAxis yAxisId="right" orientation="right" tickFormatter={(v) => `${v.toFixed(1)}%`} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <Tooltip
              contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
              formatter={(v: number, name: string) => (name === "margemPct" ? formatPercent(v) : formatCurrency(v))}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line yAxisId="left" type="monotone" dataKey="margemRS" name="Margem R$" stroke="hsl(var(--chart-1))" strokeWidth={2.5} dot={{ r: 3 }} />
            <Line yAxisId="right" type="monotone" dataKey="margemPct" name="Margem %" stroke="hsl(var(--chart-3))" strokeWidth={2.5} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
};
