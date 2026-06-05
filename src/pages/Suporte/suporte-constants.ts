export const STAGES = [
  "novo", "triagem", "diagnostico", "analise_china",
  "orcamento", "visita", "pesquisa_satisfacao", "fechado",
] as const;

export type Stage = typeof STAGES[number];

export const STAGE_LABEL: Record<Stage, string> = {
  novo:                 "Novo",
  triagem:              "Triagem",
  diagnostico:          "Diagnóstico",
  analise_china:        "Análise China",
  orcamento:            "Orçamento",
  visita:               "Visita",
  pesquisa_satisfacao:  "Pesq. Satisfação",
  fechado:              "Fechado",
};

export const STAGE_COLOR: Record<Stage, string> = {
  novo:                "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  triagem:             "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  diagnostico:         "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
  analise_china:       "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
  orcamento:           "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
  visita:              "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300",
  pesquisa_satisfacao: "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300",
  fechado:             "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
};

export const PRIORITY_LABEL: Record<string, string> = {
  baixa:   "Baixa",
  media:   "Média",
  alta:    "Alta",
  critica: "Crítica",
};

export const PRIORITY_COLOR: Record<string, string> = {
  baixa:   "bg-slate-100 text-slate-600",
  media:   "bg-blue-100 text-blue-700",
  alta:    "bg-orange-100 text-orange-700",
  critica: "bg-red-100 text-red-700",
};

export const PROBLEM_LABELS: Record<string, string> = {
  tela_publicidade:  "Tela de publicidade",
  tela_operacao:     "Tela de operação",
  inicio_recarga:    "Início de recarga",
  entrega_potencia:  "Entrega de potência",
  recarga_simultanea:"Recarga simultânea",
  outros:            "Outros",
};

export const EXPENSE_CATEGORIES: Record<string, string> = {
  frete_peca:      "Frete de peça",
  passagem_aerea:  "Passagem aérea",
  combustivel:     "Combustível",
  pedagio:         "Pedágio",
  hospedagem:      "Hospedagem",
  alimentacao:     "Alimentação",
  locacao_veiculo: "Locação de veículo",
  outros:          "Outros",
};

export function formatBRL(v: number | null | undefined) {
  if (v == null) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
}

export function daysSince(date: string) {
  return Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);
}

export function formatDateTime(date: string) {
  return new Date(date).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export function formatDate(date: string | null | undefined) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("pt-BR", { timeZone: "UTC" });
}
