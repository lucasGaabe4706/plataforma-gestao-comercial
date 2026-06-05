import { apiFetch } from "@/lib/apiFetch";

export type StatusEntrega = "pendente" | "em_transito" | "entregue";

export type Entrega = {
  docEntry: number;
  docNum: number;
  docDate: string;
  docDueDate: string | null;
  cardCode: string;
  cardName: string;
  numAtCard: string | null;
  transportadora: string;
  trnspCode: number | null;
  uf: string;
  status: StatusEntrega;
};

export type PorUF = { uf: string; qtd: number };
export type PorTransportadora = { nome: string; qtd: number };
export type PorStatus = { status: string; valor: number; key: StatusEntrega };

export type PainelLogisticoData = {
  kpis: {
    totalPedidos: number;
    totalTransportadoras: number;
    pendentes: number;
    emTransito: number;
    entregues: number;
  };
  porStatus: PorStatus[];
  porUF: PorUF[];
  porTransportadora: PorTransportadora[];
  entregas: Entrega[];
};

export async function getPainelLogistico(params?: {
  dataInicio?: string;
  dataFim?: string;
  ambiente?: string;
  empresaId?: string;
}): Promise<PainelLogisticoData> {
  const q = new URLSearchParams();
  if (params?.dataInicio) q.append("dataInicio", params.dataInicio);
  if (params?.dataFim) q.append("dataFim", params.dataFim);
  if (params?.ambiente) q.append("ambiente", params.ambiente);
  if (params?.empresaId) q.append("empresaId", params.empresaId);
  const json = await apiFetch(`/api/logistica/painel${q.toString() ? `?${q}` : ""}`);
  if (!json.success) throw new Error(json.message || "Erro ao carregar painel logístico.");
  return json.data as PainelLogisticoData;
}
