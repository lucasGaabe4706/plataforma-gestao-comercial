import { useEffect, useState, useCallback } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ChevronLeft, ChevronRight, Trophy, RefreshCw } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
const ar70Logo = "/assets/lscompany-logo.svg";
const ar70LogoBranco = "/assets/lscompany-logo-white.svg";

// ─── Tipos ────────────────────────────────────────────────────────────────────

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

type HubOSStats = {
  meta_total: number;
  realizado_total: number;
  pct: number;
};

// ─── Constantes ───────────────────────────────────────────────────────────────

const API_URL = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

function resolveFoto(foto: string | null): string | null {
  if (!foto) return null;
  const c = foto.trim();
  if (c.startsWith("http://") || c.startsWith("https://")) return c;
  if (c.startsWith("/api/uploads/")) return `${API_URL}${c.replace(/^\/api/, "")}`;
  if (c.startsWith("/uploads/")) return `${API_URL}${c}`;
  if (c.startsWith("uploads/")) return `${API_URL}/${c}`;
  return `${API_URL}/uploads/fotos/${c.replace(/^\/+/, "")}`;
}

const AVATAR_COLORS = [
  "bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-orange-500",
  "bg-rose-500", "bg-cyan-500", "bg-amber-500", "bg-pink-500",
];

const MARCOS = [25, 50, 75, 100];

