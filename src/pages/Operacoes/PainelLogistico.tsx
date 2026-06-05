import { useEffect, useState, useCallback } from "react";
import {
  Truck, Package, Clock, CheckCircle2, ArrowRightLeft,
  RefreshCw, Download, ChevronDown,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from "recharts";
import { getPainelLogistico, type PainelLogisticoData, type StatusEntrega } from "@/services/logisticaService";
import { formatCompact } from "@/lib/format";

const STATUS_CONFIG: Record<StatusEntrega, { label: string; color: string; badgeClass: string; icon: React.ElementType }> = {
  pendente:    { label: "Pendente",    color: "hsl(var(--chart-4))", badgeClass: "bg-yellow-500/15 text-yellow-600 border-yellow-500/30", icon: Clock },
  em_transito: { label: "Em Trânsito", color: "hsl(var(--chart-1))", badgeClass: "bg-blue-500/15 text-blue-500 border-blue-500/30",     icon: Truck },
  entregue:    { label: "Entregue",    color: "hsl(var(--chart-2))", badgeClass: "bg-success/15 text-success border-success/30",         icon: CheckCircle2 },
};

function StatusBadge({ status }: { status: StatusEntrega }) {
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.icon;
  return (
    <Badge variant="outline" className={cfg.badgeClass}>
      <Icon className="mr-1 h-3 w-3" />{cfg.label}
    </Badge>
  );
}

function fmt(dt: string | null) {
  if (!dt) return "—";
  return new Date(dt).toLocaleDateString("pt-BR");
}

function exportCSV(data: PainelLogisticoData["entregas"]) {
  const header = ["Doc","NF","Data","Previsão","Cliente","Transportadora","UF","Status"];
  const rows = data.map((e) => [
    e.docNum, e.numAtCard || "", fmt(e.docDate), fmt(e.docDueDate),
    `"${e.cardName}"`, `"${e.transportadora}"`, e.uf,
    STATUS_CONFIG[e.status].label,
  ]);
  const csv = [header, ...rows].map((r) => r.join(";")).join("\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `logistica_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function PainelLogistico() {
  const [dados, setDados] = useState<PainelLogisticoData | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [filtroStatus, setFiltroStatus] = useState<string>("todos");
  const [filtroTexto, setFiltroTexto] = useState("");
  const [dataInicio, setDataInicio] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
  });
  const [dataFim, setDataFim] = useState(() => new Date().toISOString().slice(0, 10));

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      const res = await getPainelLogistico({ dataInicio, dataFim, ambiente: "PRD", empresaId: "LATAM" });
      setDados(res);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar dados.");
    } finally {
      setLoading(false);
    }
  }, [dataInicio, dataFim]);

  useEffect(() => { carregar(); }, [carregar]);

  const entregasFiltradas = (dados?.entregas ?? []).filter((e) => {
    if (filtroStatus !== "todos" && e.status !== filtroStatus) return false;
    if (filtroTexto) {
      const t = filtroTexto.toLowerCase();
      return (
        String(e.docNum).includes(t) ||
        (e.numAtCard || "").toLowerCase().includes(t) ||
        e.cardName.toLowerCase().includes(t) ||
        e.transportadora.toLowerCase().includes(t) ||
        e.uf.toLowerCase().includes(t)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Painel Logístico</h1>
          <p className="mt-1 text-sm text-muted-foreground">Follow-up em tempo real · SAP Delivery Notes</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} className="h-8 w-36 text-sm" />
          <span className="text-sm text-muted-foreground">até</span>
          <Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} className="h-8 w-36 text-sm" />
          <Button variant="outline" size="sm" onClick={carregar} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          {dados && (
            <Button variant="outline" size="sm" onClick={() => exportCSV(dados.entregas)}>
              <Download className="mr-1 h-4 w-4" /> CSV
            </Button>
          )}
        </div>
      </div>

      {erro && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {erro}
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {[
          { label: "Pedidos",         value: dados?.kpis.totalPedidos,       icon: Package,       sub: `${dados?.kpis.totalPedidos ?? 0} unidades` },
          { label: "Transportadoras", value: dados?.kpis.totalTransportadoras, icon: Truck,        sub: undefined },
          { label: "Pendentes",       value: dados?.kpis.pendentes,          icon: Clock,          sub: undefined, destaque: "yellow" },
          { label: "Em Trânsito",     value: dados?.kpis.emTransito,         icon: ArrowRightLeft, sub: undefined, destaque: "blue" },
          { label: "Entregues",       value: dados?.kpis.entregues,          icon: CheckCircle2,   sub: undefined, destaque: "green" },
        ].map(({ label, value, icon: Icon, sub, destaque }) => (
          <Card key={label} className="border-border/60">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
                <Icon className={`h-4 w-4 ${destaque === "yellow" ? "text-yellow-500" : destaque === "blue" ? "text-blue-500" : destaque === "green" ? "text-success" : "text-muted-foreground"}`} />
              </div>
              <p className="mt-2 text-2xl font-semibold">{loading ? "…" : (value ?? 0)}</p>
              {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Gráficos */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Donut — status */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Status dos Pedidos</CardTitle>
          </CardHeader>
          <CardContent>
            {dados && dados.kpis.totalPedidos > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={dados.porStatus}
                    dataKey="valor"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                  >
                    {dados.porStatus.map((entry) => (
                      <Cell key={entry.key} fill={STATUS_CONFIG[entry.key].color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number, name: string) => [v, name]} />
                  <Legend
                    formatter={(value, entry: any) => `${value} ${entry?.payload?.valor ?? ""}`}
                    wrapperStyle={{ fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">
                Sem dados no período
              </div>
            )}
          </CardContent>
        </Card>

        {/* Barras — por UF */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Quantidade por UF</CardTitle>
          </CardHeader>
          <CardContent>
            {dados && dados.porUF.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={dados.porUF.slice(0, 12)} margin={{ left: -20, right: 8, top: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="uf" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
                  <YAxis tickFormatter={formatCompact} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
                  <Tooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  <Bar dataKey="qtd" name="Pedidos" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">Sem dados</div>
            )}
          </CardContent>
        </Card>

        {/* Barras horizontais — transportadoras */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Transportadoras</CardTitle>
          </CardHeader>
          <CardContent>
            {dados && dados.porTransportadora.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={dados.porTransportadora.slice(0, 8)} layout="vertical" margin={{ left: 4, right: 16, top: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                  <XAxis type="number" tickFormatter={formatCompact} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} stroke="hsl(var(--border))" />
                  <YAxis type="category" dataKey="nome" width={100} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} stroke="hsl(var(--border))" />
                  <Tooltip contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  <Bar dataKey="qtd" name="Pedidos" fill="hsl(var(--chart-4))" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">Sem dados</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabela follow-up */}
      <Card className="border-border/60">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">Follow-up Logístico</CardTitle>
            <div className="flex gap-2">
              <Input
                placeholder="Buscar cliente, NF, transportadora..."
                value={filtroTexto}
                onChange={(e) => setFiltroTexto(e.target.value)}
                className="h-8 w-64 text-sm"
              />
              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="h-8 w-36 text-sm">
                  <SelectValue />
                  <ChevronDown className="ml-1 h-3 w-3" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="em_transito">Em Trânsito</SelectItem>
                  <SelectItem value="entregue">Entregue</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Carregando dados do SAP...
            </div>
          ) : entregasFiltradas.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">Nenhum registro encontrado.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Doc.</TableHead>
                  <TableHead>NF</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Previsão</TableHead>
                  <TableHead>Transportadora</TableHead>
                  <TableHead>UF</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entregasFiltradas.map((e) => (
                  <TableRow key={e.docEntry}>
                    <TableCell className="font-mono text-sm">{e.docNum}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{e.numAtCard || "—"}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-sm" title={e.cardName}>{e.cardName}</TableCell>
                    <TableCell className="text-sm">{fmt(e.docDate)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{fmt(e.docDueDate)}</TableCell>
                    <TableCell className="max-w-[140px] truncate text-sm" title={e.transportadora}>{e.transportadora}</TableCell>
                    <TableCell className="text-sm font-medium">{e.uf}</TableCell>
                    <TableCell><StatusBadge status={e.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
