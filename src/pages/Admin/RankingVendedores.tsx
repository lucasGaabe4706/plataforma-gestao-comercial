import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";

type RankingItem = {
  id_vendedor: number;
  nome: string;
  cargo: string;
  foto: string | null;
  meta_receita: number;
  realizado: number;
  pipeline: number;
  pct: number;
};

const BACKEND_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

const AVATAR_COLORS = [
  "bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-orange-500",
  "bg-rose-500", "bg-cyan-500", "bg-amber-500", "bg-pink-500",
];
function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }
function getInitials(nome: string) {
  return nome.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();
}

function Avatar({ item, size = "h-10 w-10", textSize = "text-xs" }: {
  item: RankingItem; size?: string; textSize?: string;
}) {
  if (item.foto) {
    return (
      <div className={`${size} rounded-full overflow-hidden shrink-0`}>
        <img
          src={`${BACKEND_URL}${item.foto}`}
          alt={item.nome}
          className="w-full h-full object-cover"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
        />
      </div>
    );
  }
  return (
    <div className={`${size} rounded-full ${avatarColor(item.id_vendedor)} flex items-center justify-center shrink-0`}>
      <span className={`${textSize} font-semibold text-white`}>{getInitials(item.nome)}</span>
    </div>
  );
}

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);

function mesLabel(mesAno: string) {
  const [ano, mes] = mesAno.split("-");
  const nomes = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
  return `${nomes[Number(mes) - 1]}/${ano}`;
}

function offsetMes(mesAno: string, delta: number) {
  const [ano, mes] = mesAno.split("-").map(Number);
  const d = new Date(ano, mes - 1 + delta, 1);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}`;
}

function mesAtual() {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${m}`;
}

const PODIUM_STYLE = [
  { medal: "🥇", ring: "border-yellow-400/60 bg-yellow-500/10", text: "text-yellow-600", size: "h-14 w-14", textSize: "text-base" },
  { medal: "🥈", ring: "border-zinc-400/60 bg-zinc-500/10",   text: "text-zinc-600",   size: "h-12 w-12", textSize: "text-sm" },
  { medal: "🥉", ring: "border-orange-400/60 bg-orange-500/10", text: "text-orange-600", size: "h-12 w-12", textSize: "text-sm" },
];

function barColor(pct: number) {
  if (pct >= 80) return "bg-emerald-500";
  if (pct >= 50) return "bg-amber-500";
  return "bg-rose-500";
}

export default function RankingVendedores() {
  const [mes, setMes] = useState(mesAtual());
  const [ranking, setRanking] = useState<RankingItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/api/metas/ranking?mes=${mes}`)
      .then((data) => { if (data?.ok) setRanking(data.ranking ?? []); })
      .catch(() => toast.error("Erro ao carregar ranking."))
      .finally(() => setLoading(false));
  }, [mes]);

  const top3 = ranking.slice(0, 3);
  const restante = ranking.slice(3);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Trophy className="h-6 w-6 text-primary" />
            Ranking de Vendas
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Performance do time em relação às metas mensais.
          </p>
        </div>
      </div>

      {/* Navegação de mês */}
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setMes((m) => offsetMes(m, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium w-20 text-center">{mesLabel(mes)}</span>
        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setMes((m) => offsetMes(m, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        {mes !== mesAtual() && (
          <Button variant="ghost" size="sm" className="text-xs h-8" onClick={() => setMes(mesAtual())}>
            Mês atual
          </Button>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl border border-border/60 bg-card p-5 animate-pulse space-y-3">
                <div className="mx-auto h-14 w-14 rounded-full bg-muted" />
                <div className="h-3 w-24 mx-auto bg-muted rounded" />
                <div className="h-4 w-16 mx-auto bg-muted rounded" />
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4 border-b border-border/40 animate-pulse">
                <div className="h-10 w-10 rounded-full bg-muted shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-32 bg-muted rounded" />
                  <div className="h-2 w-48 bg-muted rounded" />
                </div>
                <div className="h-4 w-16 bg-muted rounded" />
              </div>
            ))}
          </div>
        </div>
      ) : ranking.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-20 text-muted-foreground">
          <Trophy className="h-12 w-12 opacity-20" />
          <p className="text-sm">Nenhuma meta definida para {mesLabel(mes)}.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Pódio */}
          {top3.length >= 1 && (
            <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(top3.length, 3)}, 1fr)` }}>
              {top3.map((item, idx) => {
                const s = PODIUM_STYLE[idx];
                return (
                  <div key={item.id_vendedor} className={`rounded-2xl border ${s.ring} bg-card px-4 py-5 flex flex-col items-center gap-2 text-center`}>
                    <span className="text-2xl">{s.medal}</span>
                    <Avatar item={item} size={s.size} textSize={s.textSize} />
                    <p className="text-sm font-semibold leading-tight">{item.nome.split(" ")[0]}</p>
                    <p className={`text-lg font-bold tabular-nums ${s.text}`}>{item.pct.toFixed(0)}%</p>
                    <p className="text-xs text-muted-foreground">{formatBRL(item.realizado)}</p>
                    {/* barra */}
                    <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden mt-1">
                      <div
                        className={`h-full rounded-full ${barColor(item.pct)}`}
                        style={{ width: `${Math.min(100, item.pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tabela completa */}
          <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
            <div className="grid grid-cols-[auto_auto_1fr_auto_auto] items-center gap-4 px-5 py-2.5 bg-muted/30">
              <div className="w-6 text-center" />
              <div className="w-10" />
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Vendedor</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-48 hidden sm:block">Progresso</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-14 text-right">%</span>
            </div>
            <div className="divide-y divide-border/40">
              {ranking.map((item, idx) => (
                <div key={item.id_vendedor} className="grid grid-cols-[auto_auto_1fr_auto_auto] items-center gap-4 px-5 py-3.5 hover:bg-muted/20 transition-colors">
                  <span className="w-6 text-xs font-semibold text-muted-foreground text-center">{idx + 1}</span>
                  <Avatar item={item} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.nome}</p>
                    <p className="text-xs text-muted-foreground truncate tabular-nums">
                      {formatBRL(item.realizado)} <span className="text-muted-foreground/50">de</span> {formatBRL(item.meta_receita)}
                    </p>
                  </div>
                  <div className="w-48 hidden sm:block">
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor(item.pct)}`}
                        style={{ width: `${Math.min(100, item.pct)}%` }}
                      />
                    </div>
                  </div>
                  <div className="w-14 text-right">
                    <span className={`text-sm font-semibold tabular-nums ${
                      item.pct >= 80 ? "text-emerald-600" : item.pct >= 50 ? "text-amber-600" : "text-rose-500"
                    }`}>
                      {item.pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
