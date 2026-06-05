import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { agingFinanceiro, type CompanyKey } from "@/data/executiveDashboardMock";
import { formatCompact, formatCurrency } from "@/lib/format";
import { getAgingFinanceiro, type AgingItem } from "@/services/executivoService";
import { ChartCard } from "./ChartCard";

export const FinancialAgingChart = ({ company, warningBorder }: { company: CompanyKey; warningBorder?: boolean }) => {
  const [loading, setLoading] = useState(true);
  const [faixas, setFaixas] = useState<AgingItem[]>([]);

  useEffect(() => {
    setLoading(true);
    getAgingFinanceiro({ empresaId: company, ambiente: "PRD" })
      .then((res) => setFaixas(res.faixas))
      .catch(() => setFaixas([]))
      .finally(() => setLoading(false));
  }, [company]);

  const displayData = faixas.length > 0 ? faixas : agingFinanceiro;

  return (
    <ChartCard title="Aging financeiro" subtitle="Contas a pagar e a receber por faixa de vencimento" warningBorder={warningBorder}>
      {loading ? (
        <div className="flex h-[280px] items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={displayData} margin={{ left: -10, right: 8, top: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="faixa" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <YAxis tickFormatter={formatCompact} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <Tooltip
              contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
              formatter={(v: number) => formatCurrency(v)}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="aPagar" name="A pagar" fill="hsl(var(--chart-5))" radius={[4, 4, 0, 0]} />
            <Bar dataKey="aReceber" name="A receber" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
};
