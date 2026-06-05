import { http, HttpResponse } from "msw";

// ── Dados base ────────────────────────────────────────────────────────────────

const ANO = 2026;

const productConfigs = [
  { id: 1, part_number: "HOS-FE-001",  descricao_latam: "FlowEdge Mini",  descricao_apac: "FlowEdge Mini",  custo_fob_usd: 150, preco_venda_base: 1490, estoque_seguranca: 20, ativo: 1, id_produto: 1 },
  { id: 2, part_number: "HOS-FEP-002", descricao_latam: "FlowEdge Pro",   descricao_apac: "FlowEdge Pro",   custo_fob_usd: 380, preco_venda_base: 3690, estoque_seguranca: 10, ativo: 1, id_produto: 2 },
  { id: 3, part_number: "HOS-NST-003", descricao_latam: "NexSense T1",    descricao_apac: "NexSense T1",    custo_fob_usd: 95,  preco_venda_base: 890,  estoque_seguranca: 30, ativo: 1, id_produto: 3 },
  { id: 4, part_number: "HOS-NSE-004", descricao_latam: "NexSense Env",   descricao_apac: "NexSense Env",   custo_fob_usd: 120, preco_venda_base: 1190, estoque_seguranca: 25, ativo: 1, id_produto: 4 },
  { id: 5, part_number: "HOS-GS8-005", descricao_latam: "GridSwitch 8P",  descricao_apac: "GridSwitch 8P",  custo_fob_usd: 210, preco_venda_base: 2090, estoque_seguranca: 15, ativo: 1, id_produto: 5 },
  { id: 6, part_number: "HOS-AP6-006", descricao_latam: "GridAP X6",      descricao_apac: "GridAP X6",      custo_fob_usd: 280, preco_venda_base: 2690, estoque_seguranca: 12, ativo: 1, id_produto: 6 },
  { id: 7, part_number: "HOS-HP24-007",descricao_latam: "HubPanel 24",    descricao_apac: "HubPanel 24",    custo_fob_usd: 450, preco_venda_base: 4490, estoque_seguranca: 8,  ativo: 1, id_produto: 7 },
  { id: 8, part_number: "HOS-NCE-008", descricao_latam: "NexCore Edge",   descricao_apac: "NexCore Edge",   custo_fob_usd: 820, preco_venda_base: 7990, estoque_seguranca: 5,  ativo: 1, id_produto: 8 },
];