const PODIUM_STYLE = [
  { medal: "🥇", ring: "border-yellow-400/60 bg-yellow-500/10", text: "text-yellow-600", size: "h-14 w-14", textSize: "text-base" },
  { medal: "🥈", ring: "border-zinc-400/60 bg-zinc-500/10", text: "text-zinc-500", size: "h-12 w-12", textSize: "text-sm" },
  { medal: "🥉", ring: "border-orange-400/60 bg-orange-500/10", text: "text-orange-600", size: "h-12 w-12", textSize: "text-sm" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function avatarColor(id: number) { return AVATAR_COLORS[id % AVATAR_COLORS.length]; }

function getInitials(nome: string) {
  return nome.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();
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
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function barColor(pct: number) {
  if (pct >= 100) return "bg-emerald-500";
  if (pct >= 75)  return "bg-emerald-500";
  if (pct >= 50)  return "bg-amber-500";
  return "bg-rose-500";
}

function hubosBarColor(pct: number) {
  if (pct >= 75) return "from-emerald-500 to-emerald-400";
  if (pct >= 50) return "from-amber-500 to-amber-400";
  return "from-rose-500 to-rose-400";
}

function hubosStatusBadge(pct: number) {
  if (pct >= 100) return { label: "Meta batida!", cls: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30" };
  if (pct >= 75)  return { label: "No ritmo", cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" };
  if (pct >= 50)  return { label: "Atenção", cls: "bg-amber-500/15 text-amber-600 border-amber-500/30" };
  return { label: "Em risco", cls: "bg-rose-500/15 text-rose-600 border-rose-500/30" };
}

// ─── Avatar ───────────────────────────────────────────────────────────────────

function VendedorAvatar({
  item, size = "h-10 w-10", textSize = "text-xs",
}: { item: RankingItem; size?: string; textSize?: string }) {
  const [erro, setErro] = useState(false);
  const src = resolveFoto(item.foto);

  if (src && !erro) {
    return (
      <div className={`${size} rounded-full overflow-hidden shrink-0`}>
        <img
          src={src}
          alt={item.nome}
          className="w-full h-full object-cover"
          onError={() => setErro(true)}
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

// ─── Progress bar com marcos ──────────────────────────────────────────────────

function BarraProgresso({ pct, height = "h-1.5" }: { pct: number; height?: string }) {
  return (
    <div className={`relative ${height} rounded-full bg-muted overflow-hidden`}>
      <div
        className={`absolute inset-y-0 left-0 rounded-full ${barColor(pct)}`}
        style={{ width: `${Math.min(100, pct)}%` }}
      />
      {MARCOS.map((marco) => (
        <div
          key={marco}
          className="absolute top-0 bottom-0 w-px bg-background/50 z-10"
          style={{ left: `${marco}%` }}
        />
      ))}
    </div>
  );
}

// ─── Card Meta HubOS ─────────────────────────────────────────────────────────

function MetaHubOSCard({
  teison, mes, syncing, onSync, ehMesAtual,
}: {
  teison: HubOSStats;
  mes: string;
  syncing: boolean;
  onSync: () => void;
  ehMesAtual: boolean;
}) {
  const { theme } = useTheme();
  const { pct, meta_total, realizado_total } = teison;
  const badge = hubosStatusBadge(pct);

  const marcosAtingidos = MARCOS.filter((m) => pct >= m);
  const proximoMarco = MARCOS.find((m) => pct < m);

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6">
      {/* Header do card */}
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3">
          <img
            src={theme === "dark" ? ar70LogoBranco : ar70Logo}
            alt="LS Company"
            className="h-7 w-auto object-contain"
          />
          <div>
            <h2 className="text-base font-semibold leading-tight">Meta HubOS</h2>
            <p className="text-xs text-muted-foreground">{mesLabel(mes)}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${badge.cls}`}>
            {badge.label}
          </span>
          {ehMesAtual && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={onSync}
              disabled={syncing}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Atualizando..." : "Atualizar"}
            </Button>
          )}
        </div>
      </div>

      {/* Valores */}
      <div className="flex items-end gap-3 mb-1">
        <span className={`text-4xl font-bold tabular-nums leading-none ${
          pct >= 75 ? "text-emerald-600" : pct >= 50 ? "text-amber-600" : "text-rose-500"
        }`}>
          {pct.toFixed(1)}%
        </span>
        <span className="text-sm text-muted-foreground mb-1">atingido</span>
      </div>

      <p className="text-sm text-muted-foreground mb-5">
        <span className="font-medium text-foreground">{formatBRL(realizado_total)}</span>
        {" "}<span className="opacity-50">de</span>{" "}
        {formatBRL(meta_total)}
      </p>

      {/* Barra de progresso com marcos */}
      <div className="relative mb-7">
        <div className="relative h-4 rounded-full bg-muted overflow-hidden">
          <div
            className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r ${hubosBarColor(pct)} transition-all duration-700`}
            style={{ width: `${Math.min(100, pct)}%` }}
          />
        </div>
        {/* Marcadores */}
        {MARCOS.map((marco) => (
          <div
            key={marco}
            className="absolute top-0 bottom-0 flex flex-col items-center"
            style={{ left: `${marco}%`, transform: "translateX(-50%)" }}
          >
            <div className="w-px h-4 bg-background/60 z-10" />
            <span className="mt-1 text-[10px] text-muted-foreground font-medium whitespace-nowrap">
              {marco}%
            </span>
          </div>
        ))}
      </div>

      {/* Chips de marcos */}
      {meta_total > 0 && (
        <div className="flex gap-2 flex-wrap">
          {MARCOS.map((marco) => {
            const atingido = pct >= marco;
            const proximo = marco === proximoMarco;
            return (
              <span
                key={marco}
                className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${
                  atingido
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600"
                    : proximo
                      ? "bg-blue-500/10 border-blue-500/30 text-blue-600"
                      : "bg-muted/50 border-border/50 text-muted-foreground"
                }`}
              >
                {atingido ? "✓" : proximo ? "→" : ""} {marco}%
                {atingido && marcosAtingidos[marcosAtingidos.length - 1] === marco && " 🎉"}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────

export default function RankingVendedores() {
  const [mes, setMes] = useState(mesAtual());
  const [ranking, setRanking] = useState<RankingItem[]>([]);
  const [teison, setTeison] = useState<HubOSStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const ehMesAtual = mes === mesAtual();

  const fetchRanking = useCallback(() => {
    setLoading(true);
    apiFetch(`/api/metas/ranking?mes=${mes}`)
      .then((data) => {
        if (data?.ok) {
          setRanking(data.ranking ?? []);
          setTeison(data.teison ?? null);
        }
      })
      .catch(() => toast.error("Erro ao carregar ranking."))
      .finally(() => setLoading(false));
  }, [mes]);

  useEffect(() => { fetchRanking(); }, [fetchRanking]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await apiFetch("/api/metas/sync", { method: "POST" });
      toast.success("Faturamento atualizado com sucesso!");
      fetchRanking();
    } catch {
      toast.error("Erro ao sincronizar. Tente novamente.");
    } finally {
      setSyncing(false);
    }
  };

  const top3 = ranking.slice(0, 3);
  const restante = ranking.slice(3);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <main className="flex-1 container mx-auto max-w-4xl px-4 py-6 space-y-6">
        {/* Título da página */}
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-semibold">Ranking de Vendas</h1>
        </div>

        {/* Meta HubOS */}
        {teison && (
          <MetaHubOSCard
            teison={teison}
            mes={mes}
            syncing={syncing}
            onSync={handleSync}
            ehMesAtual={ehMesAtual}
          />
        )}

        {/* Navegação de mês */}
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setMes((m) => offsetMes(m, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm font-medium w-20 text-center">{mesLabel(mes)}</span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setMes((m) => offsetMes(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {!ehMesAtual && (
            <Button variant="ghost" size="sm" className="text-xs h-8" onClick={() => setMes(mesAtual())}>
              Mês atual
            </Button>
          )}
        </div>

        {/* Conteúdo */}
        {loading ? (
          <LoadingState />
        ) : ranking.length === 0 ? (
          <EmptyState mes={mes} />
        ) : (
          <div className="space-y-5">
            {/* Pódio */}
            {top3.length >= 1 && (
              <div
                className="grid gap-4"
                style={{ gridTemplateColumns: `repeat(${Math.min(top3.length, 3)}, 1fr)` }}
              >
                {top3.map((item, idx) => {
                  const s = PODIUM_STYLE[idx];
                  return (
                    <div
                      key={item.id_vendedor}
                      className={`rounded-2xl border ${s.ring} bg-card px-4 py-5 flex flex-col items-center gap-2 text-center`}
                    >
                      <span className="text-2xl">{s.medal}</span>
                      <VendedorAvatar item={item} size={s.size} textSize={s.textSize} />
                      <p className="text-sm font-semibold leading-tight">{item.nome.split(" ")[0]}</p>
                      <p className={`text-xl font-bold tabular-nums ${s.text}`}>{item.pct.toFixed(0)}%</p>
                      <p className="text-xs text-muted-foreground">{formatBRL(item.realizado)}</p>
                      <BarraProgresso pct={item.pct} height="h-1.5" />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Tabela completa */}
            <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
              <div className="grid grid-cols-[auto_auto_1fr_auto_auto] items-center gap-4 px-5 py-2.5 bg-muted/30">
                <div className="w-6" />
                <div className="w-10" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Vendedor
                </span>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-36 hidden sm:block">
                  Progresso
                </span>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-14 text-right">
                  %
                </span>
              </div>

              <div className="divide-y divide-border/40">
                {ranking.map((item, idx) => (
                  <div
                    key={item.id_vendedor}
                    className="grid grid-cols-[auto_auto_1fr_auto_auto] items-center gap-4 px-5 py-3.5 hover:bg-muted/20 transition-colors"
                  >
                    <span className="w-6 text-xs font-semibold text-muted-foreground text-center">
                      {idx + 1}
                    </span>
                    <VendedorAvatar item={item} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{item.nome}</p>
                      <p className="text-xs text-muted-foreground truncate tabular-nums">
                        {formatBRL(item.realizado)}{" "}
                        <span className="opacity-50">de</span>{" "}
                        {formatBRL(item.meta_receita)}
                      </p>
                    </div>
                    <div className="w-36 hidden sm:block">
                      <BarraProgresso pct={item.pct} height="h-2" />
                    </div>
                    <div className="w-14 text-right">
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          item.pct >= 100 ? "text-emerald-600"
                          : item.pct >= 75 ? "text-emerald-600"
                          : item.pct >= 50 ? "text-amber-600"
                          : "text-rose-500"
                        }`}
                      >
                        {item.pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Legenda dos marcos */}
            <div className="flex items-center gap-4 px-1">
              <span className="text-xs text-muted-foreground">Marcos:</span>
              {MARCOS.map((marco) => (
                <span key={marco} className="flex items-center gap-1 text-xs text-muted-foreground">
                  <span className="inline-block w-px h-3 bg-muted-foreground/40" />
                  {marco}%
                </span>
              ))}
            </div>
          </div>
        )}
      </main>

    </div>
  );
}

// ─── Estados auxiliares ───────────────────────────────────────────────────────

function LoadingState() {
  return (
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
  );
}

function EmptyState({ mes }: { mes: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-20 text-muted-foreground">
      <Trophy className="h-12 w-12 opacity-20" />
      <p className="text-sm">Nenhuma meta definida para {mesLabel(mes)}.</p>
    </div>
  );
}
