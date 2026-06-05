import { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2 } from "lucide-react";
import { caixaProjetado, type CompanyKey } from "@/data/executiveDashboardMock";
import { formatCompact, formatCurrency } from "@/lib/format";
import { getCaixaProjetado, type CaixaProjetadoItem } from "@/services/executivoService";
import { ChartCard } from "./ChartCard";

export const ProjectedCashChart = ({ company }: { company: CompanyKey }) => {
  const [loading, setLoading] = useState(true);
  const [semanas, setSemanas] = useState<CaixaProjetadoItem[]>([]);

  useEffect(() => {
    setLoading(true);
    getCaixaProjetado({ empresaId: company, ambiente: "PRD" })
      .then((res) => setSemanas(res.semanas))
      .catch(() => setSemanas([]))
      .finally(() => setLoading(false));
  }, [company]);

  const displayData = semanas.length > 0 ? semanas : caixaProjetado;

  return (
    <ChartCard title="Caixa projetado" subtitle="Saldo + contas a receber - contas a pagar (12 semanas)">
      {loading ? (
        <div className="flex h-[280px] items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={displayData} margin={{ left: -10, right: 8, top: 10 }}>
            <defs>
              <linearGradient id="cashGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.5} />
                <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="semana" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <YAxis tickFormatter={formatCompact} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
            <Tooltip
              contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
              formatter={(v: number) => formatCurrency(v)}
            />
            <Area type="monotone" dataKey="saldo" stroke="hsl(var(--chart-1))" strokeWidth={2.5} fill="url(#cashGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
};