const mockEstoque = [
  { part_number: "HOS-FE-001",  descricao_latam: "FlowEdge Mini",  descricao_apac: "FlowEdge Mini",  qtd_armazem_sap: 45, qtd_porto_seco_sap: 0,  qtd_porto_pendente_sap: 0,  qtd_armazem_manual: null, qtd_armazem: 45, tem_override_armazem: false, alterado_por: null, alterado_em: null, ultimo_sync_sap: "2026-06-04T08:00:00Z" },
  { part_number: "HOS-FEP-002", descricao_latam: "FlowEdge Pro",   descricao_apac: "FlowEdge Pro",   qtd_armazem_sap: 18, qtd_porto_seco_sap: 20, qtd_porto_pendente_sap: 0,  qtd_armazem_manual: null, qtd_armazem: 18, tem_override_armazem: false, alterado_por: null, alterado_em: null, ultimo_sync_sap: "2026-06-04T08:00:00Z" },
  { part_number: "HOS-NST-003", descricao_latam: "NexSense T1",    descricao_apac: "NexSense T1",    qtd_armazem_sap: 60, qtd_porto_seco_sap: 0,  qtd_porto_pendente_sap: 0,  qtd_armazem_manual: null, qtd_armazem: 60, tem_override_armazem: false, alterado_por: null, alterado_em: null, ultimo_sync_sap: "2026-06-04T08:00:00Z" },
  { part_number: "HOS-NSE-004", descricao_latam: "NexSense Env",   descricao_apac: "NexSense Env",   qtd_armazem_sap: 32, qtd_porto_seco_sap: 15, qtd_porto_pendente_sap: 0,  qtd_armazem_manual: null, qtd_armazem: 32, tem_override_armazem: false, alterado_por: null, alterado_em: null, ultimo_sync_sap: "2026-06-04T08:00:00Z" },
  { part_number: "HOS-GS8-005", descricao_latam: "GridSwitch 8P",  descricao_apac: "GridSwitch 8P",  qtd_armazem_sap: 22, qtd_porto_seco_sap: 0,  qtd_porto_pendente_sap: 0,  qtd_armazem_manual: null, qtd_armazem: 22, tem_override_armazem: false, alterado_por: null, alterado_em: null, ultimo_sync_sap: "2026-06-04T08:00:00Z" },
  { part_number: "HOS-AP6-006", descricao_latam: "GridAP X6",      descricao_apac: "GridAP X6",      qtd_armazem_sap: 14, qtd_porto_seco_sap: 0,  qtd_porto_pendente_sap: 0,  qtd_armazem_manual: null, qtd_armazem: 14, tem_override_armazem: false, alterado_por: null, alterado_em: null, ultimo_sync_sap: "2026-06-04T08:00:00Z" },
  { part_number: "HOS-HP24-007",descricao_latam: "HubPanel 24",    descricao_apac: "HubPanel 24",    qtd_armazem_sap: 8,  qtd_porto_seco_sap: 10, qtd_porto_pendente_sap: 5,  qtd_armazem_manual: null, qtd_armazem: 8,  tem_override_armazem: false, alterado_por: null, alterado_em: null, ultimo_sync_sap: "2026-06-04T08:00:00Z" },
  { part_number: "HOS-NCE-008", descricao_latam: "NexCore Edge",   descricao_apac: "NexCore Edge",   qtd_armazem_sap: 5,  qtd_porto_seco_sap: 0,  qtd_porto_pendente_sap: 0,  qtd_armazem_manual: null, qtd_armazem: 5,  tem_override_armazem: false, alterado_por: null, alterado_em: null, ultimo_sync_sap: "2026-06-04T08:00:00Z" },
];

