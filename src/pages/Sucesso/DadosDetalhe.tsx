import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { ArrowLeft, Send, CheckCircle2, Eye, Clock, TrendingUp, Copy, Check, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie,
} from "recharts";

// ─── tipos ──────────────────────────────────────────────────────────────────
type Template = { id: number; nome: string; descricao: string | null };
type Kpis = {
  total_enviado: number; total_respondido: number;
  total_visualizado: number; total_pendente: number;
  taxa_resposta: number | null; media_nps: number | null;
  media_avaliacao: number | null; pct_satisfacao: number | null;
};
type Envio = {
  id: number; slug: string; status: string; criado_em: string;
  visualizado_em: string | null; respondido_em: string | null;
  cliente_nome: string; cpf_cnpj: string; cliente_email: string | null;
};
type RespostaCampo = { label: string; tipo: string; valor: string | null; ordem: number };
type Dist = { valor: string; count: number };
type CampoAnalytics = {
  campo_id: number; label: string; tipo: string; obrigatorio: boolean;
  distribuicao: Dist[];
};
type CampoPulado = { campo_id: number; label: string; tipo: string; pulados: number; total_respostas: number };
type Funil = {
  enviados: number; visitas: number; respondidos: number;
  taxa_conclusao: number | null; avg_tempo: number | null;
};
type Analytics = { funil: Funil; por_campo: CampoAnalytics[]; campos_pulados: CampoPulado[] };

// ─── helpers ─────────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<string, { label: string; class: string }> = {
  pendente:    { label: "Pendente",    class: "bg-slate-100 text-slate-600 border-slate-200" },
  visualizado: { label: "Visualizado", class: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  respondido:  { label: "Respondido",  class: "bg-green-50 text-green-700 border-green-200" },
};
const APP_URL = window.location.origin;

