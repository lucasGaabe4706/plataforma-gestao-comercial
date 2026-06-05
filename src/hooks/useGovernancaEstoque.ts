import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";

export type PoolEstoque = {
  part_number: string;
  nome: string;
  fisico: number;
  eadi: number;
  transito: number;
  eta_transito: string | null;
  total: number;
  alocado: number;
  saldo_livre: number;
};

export type ProdutoNecessario = {
  line_num?: number;
  part_number: string;
  nome: string;
  quantidade_necessaria: number;
  quantidade_alocada: number;
  pendente: number;
};

export type PVEmAberto = {
  doc_num: number;
  doc_entry: number;
  card_code: string;
  card_name: string;
  doc_date: string;
  doc_due_date: string;
  num_at_card: string | null;
  doc_total: number;
  produtos_necessarios: ProdutoNecessario[];
  totalmente_alocada: boolean;
};

export type AlocacaoExistente = {
  id: number;
  source_id: number;
  source_type: string;
  status_fisico: string;
  source_label: string | null;
  part_number: string;
  nome_produto: string | null;
  quantidade_alocada: number;
  prioridade: number;
  status: string;
};

export type SourceDisponivel = {
  id: number;
  part_number: string;
  source_type: string;
  status_fisico: string;
  source_reference_label: string | null;
  quantidade_total: number;
  quantidade_disponivel: number;
  data_prevista_disponibilidade: string | null;
  observacao: string | null;
};

export type NovaAlocacao = {
  source_id: number;
  part_number: string;
  quantidade_alocada: number;
};

export function useGovernancaEstoque() {
  const [estoque, setEstoque] = useState<PoolEstoque[]>([]);
  const [pvs, setPvs] = useState<PVEmAberto[]>([]);
  const [loadingEstoque, setLoadingEstoque] = useState(false);
  const [loadingPVs, setLoadingPVs] = useState(false);

  const carregarEstoque = useCallback(async () => {
    setLoadingEstoque(true);
    try {
      const data = await apiFetch("/api/governanca-estoque/visao-geral");
      setEstoque(Array.isArray(data) ? data : []);
    } catch (e: any) {
      toast.error(e?.error || "Erro ao carregar estoque.");
    } finally {
      setLoadingEstoque(false);
    }
  }, []);

  const carregarPVs = useCallback(async () => {
    setLoadingPVs(true);
    try {
      const data = await apiFetch("/api/governanca-estoque/pvs-em-aberto");
      setPvs(Array.isArray(data) ? data : []);
    } catch (e: any) {
      toast.error(e?.error || "Erro ao carregar PVs em aberto.");
    } finally {
      setLoadingPVs(false);
    }
  }, []);

  const carregarAlocacoes = useCallback(async (docNum: number): Promise<AlocacaoExistente[]> => {
    try {
      const data = await apiFetch(`/api/governanca-estoque/alocacoes/pv/${docNum}`);
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }, []);

  const carregarSources = useCallback(async (partNumber: string): Promise<SourceDisponivel[]> => {
    try {
      const data = await apiFetch(`/api/governanca-estoque/sources/${encodeURIComponent(partNumber)}`);
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }, []);

  const alocar = useCallback(async (docNum: number, alocacoes: NovaAlocacao[], cardName: string) => {
    const payload = { doc_num: docNum, card_name: cardName, alocacoes };
    const data = await apiFetch("/api/governanca-estoque/alocar", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!data?.ok) throw new Error(data?.error || "Erro ao alocar.");
    toast.success("Estoque alocado com sucesso.");
    await Promise.all([carregarEstoque(), carregarPVs()]);
    return data;
  }, [carregarEstoque, carregarPVs]);

  const cancelarAlocacao = useCallback(async (idAlocacao: number) => {
    await apiFetch(`/api/governanca-estoque/alocacoes/${idAlocacao}`, { method: "DELETE" });
    toast.success("Alocação cancelada.");
    await Promise.all([carregarEstoque(), carregarPVs()]);
  }, [carregarEstoque, carregarPVs]);

  useEffect(() => {
    carregarEstoque();
    carregarPVs();
  }, [carregarEstoque, carregarPVs]);

  return {
    estoque,
    pvs,
    loadingEstoque,
    loadingPVs,
    carregarEstoque,
    carregarPVs,
    carregarAlocacoes,
    carregarSources,
    alocar,
    cancelarAlocacao,
  };
}