const purchasePlans = [
  {
    id: 1, referencia: "PP-2026-001", status: "recebido",    descricao: "Importação Q1 2026",
    data_pedido: "2025-12-10",  data_prontidao_prevista: "2026-01-20", data_etd_prevista: "2026-01-28",
    data_eta_prevista: "2026-02-10", data_armazem_prevista: "2026-02-15",
    valor_fob_usd: 16200, valor_invoice_brl: 84240, total_itens: 3, total_unidades: 35,
    observacao: "Recebido no armazém SP.",
    items: [
      { part_number: "HOS-FEP-002", quantidade: 20, custo_unitario_usd: 380, descricao_produto: "FlowEdge Pro" },
      { part_number: "HOS-HP24-007",quantidade: 10, custo_unitario_usd: 450, descricao_produto: "HubPanel 24" },
      { part_number: "HOS-NCE-008", quantidade: 5,  custo_unitario_usd: 820, descricao_produto: "NexCore Edge" },
    ],
    cashflow: [
      { id: 11, descricao: "Parcela 1 — 30% adiantamento", data_prevista: "2025-12-15", valor_brl: 25272 },
      { id: 12, descricao: "Parcela 2 — saldo",             data_prevista: "2026-02-10", valor_brl: 58968 },
    ],
  },
  {
    id: 2, referencia: "PP-2026-002", status: "em_transito", descricao: "Importação Q2 2026",
    data_pedido: "2026-04-05", data_prontidao_prevista: "2026-05-20", data_etd_prevista: "2026-05-28",
    data_eta_prevista: "2026-06-20", data_armazem_prevista: "2026-06-25",
    valor_fob_usd: 23300, valor_invoice_brl: 121160, total_itens: 5, total_unidades: 155,
    observacao: "Saiu do porto de Shenzhen em 28/05.",
    items: [
      { part_number: "HOS-FE-001",  quantidade: 50, custo_unitario_usd: 150, descricao_produto: "FlowEdge Mini" },
      { part_number: "HOS-NST-003", quantidade: 40, custo_unitario_usd: 95,  descricao_produto: "NexSense T1" },
      { part_number: "HOS-NSE-004", quantidade: 30, custo_unitario_usd: 120, descricao_produto: "NexSense Env" },
      { part_number: "HOS-GS8-005", quantidade: 20, custo_unitario_usd: 210, descricao_produto: "GridSwitch 8P" },
      { part_number: "HOS-AP6-006", quantidade: 15, custo_unitario_usd: 280, descricao_produto: "GridAP X6" },
    ],
    cashflow: [
      { id: 21, descricao: "Parcela 1 — 30% adiantamento", data_prevista: "2026-04-10", valor_brl: 36348 },
      { id: 22, descricao: "Parcela 2 — saldo",             data_prevista: "2026-06-20", valor_brl: 84812 },
    ],
  },
  {
    id: 3, referencia: "PP-2026-003", status: "planejado",   descricao: "Importação Q3 2026",
    data_pedido: null, data_prontidao_prevista: "2026-08-10", data_etd_prevista: "2026-08-20",
    data_eta_prevista: "2026-09-15", data_armazem_prevista: "2026-09-20",
    valor_fob_usd: 23900, valor_invoice_brl: 124280, total_itens: 3, total_unidades: 97,
    observacao: null,
    items: [
      { part_number: "HOS-FE-001",  quantidade: 60, custo_unitario_usd: 150, descricao_produto: "FlowEdge Mini" },
      { part_number: "HOS-FEP-002", quantidade: 25, custo_unitario_usd: 380, descricao_produto: "FlowEdge Pro" },
      { part_number: "HOS-HP24-007",quantidade: 12, custo_unitario_usd: 450, descricao_produto: "HubPanel 24" },
    ],
    cashflow: [
      { id: 31, descricao: "Parcela 1 — 30% adiantamento", data_prevista: "2026-07-01", valor_brl: 37284 },
      { id: 32, descricao: "Parcela 2 — saldo",             data_prevista: "2026-09-15", valor_brl: 86996 },
    ],
  },
];

// Eventos financeiros (cashflow flat)
const cashflowEvents = [
  { id: 11, status: "pago",     data_prevista: "2025-12-15", valor_brl: 25272,  po_referencia: "PP-2026-001", purchase_plan_id: 1, po_descricao: "Importação Q1 2026", tipo_evento: "pagamento_po" },
  { id: 12, status: "pago",     data_prevista: "2026-02-10", valor_brl: 58968,  po_referencia: "PP-2026-001", purchase_plan_id: 1, po_descricao: "Importação Q1 2026", tipo_evento: "pagamento_po" },
  { id: 21, status: "pago",     data_prevista: "2026-04-10", valor_brl: 36348,  po_referencia: "PP-2026-002", purchase_plan_id: 2, po_descricao: "Importação Q2 2026", tipo_evento: "pagamento_po" },
  { id: 22, status: "pendente", data_prevista: "2026-06-20", valor_brl: 84812,  po_referencia: "PP-2026-002", purchase_plan_id: 2, po_descricao: "Importação Q2 2026", tipo_evento: "pagamento_po" },
  { id: 31, status: "pendente", data_prevista: "2026-07-01", valor_brl: 37284,  po_referencia: "PP-2026-003", purchase_plan_id: 3, po_descricao: "Importação Q3 2026", tipo_evento: "pagamento_po" },
  { id: 32, status: "pendente", data_prevista: "2026-09-15", valor_brl: 86996,  po_referencia: "PP-2026-003", purchase_plan_id: 3, po_descricao: "Importação Q3 2026", tipo_evento: "pagamento_po" },
];