function fmt(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
function fmtTempo(s: number | null) {
  if (!s) return "—";
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

// ─── Tab button ──────────────────────────────────────────────────────────────
function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
      }`}
    >
      {children}
    </button>
  );
}

// ─── Donut simples ───────────────────────────────────────────────────────────
function Donut({ pct, color = "#22c55e" }: { pct: number; color?: string }) {
  const r = 44, cx = 52, cy = 52;
  const circ = 2 * Math.PI * r;
  const filled = (Math.min(pct, 100) / 100) * circ;
  return (
    <svg width={104} height={104} className="rotate-[-90deg]">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="currentColor" strokeWidth={10} className="text-muted/30" />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={10}
        strokeDasharray={`${filled} ${circ - filled}`} strokeLinecap="round" />
    </svg>
  );
}

// ─── page ────────────────────────────────────────────────────────────────────
export default function DadosDetalhe() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [template, setTemplate] = useState<Template | null>(null);
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [aba, setAba] = useState<"respostas" | "analise" | "conclusao">("analise");

  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroDe, setFiltroDe] = useState("");
  const [filtroAte, setFiltroAte] = useState("");
  const [filtroCliente, setFiltroCliente] = useState("");

  const [respostaEnvio, setRespostaEnvio] = useState<Envio | null>(null);
  const [respostaCampos, setRespostaCampos] = useState<RespostaCampo[]>([]);
  const [copiado, setCopiado] = useState<number | null>(null);

  const carregar = useCallback(async () => {
    const params = new URLSearchParams();
    if (filtroStatus) params.set("status", filtroStatus);
    if (filtroDe)     params.set("de", filtroDe);
    if (filtroAte)    params.set("ate", filtroAte);
    const d = await apiFetch(`/api/sucesso/dados/${id}?${params}`);
    if (!d?.ok) return;
    setTemplate(d.template);
    setKpis(d.kpis);
    setEnvios(d.envios ?? []);
  }, [id, filtroStatus, filtroDe, filtroAte]);

  useEffect(() => { carregar(); }, [carregar]);

  useEffect(() => {
    apiFetch(`/api/sucesso/dados/${id}/analytics`).then((d) => {
      if (d?.ok) setAnalytics(d);
    });
  }, [id]);

  const enviosFiltrados = filtroCliente.trim()
    ? envios.filter((e) =>
        e.cliente_nome.toLowerCase().includes(filtroCliente.toLowerCase()) ||
        e.cpf_cnpj.includes(filtroCliente))
    : envios;

  async function verResposta(envio: Envio) {
    const d = await apiFetch(`/api/sucesso/envios/${envio.id}/resposta`);
    if (!d?.ok) return toast.error("Erro ao carregar resposta.");
    setRespostaCampos(d.respostas_campos ?? []);
    setRespostaEnvio(envio);
  }

  function copiarLink(envio: Envio) {
    navigator.clipboard.writeText(`${APP_URL}/nps/${envio.slug}`);
    setCopiado(envio.id);
    setTimeout(() => setCopiado(null), 2000);
  }

  return (
    <div className="p-6 md:p-10 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/sucesso/dados")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Resultados
        </Button>
      </div>
      {template && (
        <div>
          <h1 className="text-3xl font-bold">{template.nome}</h1>
          {template.descricao && <p className="text-muted-foreground">{template.descricao}</p>}
        </div>
      )}

      {/* KPIs rápidos */}
      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard icon={Send}         label="Enviados"      value={kpis.total_enviado}     />
          <KpiCard icon={CheckCircle2} label="Respondidos"   value={kpis.total_respondido}  color="text-green-600" />
          <KpiCard icon={Eye}          label="Visualizados"  value={kpis.total_visualizado} color="text-yellow-600" />
          <KpiCard icon={Clock}        label="Pendentes"     value={kpis.total_pendente}    color="text-slate-500" />
          <KpiCard icon={TrendingUp}   label="Taxa de resp." value={`${kpis.taxa_resposta ?? 0}%`} color="text-blue-600" />
          {kpis.media_nps !== null && (
            <KpiCard icon={TrendingUp} label="Média NPS"      value={String(kpis.media_nps)}      color="text-purple-600" />
          )}
          {kpis.media_avaliacao !== null && (
            <KpiCard
              icon={Star}
              label="Avaliação média"
              value={`${kpis.media_avaliacao} ★`}
              color="text-yellow-500"
              extra={kpis.pct_satisfacao != null ? `${kpis.pct_satisfacao}% satisfação` : undefined}
            />
          )}
        </div>
      )}

      {/* Abas */}
      <div className="flex gap-2 border-b pb-0">
        <Tab active={aba === "analise"}   onClick={() => setAba("analise")}>Análise de Resultados</Tab>
        <Tab active={aba === "respostas"} onClick={() => setAba("respostas")}>Respostas</Tab>
        <Tab active={aba === "conclusao"} onClick={() => setAba("conclusao")}>Taxa de Conclusão</Tab>
      </div>

      {/* ── ABA: Análise de Resultados ─────────────────────────────────────── */}
      {aba === "analise" && (
        <div className="space-y-6">
          {!analytics || analytics.por_campo.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-xl border border-dashed">
              <p className="text-sm text-muted-foreground">Nenhuma resposta coletada ainda.</p>
            </div>
          ) : (
            analytics.por_campo.map((c) => (
              <Card key={c.campo_id} className="p-5 shadow-sm">
                <div className="flex items-start justify-between gap-2 mb-4">
                  <div>
                    <p className="font-semibold">{c.label}</p>
                    <p className="text-xs text-muted-foreground capitalize">{c.tipo}</p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-xs">
                    {c.distribuicao.reduce((a, x) => a + x.count, 0)} respostas
                  </Badge>
                </div>
                <GraficoCampo campo={c} />
              </Card>
            ))
          )}
        </div>
      )}

      {/* ── ABA: Respostas ─────────────────────────────────────────────────── */}
      {aba === "respostas" && (
        <div className="space-y-4">
          {/* Filtros */}
          <Card className="p-4 shadow-sm">
            <div className="flex flex-wrap gap-3 items-end">
              <div>
                <Label className="text-xs">Status</Label>
                <select
                  className="mt-1 block rounded-md border bg-background px-3 py-1.5 text-sm"
                  value={filtroStatus}
                  onChange={(e) => setFiltroStatus(e.target.value)}
                >
                  <option value="">Todos</option>
                  <option value="pendente">Pendente</option>
                  <option value="visualizado">Visualizado</option>
                  <option value="respondido">Respondido</option>
                </select>
              </div>
              <div>
                <Label className="text-xs">De</Label>
                <Input type="date" className="mt-1 h-8 text-sm" value={filtroDe} onChange={(e) => setFiltroDe(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs">Até</Label>
                <Input type="date" className="mt-1 h-8 text-sm" value={filtroAte} onChange={(e) => setFiltroAte(e.target.value)} />
              </div>
              <div className="flex-1 min-w-40">
                <Label className="text-xs">Buscar cliente</Label>
                <Input className="mt-1 h-8 text-sm" placeholder="Nome ou CPF/CNPJ..." value={filtroCliente} onChange={(e) => setFiltroCliente(e.target.value)} />
              </div>
              <Button size="sm" variant="outline" onClick={() => { setFiltroStatus(""); setFiltroDe(""); setFiltroAte(""); setFiltroCliente(""); }}>
                Limpar
              </Button>
            </div>
          </Card>

          <div className="rounded-lg border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Cliente</th>
                  <th className="px-4 py-3 text-left font-medium">CPF / CNPJ</th>
                  <th className="px-4 py-3 text-left font-medium">Enviado em</th>
                  <th className="px-4 py-3 text-left font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                {enviosFiltrados.map((e) => {
                  const sc = STATUS_CONFIG[e.status] ?? STATUS_CONFIG.pendente;
                  return (
                    <tr key={e.id} className="border-t hover:bg-muted/20">
                      <td className="px-4 py-3 font-medium">{e.cliente_nome}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{e.cpf_cnpj}</td>
                      <td className="px-4 py-3 text-muted-foreground">{fmt(e.criado_em)}</td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className={`text-xs ${sc.class}`}>{sc.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <Button size="sm" variant="ghost" onClick={() => copiarLink(e)} title="Copiar link">
                          {copiado === e.id ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
                        </Button>
                        {e.status === "respondido" && (
                          <Button size="sm" variant="outline" onClick={() => verResposta(e)}>Ver respostas</Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {enviosFiltrados.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">Nenhum envio encontrado.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── ABA: Taxa de Conclusão ──────────────────────────────────────────── */}
      {aba === "conclusao" && analytics && (
        <TaxaConclusao analytics={analytics} />
      )}
      {aba === "conclusao" && !analytics && (
        <div className="flex h-48 items-center justify-center">
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      )}

      {/* Dialog respostas */}
      <Dialog open={!!respostaEnvio} onOpenChange={(v) => !v && setRespostaEnvio(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Respostas — {respostaEnvio?.cliente_nome}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 max-h-[60vh] overflow-y-auto">
            {respostaCampos.length === 0 && (
              <p className="text-sm text-muted-foreground">Sem respostas registradas.</p>
            )}
            {respostaCampos.map((rc, i) => (
              <div key={i} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground mb-1">{rc.label}</p>
                <RenderResposta tipo={rc.tipo} valor={rc.valor} />
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ icon: Icon, label, value, color = "text-primary", extra }: {
  icon: typeof Send; label: string; value: number | string; color?: string; extra?: string;
}) {
  return (
    <Card className="p-4 shadow-sm text-center">
      <Icon className={`mx-auto h-5 w-5 ${color}`} />
      <p className="mt-2 text-2xl font-bold">{value}</p>
      {extra && <p className="text-sm font-semibold text-green-600">{extra}</p>}
      <p className="text-xs text-muted-foreground">{label}</p>
    </Card>
  );
}

// ─── Gráfico por tipo de campo ────────────────────────────────────────────────
function GraficoCampo({ campo }: { campo: CampoAnalytics }) {
  const { tipo, distribuicao } = campo;
  const total = distribuicao.reduce((a, x) => a + x.count, 0);

  if (tipo === "nps") {
    const npsData = Array.from({ length: 11 }, (_, i) => {
      const found = distribuicao.find((d) => d.valor === String(i));
      return { label: String(i), count: found?.count ?? 0 };
    });
    const promotores = distribuicao.filter((d) => Number(d.valor) >= 9).reduce((a, x) => a + x.count, 0);
    const neutros    = distribuicao.filter((d) => Number(d.valor) >= 7 && Number(d.valor) <= 8).reduce((a, x) => a + x.count, 0);
    const detratores = distribuicao.filter((d) => Number(d.valor) <= 6).reduce((a, x) => a + x.count, 0);
    const score = total > 0 ? Math.round(((promotores - detratores) / total) * 100) : 0;

    const barColor = (label: string) => {
      const n = Number(label);
      if (n >= 9) return "#22c55e";
      if (n >= 7) return "#eab308";
      return "#ef4444";
    };

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-lg bg-red-50 p-3 border border-red-100">
            <p className="text-2xl font-bold text-red-600">{detratores}</p>
            <p className="text-xs text-red-500 mt-0.5">Detratores (0–6)</p>
          </div>
          <div className="rounded-lg bg-yellow-50 p-3 border border-yellow-100">
            <p className="text-2xl font-bold text-yellow-600">{neutros}</p>
            <p className="text-xs text-yellow-500 mt-0.5">Neutros (7–8)</p>
          </div>
          <div className="rounded-lg bg-green-50 p-3 border border-green-100">
            <p className="text-2xl font-bold text-green-600">{promotores}</p>
            <p className="text-xs text-green-500 mt-0.5">Promotores (9–10)</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <p className="text-sm text-muted-foreground">NPS Score:</p>
          <span className={`text-lg font-bold ${score >= 50 ? "text-green-600" : score >= 0 ? "text-yellow-600" : "text-red-600"}`}>
            {score > 0 ? `+${score}` : score}
          </span>
        </div>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={npsData} barSize={24}>
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip formatter={(v) => [v, "Respostas"]} />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {npsData.map((entry) => (
                <Cell key={entry.label} fill={barColor(entry.label)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (tipo === "rating") {
    const data = [1, 2, 3, 4, 5].map((s) => ({
      label: "★".repeat(s),
      count: distribuicao.find((d) => d.valor === String(s))?.count ?? 0,
    }));
    return (
      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={data} barSize={36}>
          <XAxis dataKey="label" tick={{ fontSize: 13 }} />
          <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
          <Tooltip formatter={(v) => [v, "Respostas"]} />
          <Bar dataKey="count" fill="#facc15" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (tipo === "simnao") {
    const sim = distribuicao.find((d) => d.valor === "sim")?.count ?? 0;
    const nao = distribuicao.find((d) => d.valor === "nao")?.count ?? 0;
    const data = [
      { label: "Sim", count: sim, fill: "#22c55e" },
      { label: "Não", count: nao, fill: "#ef4444" },
    ];
    return (
      <div className="flex items-center gap-8">
        <ResponsiveContainer width={160} height={160}>
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="label" cx="50%" cy="50%" innerRadius={40} outerRadius={70}>
              {data.map((d) => <Cell key={d.label} fill={d.fill} />)}
            </Pie>
            <Tooltip formatter={(v, name) => [v, name]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="space-y-3">
          {data.map((d) => (
            <div key={d.label} className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full shrink-0" style={{ background: d.fill }} />
              <span className="text-sm font-medium">{d.label}</span>
              <span className="text-sm text-muted-foreground">{d.count} ({total > 0 ? Math.round(d.count / total * 100) : 0}%)</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tipo === "select") {
    const data = distribuicao.slice(0, 10).map((d) => ({
      label: d.valor.length > 24 ? d.valor.slice(0, 22) + "…" : d.valor,
      fullLabel: d.valor,
      count: d.count,
      pct: total > 0 ? Math.round(d.count / total * 100) : 0,
    }));
    return (
      <div className="space-y-2">
        {data.map((d) => (
          <div key={d.fullLabel}>
            <div className="flex justify-between text-sm mb-1">
              <span title={d.fullLabel}>{d.label}</span>
              <span className="text-muted-foreground">{d.count} · {d.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${d.pct}%` }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // texto / input — lista das últimas respostas
  return (
    <div className="space-y-2 max-h-64 overflow-y-auto">
      {distribuicao.length === 0
        ? <p className="text-sm text-muted-foreground italic">Sem respostas.</p>
        : distribuicao.slice(0, 20).map((d, i) => (
            <div key={i} className="rounded-lg border px-3 py-2 text-sm bg-muted/20">
              {d.valor}
            </div>
          ))}
    </div>
  );
}

