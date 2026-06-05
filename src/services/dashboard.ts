// src/services/dashboard.ts
import type { DashboardSummary, DashboardPeriod } from "@/types/dashboard";

/* ============================================================
 * TYPES
 * ========================================================== */

type DashboardOperacaoApiResponse = {
  ok: boolean;
  resumo: {
    estoqueFisicoTotal: number;
    reservadoTotal: number;
    emTransitoTotal: number;
    saldoProjetadoTotal: number;
    itensCriticos: number;
    totalProdutosAtivos: number;
  };
  topCriticos: Array<{
    id_produto: number;
    nome: string;
    partNumber: string;
    disponivel: number;
    reservado: number;
    emTransito: number;
    estoqueFisico: number;
    saldoProjetado: number;
    criticidade: "alta" | "media" | "baixa";
  }>;
  itens: Array<any>;
  atualizadoEm: string;
};

type DashboardWalletApiResponse = {
  ok: boolean;
  resumo: {
    walletAberto: number;
    quantidadePedidos: number;
    ticketMedio: number;
  };
  topClientes: any[];
  topVendedores: any[];
  pedidos: any[];
  atualizadoEm: string;
};

type DashboardFaturamentoApiResponse = {
  ok: boolean;
  resumo: {
    faturado: number;
    quantidadeDocumentos: number;
    invoices: number;
    creditNotes: number;
    totalInvoices?: number;
    totalCreditNotes?: number;
  };
  atualizadoEm: string;
};

type DashboardFaturamentoInvoicesApiResponse = {
  ok: boolean;
  period: string;
  range: {
    start: string;
    end: string;
  };
  total: number;
  invoices: Array<{
    sapDocEntry: number;
    sapDocNum: number;
    docDate: string;
    taxDate: string | null;
    cardCode: string;
    cardName: string;
    currency: string;
    total: number;
    mainUsage: number | null;
    updatedAt: string | null;
  }>;
};

export type DashboardFaturamentoInvoiceItem = {
  sapDocEntry: number;
  sapDocNum: number;
  docDate: string;
  taxDate: string | null;
  cardCode: string;
  cardName: string;
  currency: string;
  total: number;
  mainUsage: number | null;
  updatedAt: string | null;
};

/* ============================================================
 * MOCK BASE (fallback)
 * ========================================================== */

const mockDashboard: DashboardSummary = {
  period: "mes_atual",
  atualizacaoEm: new Date().toISOString(),

  headline: {
    receitaMes: 0,
    walletAberto: 0,
    receitaMaisWallet: 0,
    metaMensal: 2500000,
  },

  kpis: {
    faturado: {
      label: "Receita do mês",
      value: 0,
      previousValue: 0,
      unit: "currency",
      helperText: "Faturamento vindo do SAP",
    },
    wallet: {
      label: "Wallet em aberto",
      value: 0,
      previousValue: 0,
      unit: "currency",
      helperText: "Pedidos ainda não faturados",
    },
    margem: {
      label: "Margem bruta média",
      value: 27.4,
      previousValue: 24.8,
      unit: "percent",
      helperText: "Média consolidada do período",
    },
    pedidosAbertos: {
      label: "Pedidos em aberto",
      value: 0,
      previousValue: 0,
      unit: "number",
      helperText: "Volume operacional pendente",
    },
  },

  operacao: {
    estoqueFisicoTotal: 0,
    itensEmTransito: 0,
    saldoProjetado: 0,
    itensCriticos: 0,
  },

  rankingVendedores: [],
  topProdutos: [],
  compras: [],
};

/* ============================================================
 * HELPERS
 * ========================================================== */

function buildPeriodQuery(period: DashboardPeriod = "mes_atual") {
  const params = new URLSearchParams();
  params.set("period", period);
  return params.toString();
}

/* ============================================================
 * FETCHERS
 * ========================================================== */

async function getDashboardOperacao(): Promise<DashboardOperacaoApiResponse | null> {
  try {
    const response = await fetch("/api/dashboard/operacao");
    if (!response.ok) throw new Error();

    const data = await response.json();
    if (!data?.ok) throw new Error();

    return data;
  } catch (error) {
    console.error("Erro operacao:", error);
    return null;
  }
}