// Comitê mensal
const comiteMeses = [
  { mes: 1,  planejado: 620000,  realizado: 640000  },
  { mes: 2,  planejado: 680000,  realizado: 705000  },
  { mes: 3,  planejado: 750000,  realizado: 730000  },
  { mes: 4,  planejado: 800000,  realizado: 812000  },
  { mes: 5,  planejado: 720000,  realizado: 533000  },
  { mes: 6,  planejado: 780000,  realizado: 0       },
  { mes: 7,  planejado: 850000,  realizado: 0       },
  { mes: 8,  planejado: 900000,  realizado: 0       },
  { mes: 9,  planejado: 920000,  realizado: 0       },
  { mes: 10, planejado: 950000,  realizado: 0       },
  { mes: 11, planejado: 1050000, realizado: 0       },
  { mes: 12, planejado: 1200000, realizado: 0       },
];

const totalPlanejadoComite = comiteMeses.reduce((s, m) => s + m.planejado, 0); // 10_220_000
const totalRealizadoComite = comiteMeses.reduce((s, m) => s + m.realizado, 0); // 3_420_000
const META_ANUAL = 9_500_000;

// Forecasts
const forecasts = [
  { id: 1, nome: "Forecast 2026 — Base",      ano: ANO, status: "ativo",    descricao: "Cenário base com crescimento conservador", total_itens: 96, faturamento_total: 8_920_000 },
  { id: 2, nome: "Forecast 2026 — Otimista",  ano: ANO, status: "rascunho", descricao: "Cenário otimista para projeções de compra",  total_itens: 96, faturamento_total: 11_200_000 },
];

// Itens do forecast 1 (base): 8 produtos × 12 meses
const forecastItems1 = productConfigs.flatMap(pc =>
  Array.from({ length: 12 }, (_, i) => ({
    part_number: pc.part_number,
    mes: i + 1,
    quantidade_prevista: [25, 20, 22, 18, 15, 25, 28, 30, 22, 20, 35, 40][i] ?? 20,
    preco_venda_unitario: pc.preco_venda_base,
  }))
);

// Mix disponível mês atual (para /plano-vendas/:ano/:mes/disponiveis)
const mixDisponivel = productConfigs.map(pc => {
  const est = mockEstoque.find(e => e.part_number === pc.part_number)!;
  const qtd = est.qtd_armazem;
  return {
    part_number:          pc.part_number,
    descricao_latam:      pc.descricao_latam,
    descricao_apac:       pc.descricao_apac,
    quantidade_planejada: Math.floor(qtd * 0.4),
    preco_unitario:       pc.preco_venda_base,
    qtd_armazem:          qtd,
    estoque_seguranca:    pc.estoque_seguranca,
    planejado_outros_meses: 0,
    tem_config:           true,
    motivo_bloqueio:      null,
    sem_estoque:          qtd === 0,
    dias_restantes_mes:   25,
    qtd_porto_nacional:   est.qtd_porto_seco_sap,
    qtd_porto_pendente:   est.qtd_porto_pendente_sap,
    porto_seco_bloqueado: false,
  };
});

// Realizado mês atual
const realizadoMes = [
  { part_number: "HOS-FE-001",  descricao_latam: "FlowEdge Mini",  quantidade_vendida: 12, receita_total: 17880 },
  { part_number: "HOS-FEP-002", descricao_latam: "FlowEdge Pro",   quantidade_vendida: 5,  receita_total: 18450 },
  { part_number: "HOS-NST-003", descricao_latam: "NexSense T1",    quantidade_vendida: 18, receita_total: 16020 },
  { part_number: "HOS-NSE-004", descricao_latam: "NexSense Env",   quantidade_vendida: 9,  receita_total: 10710 },
  { part_number: "HOS-GS8-005", descricao_latam: "GridSwitch 8P",  quantidade_vendida: 7,  receita_total: 14630 },
  { part_number: "HOS-AP6-006", descricao_latam: "GridAP X6",      quantidade_vendida: 4,  receita_total: 10760 },
  { part_number: "HOS-HP24-007",descricao_latam: "HubPanel 24",    quantidade_vendida: 2,  receita_total: 8980  },
  { part_number: "HOS-NCE-008", descricao_latam: "NexCore Edge",   quantidade_vendida: 1,  receita_total: 7990  },
];

