import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { Card } from "@/components/ui/card";
import { STAGE_LABEL, STAGES, formatBRL, type Stage } from "./suporte-constants";
import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, ChevronDown, Smile } from "lucide-react";

type KPIs = { total_abertos: number; sem_responsavel: number; total_fechados: number; nps_medio: number | null };
type PorEtapa = { stage: Stage; total: number }[];
type CustoTotal = { custo_pecas: number; custo_despesas: number; custo_parceiros: number };
type StockItem = { pn: string; stock_qty: number; unit_price: number };
type Survey = { id: number; titulo: string };

const COLORS = ["#3b6fa0", "#5cbdb9", "#73ffb8", "#f7c948", "#ee5a70", "#a78bfa", "#94a3b8", "#0c2340"];

export default function Relatorios() {
  const [kpis, setKpis] = useState<KPIs | null>(null);
  const [byStage, setByStage] = useState<{ name: string; value: number }[]>([]);
  const [costs, setCosts] = useState({ parts: 0, partners: 0, expenses: 0 });
  const [partsStock, setPartsStock] = useState<{ pn: string; stock: number; value: number }[]>([]);

  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [surveyAvg, setSurveyAvg] = useState<number | null>(null);
  const [surveyNome, setSurveyNome] = useState<string | null>(null);
  const [selectOpen, setSelectOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const [rep, stock] = await Promise.all([
        apiFetch("/api/suporte/reports"),
        apiFetch("/api/suporte/spare-parts"),
      ]);

      if (rep?.ok) {
        setKpis(rep.kpis);
        const por_etapa: PorEtapa = rep.por_etapa ?? [];
        const counts: Record<string, number> = {};
        por_etapa.forEach(({ stage, total }) => { counts[stage] = total; });
        setByStage(STAGES.map((s) => ({ name: STAGE_LABEL[s], value: counts[s] ?? 0 })));

        const ct: CustoTotal = rep.custo_total ?? { custo_pecas: 0, custo_despesas: 0, custo_parceiros: 0 };
        setCosts({
          parts: Number(ct.custo_pecas),
          partners: Number(ct.custo_parceiros),
          expenses: Number(ct.custo_despesas),
        });
      }

      if (stock?.ok) {
        setPartsStock((stock.parts ?? []).map((p: StockItem) => ({
          pn: p.pn,
          stock: p.stock_qty,
          value: p.stock_qty * Number(p.unit_price),
        })));
      }
    })();

    apiFetch("/api/sucesso/nps").then((data) => {
      if (data?.ok) setSurveys(data.nps ?? []);
    });
    apiFetch("/api/suporte/config/suporte_nps_survey_id").then((data) => {
      if (data?.ok && data.valor) setSelectedId(Number(data.valor));
    });
  }, []);

  useEffect(() => {
    if (!selectedId) { setSurveyAvg(null); setSurveyNome(null); return; }
    apiFetch(`/api/sucesso/dados/${selectedId}`).then((data) => {
      if (!data?.ok) return;
      setSurveyNome(data.template?.nome ?? null);
      const avg = data.kpis?.media_avaliacao ?? data.kpis?.media_nps ?? null;
      setSurveyAvg(avg != null ? Number(avg) : null);
    });
  }, [selectedId]);

  useEffect(() => {
    if (!selectOpen) return;
    function onClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSelectOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [selectOpen]);

  function selectSurvey(id: number) {
    setSelectedId(id);
    setSelectOpen(false);
    apiFetch("/api/suporte/config/suporte_nps_survey_id", {
      method: "PUT",
      body: JSON.stringify({ valor: id }),
    });
  }

  const totalCost = costs.parts + costs.partners + costs.expenses;
  const stockValue = partsStock.reduce((s, r) => s + r.value, 0);

  const npsLabel = surveyNome ?? "NPS médio";
  const npsValue = selectedId
    ? (surveyAvg != null ? surveyAvg.toFixed(1) : "—")
    : (kpis?.nps_medio != null ? kpis.nps_medio.toFixed(1) : "—");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Relatórios</h1>
        <p className="text-muted-foreground">Indicadores de pós-venda, custos, estoque e NPS.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {[
          { label: "Custo total pós-venda", value: formatBRL(totalCost) },
          { label: "Valor em estoque",       value: formatBRL(stockValue) },
          { label: "Tickets totais",         value: byStage.reduce((s, x) => s + x.value, 0) },
        ].map((c) => (
          <Card key={c.label} className="p-5 shadow-sm">
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="text-2xl font-bold mt-1">{c.value}</p>
          </Card>
        ))}

        {/* Card NPS interativo */}
        <div ref={dropdownRef} className="relative">
          <Card
            className="p-5 shadow-sm cursor-pointer hover:shadow-md transition-shadow select-none"
            onClick={() => setSelectOpen((v) => !v)}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Smile className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-sm text-muted-foreground truncate">{npsLabel}</p>
                  <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform ${selectOpen ? "rotate-180" : ""}`} />
                </div>
                <p className="text-2xl font-bold mt-1">{npsValue}</p>
              </div>
            </div>
          </Card>

          {selectOpen && (
            <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-lg border bg-background shadow-xl overflow-hidden">
              <p className="px-3 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Selecionar pesquisa
              </p>
              {surveys.length === 0 ? (
                <p className="px-3 py-2 text-sm text-muted-foreground">Nenhuma pesquisa disponível.</p>
              ) : (
                surveys.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={(e) => { e.stopPropagation(); selectSurvey(s.id); }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
                  >
                    <span className="truncate">{s.titulo}</span>
                    {selectedId === s.id && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 shadow-sm">
          <h3 className="font-semibold mb-4">Tickets por etapa</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={byStage}>
              <XAxis dataKey="name" angle={-25} textAnchor="end" height={80} fontSize={11} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" fill="hsl(217 60% 45%)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card className="p-6 shadow-sm">
          <h3 className="font-semibold mb-4">Composição de custos</h3>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={[
                  { name: "Spare parts",       value: costs.parts },
                  { name: "Parceiros",          value: costs.partners },
                  { name: "Logística / viagem", value: costs.expenses },
                ]}
                dataKey="value"
                nameKey="name"
                outerRadius={100}
                label
              >
                {[0, 1, 2].map((i) => <Cell key={i} fill={COLORS[i]} />)}
              </Pie>
              <Tooltip formatter={(v: number) => formatBRL(v)} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <Card className="p-6 shadow-sm">
        <h3 className="font-semibold mb-4">Spare parts — estoque</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40">
              <tr>
                <th className="text-left p-2">PN</th>
                <th className="text-right p-2">Estoque</th>
                <th className="text-right p-2">Valor em estoque</th>
              </tr>
            </thead>
            <tbody>
              {partsStock.map((p) => (
                <tr key={p.pn} className="border-t">
                  <td className="p-2 font-mono">{p.pn}</td>
                  <td className="p-2 text-right">{p.stock}</td>
                  <td className="p-2 text-right">{formatBRL(p.value)}</td>
                </tr>
              ))}
              {partsStock.length === 0 && (
                <tr><td colSpan={3} className="p-4 text-center text-muted-foreground">Nenhuma peça cadastrada.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