// ─── Aba Taxa de Conclusão ─────────────────────────────────────────────────────
function TaxaConclusao({ analytics }: { analytics: Analytics }) {
  const { campos_pulados } = analytics;
  const funil = {
    ...analytics.funil,
    enviados:       Number(analytics.funil.enviados       ?? 0),
    visitas:        Number(analytics.funil.visitas        ?? 0),
    respondidos:    Number(analytics.funil.respondidos    ?? 0),
    taxa_conclusao: Number(analytics.funil.taxa_conclusao ?? 0),
    avg_tempo:      analytics.funil.avg_tempo != null ? Number(analytics.funil.avg_tempo) : null,
  };
  const pct = funil.taxa_conclusao;

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold">Insights</h2>

      {/* 3 KPI cards grandes */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card className="p-6 bg-green-500 text-white shadow-md">
          <p className="text-sm font-medium opacity-80">Respostas Efetivas</p>
          <p className="text-5xl font-bold mt-3">{funil.respondidos}</p>
        </Card>
        <Card className="p-6 bg-blue-500 text-white shadow-md">
          <p className="text-sm font-medium opacity-80">Visitas Totais</p>
          <p className="text-5xl font-bold mt-3">{funil.visitas}</p>
        </Card>
        <Card className="p-6 bg-violet-600 text-white shadow-md relative overflow-hidden">
          <p className="text-sm font-medium opacity-80">Taxa de Conclusão</p>
          <p className="text-4xl font-bold mt-3">{pct.toFixed(2)}%</p>
          <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-80">
            <Donut pct={pct} color="rgba(255,255,255,0.85)" />
          </div>
        </Card>
      </div>

      {/* Duração média */}
      <Card className="p-6 bg-teal-50 border-teal-200">
        <div className="grid md:grid-cols-2 gap-6">
          <div className="flex flex-col items-center justify-center gap-2 text-teal-700">
            <Clock className="h-8 w-8 opacity-60" />
            <p className="text-sm font-medium">Duração Média da Página</p>
            <p className="text-4xl font-bold">{fmtTempo(funil.avg_tempo)}</p>
          </div>
          <div className="space-y-4 border-l border-teal-200 pl-6">
            <div>
              <p className="text-xs text-teal-600 font-medium">Total enviados</p>
              <p className="text-2xl font-bold text-teal-800">{funil.enviados}</p>
            </div>
            <div>
              <p className="text-xs text-teal-600 font-medium">Visualizados sem resposta</p>
              <p className="text-2xl font-bold text-teal-800">{funil.visitas - funil.respondidos}</p>
            </div>
          </div>
        </div>
        <p className="mt-4 text-xs text-teal-600/70">
          O tempo de duração é coletado apenas de formulários submetidos, desde a abertura até o envio.
        </p>
      </Card>

      {/* Campos mais pulados */}
      {campos_pulados.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-3">Pontos de Resposta Abandonada</h2>
          <Card className="p-5 shadow-sm">
            <ResponsiveContainer width="100%" height={Math.max(180, campos_pulados.length * 52)}>
              <BarChart
                data={campos_pulados.map((c) => ({
                  label: c.label.length > 28 ? c.label.slice(0, 26) + "…" : c.label,
                  pulados: c.pulados,
                }))}
                layout="vertical"
                barSize={28}
                margin={{ left: 8, right: 24 }}
              >
                <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                <YAxis type="category" dataKey="label" tick={{ fontSize: 11 }} width={180} />
                <Tooltip formatter={(v) => [v, "Respostas puladas"]} />
                <Bar dataKey="pulados" fill="#22c55e" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>
      )}

      {campos_pulados.length === 0 && (
        <div className="flex h-32 items-center justify-center rounded-xl border border-dashed">
          <p className="text-sm text-muted-foreground">Nenhum campo ignorado nas respostas.</p>
        </div>
      )}
    </div>
  );
}