// Compras necessárias (plano-vendas necessidades)
const comprasNecessarias = [
  { mes: 7, part_number: "HOS-FE-001",  descricao: "FlowEdge Mini",  planejado: 28, total_disponivel: 45, precisa_comprar: 0,  valor_total: 0       },
  { mes: 7, part_number: "HOS-FEP-002", descricao: "FlowEdge Pro",   planejado: 22, total_disponivel: 18, precisa_comprar: 4,  valor_total: 7904    },
  { mes: 7, part_number: "HOS-NST-003", descricao: "NexSense T1",    planejado: 30, total_disponivel: 60, precisa_comprar: 0,  valor_total: 0       },
  { mes: 7, part_number: "HOS-NSE-004", descricao: "NexSense Env",   planejado: 22, total_disponivel: 32, precisa_comprar: 0,  valor_total: 0       },
  { mes: 7, part_number: "HOS-HP24-007",descricao: "HubPanel 24",    planejado: 10, total_disponivel: 8,  precisa_comprar: 2,  valor_total: 4680    },
  { mes: 7, part_number: "HOS-NCE-008", descricao: "NexCore Edge",   planejado: 4,  total_disponivel: 5,  precisa_comprar: 0,  valor_total: 0       },
];

const packComprar = productConfigs.map(pc => ({
  mes: 7, part_number: pc.part_number, valor_total: pc.custo_fob_usd * 5 * 5.2,
}));

const packNacional = productConfigs.map(pc => {
  const est = mockEstoque.find(e => e.part_number === pc.part_number)!;
  return {
    mes: 7, part_number: pc.part_number, descricao: pc.descricao_latam,
    disponivel_livre: est.qtd_porto_seco_sap, precisa_nacionalizar: Math.max(0, 5 - est.qtd_porto_seco_sap),
    coberto_p_nac: Math.min(5, est.qtd_porto_seco_sap), deficit_sem_cobertura: Math.max(0, 5 - est.qtd_porto_seco_sap),
    valor_total: est.qtd_porto_seco_sap * pc.preco_venda_base,
  };
});

