import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { receitaMensal, type CompanyKey, type PeriodKey } from "@/data/executiveDashboardMock";
import { formatCompact, formatCurrency } from "@/lib/format";
import { getPeriodoDatas } from "@/lib/periodUtils";
import { getReceitaMensal, type ReceitaMensalItem } from "@/services/executivoService";
import { ChartCard } from "./ChartCard";

export const RevenueChart = ({ company, period }: { company: CompanyKey; period: PeriodKey }) => {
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

  const source = meses.length > 0 ? meses : receitaMensal;
  const data = source.map((m) => ({
    mes: m.mes,
    LATAM: company === "APAC" ? 0 : m.LATAM,
    APAC: company === "LATAM" ? 0 : m.APAC,
  }));

  return (
    <ChartCard title="Receita por mês" subtitle="Comparativo LATAM vs APAC (R$)">
      {loading ? (
        <div className="flex h-[280px] items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={data} margin={{ left: -10, right: 8, top: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="mes" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <YAxis tickFormatter={formatCompact} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <Tooltip
              contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
              labelStyle={{ color: "hsl(var(--foreground))" }}
              formatter={(v: number) => formatCurrency(v)}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="LATAM" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
            <Bar dataKey="APAC" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
};
