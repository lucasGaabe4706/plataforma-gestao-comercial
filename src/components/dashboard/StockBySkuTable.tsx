import { useEffect, useRef, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Loader2, LayoutList, BarChart2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { estoqueSku, type CompanyKey } from "@/data/executiveDashboardMock";
import { formatCurrency, formatNumber, formatCompact } from "@/lib/format";
import { getTopSkus, type TopSkuItem } from "@/services/executivoService";
import { ChartCard } from "./ChartCard";

const CAROUSEL_INTERVAL_MS = 60_000;

export const StockBySkuTable = ({ company }: { company: CompanyKey }) => {
  const [loading, setLoading] = useState(true);
  const [skus, setSkus] = useState<TopSkuItem[]>([]);
  const [view, setView] = useState<"table" | "chart">("chart");
  const [carouselActive, setCarouselActive] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setLoading(true);
    getTopSkus({ empresaId: company === "CONSOLIDADO" ? undefined : company, ambiente: "PRD", limit: 20 })
      .then((res) => setSkus(res.skus))
      .catch(() => setSkus([]))
      .finally(() => setLoading(false));
  }, [company]);

  // Carrossel automático — para quando o usuário troca manualmente
  useEffect(() => {
    if (!carouselActive) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setView((v) => (v === "table" ? "chart" : "table"));
    }, CAROUSEL_INTERVAL_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [carouselActive]);

  const handleTabClick = (newView: "table" | "chart") => {
    setView(newView);
    setCarouselActive(false);
  };

  const displayData =
    skus.length > 0
      ? skus
      : estoqueSku
          .filter((s) => company === "CONSOLIDADO" || s.empresa === (company === "LATAM" ? "LS Company LATAM" : "LS Company APAC"))
          .sort((a, b) => b.valor - a.valor);

  // Top 10 para o gráfico (rótulos curtos)
  const chartData = displayData.slice(0, 10).map((s) => ({
    sku: s.sku,
    label: s.sku.length > 14 ? `${s.sku.slice(0, 14)}…` : s.sku,
    valor: s.valor,
  }));

  const tabs = (
    <div className="flex gap-1 rounded-md border p-0.5 bg-muted/40">
      <Button
        size="sm"
        variant={view === "table" ? "default" : "ghost"}
        className="h-7 gap-1.5 px-2.5 text-xs"
        onClick={() => handleTabClick("table")}
      >
        <LayoutList className="h-3.5 w-3.5" /> Tabela
      </Button>
      <Button
        size="sm"
        variant={view === "chart" ? "default" : "ghost"}
        className="h-7 gap-1.5 px-2.5 text-xs"
        onClick={() => handleTabClick("chart")}
      >
        <BarChart2 className="h-3.5 w-3.5" /> Gráfico
      </Button>
    </div>
  );

  return (
    <ChartCard
      title="Estoque por SKU"
      subtitle="Posição atual de inventário valorada"
      action={tabs}
    >
      {loading ? (
        <div className="flex h-32 items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : view === "table" ? (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="text-xs">SKU</TableHead>
                <TableHead className="text-xs">Descrição</TableHead>
                <TableHead className="text-xs text-right">Qtd.</TableHead>
                <TableHead className="text-xs text-right">Valor em estoque</TableHead>
                <TableHead className="text-xs">Empresa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {displayData.map((s) => (
                <TableRow key={s.sku} className="border-border/40">
                  <TableCell className="font-mono text-xs">{s.sku}</TableCell>
                  <TableCell className="text-sm">{s.descricao}</TableCell>
                  <TableCell className="text-right text-sm">{formatNumber(s.quantidade)}</TableCell>
                  <TableCell className="text-right text-sm font-medium">{formatCurrency(s.valor)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      {s.empresa}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={Math.max(260, chartData.length * 36)}>
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ left: 8, right: 24, top: 4, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
            <XAxis
              type="number"
              tickFormatter={formatCompact}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              stroke="hsl(var(--border))"
            />
            <YAxis
              type="category"
              dataKey="label"
              width={110}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              stroke="hsl(var(--border))"
            />
            <Tooltip
              contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
              formatter={(v: number) => [formatCurrency(v), "Valor em estoque"]}
            />
            <Bar dataKey="valor" fill="hsl(var(--chart-1))" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
};