// ─── Render de resposta individual (dialog) ───────────────────────────────────
function RenderResposta({ tipo, valor }: { tipo: string; valor: string | null }) {
  if (!valor && valor !== "0") return <p className="text-sm text-muted-foreground italic">Sem resposta</p>;
  if (tipo === "nps") {
    const n = Number(valor);
    const cor = n >= 9 ? "bg-green-500" : n >= 7 ? "bg-yellow-400" : "bg-red-500";
    const cat = n >= 9 ? "Promotor" : n >= 7 ? "Neutro" : "Detrator";
    return (
      <div className="flex items-center gap-3">
        <span className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-white font-bold text-lg ${cor}`}>{valor}</span>
        <span className="text-sm font-medium">{cat}</span>
      </div>
    );
  }
  if (tipo === "rating") {
    return (
      <div className="flex gap-1">
        {[1,2,3,4,5].map((s) => (
          <span key={s} className={`text-xl ${s <= Number(valor) ? "text-yellow-400" : "text-muted-foreground/30"}`}>★</span>
        ))}
        <span className="ml-2 text-sm text-muted-foreground">{valor}/5</span>
      </div>
    );
  }
  if (tipo === "simnao") {
    return <Badge variant={valor === "sim" ? "default" : "secondary"} className="text-sm px-3 py-1">{valor === "sim" ? "Sim" : "Não"}</Badge>;
  }
  return <p className="text-sm whitespace-pre-wrap">{valor}</p>;
}