async function getDashboardWallet(): Promise<DashboardWalletApiResponse | null> {
  try {
    const response = await fetch("/api/dashboard/wallet");
    if (!response.ok) throw new Error();

    const data = await response.json();
    if (!data?.ok) throw new Error();

    return data;
  } catch (error) {
    console.error("Erro wallet:", error);
    return null;
  }
}

async function getDashboardFaturamento(
  period: DashboardPeriod = "mes_atual",
): Promise<DashboardFaturamentoApiResponse | null> {
  try {
    const query = buildPeriodQuery(period);
    const response = await fetch(`/api/dashboard/faturamento?${query}`);
    if (!response.ok) throw new Error();

    const data = await response.json();
    if (!data?.ok) throw new Error();

    return data;
  } catch (error) {
    console.error("Erro faturamento:", error);
    return null;
  }
}

export async function getDashboardFaturamentoInvoices(
  period: DashboardPeriod = "mes_atual",
): Promise<DashboardFaturamentoInvoiceItem[]> {
  try {
    const query = buildPeriodQuery(period);
    const response = await fetch(`/api/dashboard/faturamento/invoices?${query}`);
    if (!response.ok) throw new Error();

    const data: DashboardFaturamentoInvoicesApiResponse = await response.json();
    if (!data?.ok) throw new Error();

    return Array.isArray(data.invoices) ? data.invoices : [];
  } catch (error) {
    console.error("Erro faturamento invoices:", error);
    return [];
  }
}

/* ============================================================
 * MAIN
 * ========================================================== */

export async function getDashboardSummary(
  period: DashboardPeriod = "mes_atual",
): Promise<DashboardSummary> {
  const [operacaoApi, walletApi, faturamentoApi] = await Promise.all([
    getDashboardOperacao(),
    getDashboardWallet(),
    getDashboardFaturamento(period),
  ]);

  const base: DashboardSummary = {
    ...mockDashboard,
    period,
  };

  const faturado = faturamentoApi?.resumo.faturado ?? 0;
  const wallet = walletApi?.resumo.walletAberto ?? 0;

  const atualizacaoEm =
    faturamentoApi?.atualizadoEm ||
    walletApi?.atualizadoEm ||
    operacaoApi?.atualizadoEm ||
    base.atualizacaoEm;

  return {
    ...base,
    atualizacaoEm,

    headline: {
      receitaMes: faturado,
      walletAberto: wallet,
      receitaMaisWallet: faturado + wallet,
      metaMensal: base.headline.metaMensal,
    },

    kpis: {
      ...base.kpis,

      faturado: {
        ...base.kpis.faturado,
        value: faturado,
        helperText: "Faturamento real vindo do SAP",
      },

      wallet: {
        ...base.kpis.wallet,
        value: wallet,
        helperText: "Pedidos abertos no SAP",
      },

      pedidosAbertos: {
        ...base.kpis.pedidosAbertos,
        value: walletApi?.resumo.quantidadePedidos ?? 0,
      },
    },

    operacao: operacaoApi
      ? {
          estoqueFisicoTotal: operacaoApi.resumo.estoqueFisicoTotal,
          itensEmTransito: operacaoApi.resumo.emTransitoTotal,
          saldoProjetado: operacaoApi.resumo.saldoProjetadoTotal,
          itensCriticos: operacaoApi.resumo.itensCriticos,
        }
      : base.operacao,

    compras: operacaoApi
      ? operacaoApi.topCriticos.map((item) => ({
          id: item.id_produto,
          partNumber: item.partNumber,
          descricao: item.nome,
          pvAberto: item.reservado,
          estoqueFisico: item.estoqueFisico,
          transito: item.emTransito,
          saldoFinal: item.saldoProjetado,
          comprar: item.saldoProjetado < 0 ? Math.abs(item.saldoProjetado) : 0,
          criticidade: item.criticidade,
        }))
      : base.compras,
  };
}