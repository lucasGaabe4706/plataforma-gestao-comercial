import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { TrendingUp, TrendingDown, Minus, AlertTriangle } from "lucide-react";

type MetaData = {
  mes: string;
  meta: number | null;
  realizado: number;
  pipeline: number;
  projecao: number;
  pct: number | null;
  dias_totais: number;
  dias_restantes: number;
  ritmo_necessario: number;
};

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(v);

const mesLabel = (mesAno: string) => {
  const [ano, mes] = mesAno.split("-");
  const nomes = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  return `${nomes[Number(mes) - 1]}/${ano}`;
};

type Props = { idVendedor: number };

export default function PainelMeta({ idVendedor }: Props) {
  const [data, setData] = useState<MetaData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!idVendedor) { setLoading(false); return; }
    apiFetch(`/api/metas/vendedor/${idVendedor}`)
      .then((res) => { if (res?.ok) setData(res); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [idVendedor]);

  const status = useMemo(() => {
    if (!data?.pct) return null;
    const pct = data.pct;
    if (pct >= 80) return { label: "No ritmo", color: "text-emerald-600", bg: "bg-emerald-500/10", border: "border-emerald-500/30", Icon: TrendingUp };
    if (pct >= 50) return { label: "Atenção",  color: "text-amber-600",   bg: "bg-amber-500/10",   border: "border-amber-500/30",   Icon: Minus };
    return            { label: "Em risco",  color: "text-rose-600",    bg: "bg-rose-500/10",    border: "border-rose-500/30",    Icon: TrendingDown };
  }, [data]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-border/60 bg-card p-5 animate-pulse">
        <div className="h-4 w-32 bg-muted rounded mb-4" />
        <div className="h-3 w-full bg-muted rounded mb-2" />
        <div className="h-6 w-24 bg-muted rounded" />
      </div>
    );
  }

  if (!data || data.meta === null) {
    return null;
  }

  const barPct = Math.min(100, data.pct ?? 0);
  const barColor = barPct >= 80 ? "bg-emerald-500" : barPct >= 50 ? "bg-amber-500" : "bg-rose-500";

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5 space-y-4">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Meta de {mesLabel(data.mes)}
          </p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums">
            {formatBRL(data.realizado)}
            <span className="ml-1.5 text-sm font-normal text-muted-foreground">
              de {formatBRL(data.meta!)}
            </span>
          </p>
        </div>
        {status && (
          <div className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shrink-0 ${status.color} ${status.bg} ${status.border}`}>
            <status.Icon className="h-3.5 w-3.5" />
            {status.label}
          </div>
        )}
      </div>

      {/* Barra de progresso */}
      <div className="space-y-1.5">
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${barColor}`}
            style={{ width: `${barPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{(data.pct ?? 0).toFixed(1)}% atingido</span>
          <span>{data.dias_restantes} dia{data.dias_restantes !== 1 ? "s" : ""} restante{data.dias_restantes !== 1 ? "s" : ""}</span>
        </div>
      </div>

      {/* Métricas secundárias */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="rounded-xl bg-muted/30 px-4 py-3">
          <p className="text-xs text-muted-foreground">Pipeline em aberto</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatBRL(data.pipeline)}</p>
        </div>
        <div className="rounded-xl bg-muted/30 px-4 py-3">
          <p className="text-xs text-muted-foreground">Projeção do mês</p>
          <p className={`mt-0.5 text-sm font-semibold tabular-nums ${data.projecao >= data.meta! ? "text-emerald-600" : "text-rose-500"}`}>
            {formatBRL(data.projecao)}
          </p>
        </div>
      </div>

      {/* Insight de ritmo */}
      {data.ritmo_necessario > 0 && data.dias_restantes > 0 && (
        <div className="flex items-start gap-2 rounded-xl bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-500" />
          <span>
            Para bater a meta, você precisa fechar{" "}
            <strong className="text-foreground">{formatBRL(data.ritmo_necessario)}/dia</strong>{" "}
            nos próximos {data.dias_restantes} dia{data.dias_restantes !== 1 ? "s" : ""}.
          </span>
        </div>
      )}
    </div>
  );
}