// Projeção mensal
function buildProjecao() {
  const produtos = productConfigs.map(pc => {
    const est = mockEstoque.find(e => e.part_number === pc.part_number)!;
    let saldo = est.qtd_armazem;
    const meses: Record<number, unknown> = {};
    for (let m = 1; m <= 12; m++) {
      const demanda = [25, 20, 22, 18, 15, 25, 28, 30, 22, 20, 35, 40][m - 1];
      const entradas = m === 6 ? (purchasePlans[1].items.find(i => i.part_number === pc.part_number)?.quantidade ?? 0)
        : m === 9 ? (purchasePlans[2].items.find(i => i.part_number === pc.part_number)?.quantidade ?? 0)
        : 0;
      saldo = saldo + entradas - demanda;
      const ruptura = saldo < 0;
      const planos = (purchasePlans
        .filter(pp => pp.items.some(i => i.part_number === pc.part_number))
        .filter(pp => {
          const mes = pp.data_armazem_prevista ? new Date(pp.data_armazem_prevista).getMonth() + 1 : null;
          return mes === m;
        })
        .map(pp => ({ referencia: pp.referencia, quantidade: pp.items.find(i => i.part_number === pc.part_number)?.quantidade ?? 0 })));
      meses[m] = { demanda, entradas, saldo: Math.max(0, saldo), faturamento_previsto: demanda * pc.preco_venda_base, ruptura, planos };
    }
    return { part_number: pc.part_number, descricao: pc.descricao_latam, estoque_atual: est.qtd_armazem, em_negociacao: 0, meses };
  });

  const faturamento_previsto_total = produtos.reduce((s, p) =>
    s + Object.values(p.meses).reduce((ms: number, m) => ms + ((m as Record<string, number>).faturamento_previsto ?? 0), 0), 0);
  const total_demanda_prevista = produtos.reduce((s, p) =>
    s + Object.values(p.meses).reduce((ms: number, m) => ms + ((m as Record<string, number>).demanda ?? 0), 0), 0);
  const total_entradas_previstas = produtos.reduce((s, p) =>
    s + Object.values(p.meses).reduce((ms: number, m) => ms + ((m as Record<string, number>).entradas ?? 0), 0), 0);
  const produtos_com_ruptura = produtos.filter(p => Object.values(p.meses).some(m => (m as Record<string, boolean>).ruptura)).length;

  return {
    produtos,
    kpis: { faturamento_previsto_total, total_demanda_prevista, total_entradas_previstas, produtos_com_ruptura, meses_com_ruptura: [] },
  };
}

// ── Handlers ──────────────────────────────────────────────────────────────────

