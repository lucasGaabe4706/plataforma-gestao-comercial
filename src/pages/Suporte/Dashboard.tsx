import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "@/lib/apiFetch";
import { Card } from "@/components/ui/card";
import { TicketIcon, AlertCircle, CheckCircle2, Smile, ChevronDown, Check } from "lucide-react";
import { STAGE_LABEL, STAGES, type Stage } from "./suporte-constants";

type KPIs = { total_abertos: number; sem_responsavel: number; total_fechados: number; nps_medio: number | null };
type PorEtapa = { stage: Stage; total: number }[];
type Survey = { id: number; titulo: string };

export default function Dashboard() {
  const [kpis, setKpis] = useState<KPIs | null>(null);
  const [porEtapa, setPorEtapa] = useState<PorEtapa>([]);

  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [surveyAvg, setSurveyAvg] = useState<number | null>(null);
  const [surveyNome, setSurveyNome] = useState<string | null>(null);
  const [selectOpen, setSelectOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Carrega KPIs gerais, lista de pesquisas e config salva no servidor
  useEffect(() => {
    apiFetch("/api/suporte/reports").then((data) => {
      if (data?.ok) { setKpis(data.kpis); setPorEtapa(data.por_etapa ?? []); }
    });
    apiFetch("/api/sucesso/nps").then((data) => {
      if (data?.ok) setSurveys(data.nps ?? []);
    });
    apiFetch("/api/suporte/config/suporte_nps_survey_id").then((data) => {
      if (data?.ok && data.valor) setSelectedId(Number(data.valor));
    });
  }, []);

  // Busca média da pesquisa selecionada
  useEffect(() => {
    if (!selectedId) { setSurveyAvg(null); setSurveyNome(null); return; }
    apiFetch(`/api/sucesso/dados/${selectedId}`).then((data) => {
      if (!data?.ok) return;
      setSurveyNome(data.template?.nome ?? null);
      const avg = data.kpis?.media_avaliacao ?? data.kpis?.media_nps ?? null;
      setSurveyAvg(avg != null ? Number(avg) : null);
    });
  }, [selectedId]);

  // Fecha dropdown ao clicar fora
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

  const byStage: Record<string, number> = {};
  porEtapa.forEach(({ stage, total }) => { byStage[stage] = total; });

  const npsLabel = surveyNome ?? "NPS médio";
  const npsValue = selectedId
    ? (surveyAvg != null ? surveyAvg : "—")
    : (kpis?.nps_medio != null ? kpis.nps_medio : "—");

  const staticCards = [
    { label: "Tickets abertos", value: kpis?.total_abertos ?? 0,   Icon: TicketIcon,   color: "bg-primary text-primary-foreground" },
    { label: "Sem responsável", value: kpis?.sem_responsavel ?? 0, Icon: AlertCircle,  color: "bg-destructive text-destructive-foreground" },
    { label: "Fechados",        value: kpis?.total_fechados ?? 0,  Icon: CheckCircle2, color: "bg-green-600 text-white" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Visão geral da operação de pós-venda.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Cards estáticos */}
        {staticCards.map(({ label, value, Icon, color }) => (
          <Card key={label} className="p-5 shadow-sm">
            <div className="flex items-center gap-4">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${color}`}>
                <Icon className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="text-3xl font-bold">{value}</p>
              </div>
            </div>
          </Card>
        ))}

        {/* Card NPS — clicável para escolher pesquisa */}
        <div ref={dropdownRef} className="relative">
          <Card
            className="p-5 shadow-sm cursor-pointer hover:shadow-md transition-shadow select-none"
            onClick={() => setSelectOpen((v) => !v)}
          >
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Smile className="h-6 w-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-sm text-muted-foreground truncate">{npsLabel}</p>
                  <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform ${selectOpen ? "rotate-180" : ""}`} />
                </div>
                <p className="text-3xl font-bold">{npsValue}</p>
              </div>
            </div>
          </Card>

          {/* Dropdown de seleção */}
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

      <Card className="p-6 shadow-sm">
        <h2 className="text-lg font-semibold mb-4">Tickets por etapa</h2>
        <div className="grid gap-3 md:grid-cols-4">
          {STAGES.map((s) => (
            <Link
              key={s}
              to="/suporte/kanban"
              className="rounded-lg border p-4 hover:bg-muted/50 transition-colors"
            >
              <p className="text-xs text-muted-foreground uppercase tracking-wider">{STAGE_LABEL[s]}</p>
              <p className="text-2xl font-bold mt-1">{byStage[s] ?? 0}</p>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