export const supplyHandlers = [

  // ── Metas ─────────────────────────────────────────────────────────────────
  http.get("/api/supply/metas/:ano", () => {
    return HttpResponse.json({ ok: true, meta_anual: META_ANUAL, faturado_real: totalRealizadoComite });
  }),

  http.post("/api/supply/metas/:ano", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.get("/api/supply/total-planejado/:ano", () => {
    return HttpResponse.json({ ok: true, total_planejado: totalPlanejadoComite });
  }),

  // ── Estoque ───────────────────────────────────────────────────────────────
  http.get("/api/supply/estoque/status", () => {
    const total_armazem = mockEstoque.reduce((s, e) => s + e.qtd_armazem, 0);
    const total_porto_seco = mockEstoque.reduce((s, e) => s + e.qtd_porto_seco_sap, 0);
    return HttpResponse.json({ ok: true, total_armazem, total_porto_seco, ultimo_sync: "2026-06-04T08:00:00Z" });
  }),

  http.get("/api/supply/estoque", () => {
    return HttpResponse.json(mockEstoque);
  }),

  http.put("/api/supply/estoque/:partNumber", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, inseridos: 1, ...b });
  }),

  http.post("/api/supply/estoque/sync", () => {
    return HttpResponse.json({ ok: true, inseridos: mockEstoque.length });
  }),

  // ── Purchase Plans ────────────────────────────────────────────────────────
  http.get("/api/supply/purchase-plans", () => {
    return HttpResponse.json(purchasePlans.map(({ items: _i, cashflow: _c, ...rest }) => rest));
  }),

  http.get("/api/supply/purchase-plans/:id", ({ params }) => {
    const plan = purchasePlans.find(p => p.id === Number(params.id));
    if (!plan) return HttpResponse.json({ ok: false }, { status: 404 });
    return HttpResponse.json(plan);
  }),

  http.post("/api/supply/purchase-plans", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...b });
  }),

  http.put("/api/supply/purchase-plans/:id", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.delete("/api/supply/purchase-plans/:id", () => HttpResponse.json({ ok: true })),

  http.patch("/api/supply/purchase-plans/:id/items", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  // ── Financeiro / Cashflow ─────────────────────────────────────────────────
  http.get("/api/supply/financeiro/:ano", () => {
    return HttpResponse.json(cashflowEvents);
  }),

  http.get("/api/supply/cashflow", ({ request }) => {
    const ano = new URL(request.url).searchParams.get("ano") ?? String(ANO);
    const events = cashflowEvents.filter(e => e.data_prevista.startsWith(ano));
    return HttpResponse.json({ ok: true, eventos: events });
  }),

  http.patch("/api/supply/cashflow-events/:id/status", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  // ── Comitê ────────────────────────────────────────────────────────────────
  http.get("/api/supply/comite/:ano", () => {
    const planejado_total = totalPlanejadoComite;
    const realizado_total = totalRealizadoComite;
    const cmv_pct = 0.42;
    return HttpResponse.json({
      ok: true,
      meta_anual: META_ANUAL,
      meses: comiteMeses,
      totais: {
        planejado: {
          receita:    planejado_total,
          cmv:        Math.round(planejado_total * cmv_pct),
          margem:     Math.round(planejado_total * (1 - cmv_pct)),
          margem_pct: (1 - cmv_pct) * 100,
        },
        realizado: {
          receita:    realizado_total,
          cmv:        Math.round(realizado_total * cmv_pct),
          margem:     Math.round(realizado_total * (1 - cmv_pct)),
          margem_pct: (1 - cmv_pct) * 100,
        },
      },
    });
  }),

  // ── Forecast ──────────────────────────────────────────────────────────────
  http.get("/api/supply/forecast", () => {
    return HttpResponse.json(forecasts);
  }),

  http.get("/api/supply/forecast/:id", ({ params }) => {
    const f = forecasts.find(x => x.id === Number(params.id));
    if (!f) return HttpResponse.json({ ok: false }, { status: 404 });
    const items = Number(params.id) === 1 ? forecastItems1 : forecastItems1.map(i => ({ ...i, quantidade_prevista: Math.round(i.quantidade_prevista * 1.25) }));
    return HttpResponse.json({ ok: true, ...f, items });
  }),

  http.post("/api/supply/forecast", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...b });
  }),

  http.put("/api/supply/forecast/:id", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.delete("/api/supply/forecast/:id", () => HttpResponse.json({ ok: true })),

  http.post("/api/supply/forecast/:id/items", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  // ── Product Configs ───────────────────────────────────────────────────────
  http.get("/api/supply/product-configs/from-produtos", () => {
    return HttpResponse.json(productConfigs.map(pc => ({
      id_produto: pc.id_produto, part_number: pc.part_number,
      descricao_latam: pc.descricao_latam, descricao_apac: pc.descricao_apac,
      preco_venda_base: pc.preco_venda_base, config_id: pc.id, ativo: pc.ativo,
      descricao: pc.descricao_latam,
    })));
  }),

  http.get("/api/supply/product-configs", () => {
    return HttpResponse.json(productConfigs);
  }),

  http.post("/api/supply/product-configs", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...b });
  }),

  http.put("/api/supply/product-configs/:id", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.patch("/api/supply/product-configs/:id/ativo", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  // ── Plano de Vendas ───────────────────────────────────────────────────────
  http.get("/api/supply/plano-vendas/:ano/:mes/disponiveis", () => {
    return HttpResponse.json(mixDisponivel);
  }),

  http.get("/api/supply/plano-vendas/:ano/:mes/realizado", () => {
    return HttpResponse.json({ ok: true, itens: realizadoMes });
  }),

  http.put("/api/supply/plano-vendas/:ano/:mes/bulk", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.get("/api/supply/plano-vendas/:ano/compras-necessarias", () => {
    return HttpResponse.json(comprasNecessarias);
  }),

  // ── Pack comprar / Pack nacional ──────────────────────────────────────────
  http.get("/api/supply/pack-comprar/:ano", () => {
    return HttpResponse.json(packComprar);
  }),

  http.get("/api/supply/pack-nacional/:ano", () => {
    return HttpResponse.json(packNacional);
  }),

  // ── Projeção ──────────────────────────────────────────────────────────────
  http.get("/api/supply/projecao", () => {
    return HttpResponse.json({ ok: true, ...buildProjecao() });
  }),
];
