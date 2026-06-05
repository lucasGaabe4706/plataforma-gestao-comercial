import { http, HttpResponse } from "msw";
import { mockUsuarios } from "../data/usuarios";

// ── Pricing Engine — dados mock ──────────────────────────────────────────────

// BillingRange: campos exatos esperados pelo componente
const billingRanges = [
  { id: 1, name: "Pequeno (até R$ 50k)",    min_value: 0,      max_value: 50000,  discount_percentage: 0.03, is_active: 1 },
  { id: 2, name: "Médio (R$ 50k–R$ 150k)",  min_value: 50001,  max_value: 150000, discount_percentage: 0.05, is_active: 1 },
  { id: 3, name: "Grande (R$ 150k–R$ 500k)",min_value: 150001, max_value: 500000, discount_percentage: 0.08, is_active: 1 },
  { id: 4, name: "Enterprise (acima R$ 500k)",min_value: 500001,max_value: null,   discount_percentage: 0.12, is_active: 1 },
];

// PaymentMethod: campos exatos do componente (adjustment_percentage como decimal)
const paymentMethods = [
  // PIX — desconto por faixa
  { payment_method_id: 1, name: "PIX", code: "PIX", payment_method_active: 1, rule_id: 1,  billing_range_id: 1, billing_range_name: "Pequeno (até R$ 50k)",     adjustment_type: "discount", adjustment_percentage: 0.05, rule_active: 1 },
  { payment_method_id: 1, name: "PIX", code: "PIX", payment_method_active: 1, rule_id: 2,  billing_range_id: 2, billing_range_name: "Médio (R$ 50k–R$ 150k)",   adjustment_type: "discount", adjustment_percentage: 0.07, rule_active: 1 },
  { payment_method_id: 1, name: "PIX", code: "PIX", payment_method_active: 1, rule_id: 3,  billing_range_id: 3, billing_range_name: "Grande (R$ 150k–R$ 500k)", adjustment_type: "discount", adjustment_percentage: 0.09, rule_active: 1 },
  { payment_method_id: 1, name: "PIX", code: "PIX", payment_method_active: 1, rule_id: 4,  billing_range_id: 4, billing_range_name: "Enterprise (acima R$ 500k)",adjustment_type: "discount", adjustment_percentage: 0.12, rule_active: 1 },

  // Boleto 30 dias — desconto por faixa
  { payment_method_id: 2, name: "Boleto 30 dias", code: "BOL30", payment_method_active: 1, rule_id: 5,  billing_range_id: 1, billing_range_name: "Pequeno (até R$ 50k)",     adjustment_type: "discount", adjustment_percentage: 0.02, rule_active: 1 },
  { payment_method_id: 2, name: "Boleto 30 dias", code: "BOL30", payment_method_active: 1, rule_id: 6,  billing_range_id: 2, billing_range_name: "Médio (R$ 50k–R$ 150k)",   adjustment_type: "discount", adjustment_percentage: 0.04, rule_active: 1 },
  { payment_method_id: 2, name: "Boleto 30 dias", code: "BOL30", payment_method_active: 1, rule_id: 7,  billing_range_id: 3, billing_range_name: "Grande (R$ 150k–R$ 500k)", adjustment_type: "discount", adjustment_percentage: 0.06, rule_active: 1 },
  { payment_method_id: 2, name: "Boleto 30 dias", code: "BOL30", payment_method_active: 1, rule_id: 8,  billing_range_id: 4, billing_range_name: "Enterprise (acima R$ 500k)",adjustment_type: "discount", adjustment_percentage: 0.08, rule_active: 1 },

  // Boleto 30/60 dias
  { payment_method_id: 3, name: "Boleto 30/60 dias", code: "BOL30_60", payment_method_active: 1, rule_id: 9,  billing_range_id: 2, billing_range_name: "Médio (R$ 50k–R$ 150k)",   adjustment_type: "discount", adjustment_percentage: 0.03, rule_active: 1 },
  { payment_method_id: 3, name: "Boleto 30/60 dias", code: "BOL30_60", payment_method_active: 1, rule_id: 10, billing_range_id: 3, billing_range_name: "Grande (R$ 150k–R$ 500k)", adjustment_type: "discount", adjustment_percentage: 0.05, rule_active: 1 },
  { payment_method_id: 3, name: "Boleto 30/60 dias", code: "BOL30_60", payment_method_active: 1, rule_id: 11, billing_range_id: 4, billing_range_name: "Enterprise (acima R$ 500k)",adjustment_type: "discount", adjustment_percentage: 0.07, rule_active: 1 },

  // Boleto 30/60/90 dias
  { payment_method_id: 4, name: "Boleto 30/60/90 dias", code: "BOL30_60_90", payment_method_active: 1, rule_id: 12, billing_range_id: 3, billing_range_name: "Grande (R$ 150k–R$ 500k)", adjustment_type: "discount", adjustment_percentage: 0.02, rule_active: 1 },
  { payment_method_id: 4, name: "Boleto 30/60/90 dias", code: "BOL30_60_90", payment_method_active: 1, rule_id: 13, billing_range_id: 4, billing_range_name: "Enterprise (acima R$ 500k)",adjustment_type: "discount", adjustment_percentage: 0.04, rule_active: 1 },

  // Cartão de crédito parcelado — acréscimo
  { payment_method_id: 5, name: "Cartão de crédito 2x", code: "CC_2X", payment_method_active: 1, rule_id: 14, billing_range_id: null, billing_range_name: null, adjustment_type: "markup", adjustment_percentage: 0.02, rule_active: 1 },
  { payment_method_id: 6, name: "Cartão de crédito 3x", code: "CC_3X", payment_method_active: 1, rule_id: 15, billing_range_id: null, billing_range_name: null, adjustment_type: "markup", adjustment_percentage: 0.035, rule_active: 1 },
  { payment_method_id: 7, name: "Cartão de crédito 6x", code: "CC_6X", payment_method_active: 1, rule_id: 16, billing_range_id: null, billing_range_name: null, adjustment_type: "markup", adjustment_percentage: 0.06, rule_active: 1 },
  { payment_method_id: 8, name: "Cartão de crédito 12x",code: "CC_12X",payment_method_active: 1, rule_id: 17, billing_range_id: null, billing_range_name: null, adjustment_type: "markup", adjustment_percentage: 0.12, rule_active: 1 },

  // Transferência bancária
  { payment_method_id: 9, name: "Transferência bancária", code: "TED", payment_method_active: 1, rule_id: 18, billing_range_id: null, billing_range_name: null, adjustment_type: "discount", adjustment_percentage: 0.03, rule_active: 1 },
];

// Promoções ativas
const promotions = [
  { id_promocao: 1, id_produto: 3, desconto_promocional: 0.10, valida_de: "2026-05-01", valida_ate: "2026-06-30", ativo: 1, created_at: "2026-04-28T10:00:00Z" },
  { id_promocao: 2, id_produto: 4, desconto_promocional: 0.08, valida_de: "2026-05-15", valida_ate: "2026-07-15", ativo: 1, created_at: "2026-05-10T09:00:00Z" },
  { id_promocao: 3, id_produto: 1, desconto_promocional: 0.05, valida_de: "2026-06-01", valida_ate: "2026-06-30", ativo: 0, created_at: "2026-05-20T14:00:00Z" },
];

// Configurações globais da engine
const pricingSettings = {
  id: 1,
  ie_discount_percentage: 0.03,
  pix_discount_percentage: 0.05,
  card_bv_markup_percentage: 0.02,
  max_loyalty_discount_percentage: 0.10,
  allow_loyalty_discount: 1,
  allow_campaign_discount: 1,
  allow_ie_discount: 1,
  max_total_discount_percentage: 0.25,
};

// Payment options — formato PaymentOption esperado por Dados.tsx
// { label, value, type, adjustment_type, adjustment_percentage, installments }
const mkSingle = (label: string, value: string, adj_type: "discount" | "markup", pct: number) => ({
  label, value, type: "single" as const,
  adjustment_type: adj_type, adjustment_percentage: pct, installments: [],
});
const mkInstallment = (label: string, value: string, count: number, pct: number) => ({
  label, value, type: "installment" as const,
  adjustment_type: "markup" as const, adjustment_percentage: pct,
  installments: Array.from({ length: count }, (_, i) => ({
    number: i + 1,
    code: `${value}_${i + 1}X`,
    label: `${i + 1}x`,
    adjustment_type: "markup" as const,
    adjustment_percentage: pct,
  })),
});

const paymentOptionsByRange: Record<number, unknown[]> = {
  1: [
    mkSingle("PIX à vista",    "pix",    "discount", 0.05),
    mkSingle("Boleto 30 dias", "bol30",  "discount", 0.02),
  ],
  2: [
    mkSingle("PIX à vista",       "pix",       "discount", 0.07),
    mkSingle("Boleto 30 dias",    "bol30",     "discount", 0.04),
    mkSingle("Boleto 30/60 dias", "bol30_60",  "discount", 0.03),
  ],
  3: [
    mkSingle("PIX à vista",         "pix",         "discount", 0.09),
    mkSingle("Boleto 30 dias",      "bol30",       "discount", 0.06),
    mkSingle("Boleto 30/60 dias",   "bol30_60",    "discount", 0.05),
    mkSingle("Boleto 30/60/90 dias","bol30_60_90", "discount", 0.02),
    mkInstallment("Cartão de crédito", "cc", 6, 0.05),
  ],
  4: [
    mkSingle("PIX à vista",          "pix",         "discount", 0.12),
    mkSingle("Boleto 30 dias",       "bol30",       "discount", 0.08),
    mkSingle("Boleto 30/60 dias",    "bol30_60",    "discount", 0.07),
    mkSingle("Boleto 30/60/90 dias", "bol30_60_90", "discount", 0.04),
    mkSingle("Transferência bancária","ted",        "discount", 0.03),
    mkInstallment("Cartão de crédito","cc", 12, 0.10),
  ],
};

export const adminHandlers = [
  // Usuários
  http.get("/api/usuarios", () => {
    return HttpResponse.json({ usuarios: mockUsuarios });
  }),

  http.get("/api/usuarios/:id", ({ params }) => {
    const u = mockUsuarios.find((u) => u.id_user === Number(params.id));
    if (!u) return HttpResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    return HttpResponse.json(u);
  }),

  http.post("/api/usuarios", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, id_user: Date.now(), ...body });
  }),

  http.put("/api/usuarios/:id", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, ...body });
  }),

  // Upload foto
  http.post("/api/usuarios/:id/foto", () => {
    return HttpResponse.json({ success: true, foto: "/assets/user-avatar.png" });
  }),

  // ── Pricing Engine — Admin ──────────────────────────────────────────────────

  // Billing ranges — array direto (Array.isArray(data) ? data : [])
  http.get("/api/admin/pricing/billing-ranges", () => HttpResponse.json(billingRanges)),
  http.post("/api/admin/pricing/billing-ranges", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ...body, id: Date.now(), is_active: 1 });
  }),
  http.put("/api/admin/pricing/billing-ranges/:id", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, ...body });
  }),
  http.delete("/api/admin/pricing/billing-ranges/:id", () => HttpResponse.json({ success: true })),

  // Payment methods — array direto
  http.get("/api/admin/pricing/payment-methods", () => HttpResponse.json(paymentMethods)),
  http.post("/api/admin/pricing/payment-methods", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ...body, payment_method_id: Date.now(), rule_id: Date.now() + 1, payment_method_active: 1, rule_active: 1 });
  }),
  http.put("/api/admin/pricing/payment-methods/:id", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, ...body });
  }),
  http.delete("/api/admin/pricing/payment-methods/:id", () => HttpResponse.json({ success: true })),

  // Promotions — array direto
  http.get("/api/admin/pricing/promotions", () => HttpResponse.json(promotions)),
  http.post("/api/admin/pricing/promotions", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ...body, id_promocao: Date.now(), created_at: new Date().toISOString() });
  }),
  http.put("/api/admin/pricing/promotions/:id", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, ...body });
  }),
  http.delete("/api/admin/pricing/promotions/:id", () => HttpResponse.json({ success: true })),
  http.post("/api/admin/pricing/promotions/import", () => HttpResponse.json({ success: true, importados: 0, erros: 0 })),
  http.get("/api/admin/pricing/promotions/template", () => HttpResponse.json({ url: "#" })),

  // Settings — objeto direto ou array com um item
  http.get("/api/admin/pricing/settings", () => HttpResponse.json(pricingSettings)),
  http.put("/api/admin/pricing/settings", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, ...body });
  }),
  http.post("/api/admin/pricing/settings", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, id: 1, ...body });
  }),

  // Payment options por range (fluxo de vendas) — array direto
  http.get("/api/admin/pricing/payment-options/:rangeId", ({ params }) => {
    const opts = paymentOptionsByRange[Number(params.rangeId)] ?? [];
    return HttpResponse.json(opts);
  }),

  // Faixas de faturamento — Revisao.tsx lê /api/pricing/ranges
  http.get("/api/pricing/ranges", () => HttpResponse.json({ ranges: billingRanges })),

  // Simular preço por produto — Revisao.tsx envia um request por produto
  http.post("/api/pricing/simulate", async ({ request }) => {
    const productPrices: Record<number, number> = { 1: 2400, 2: 6800, 3: 480, 4: 890, 5: 3200, 6: 4500, 7: 12000, 8: 28000 };

    const body = await request.json() as {
      id_produto?: number; quantidade?: number; valor_faturamento?: number;
      payment_method_code?: string; possui_inscricao_estadual?: boolean;
    };

    const idProduto    = Number(body?.id_produto ?? 0);
    const quantidade   = Math.max(1, Number(body?.quantidade ?? 1));
    const valorFat     = Number(body?.valor_faturamento ?? 0);
    const pmCodeRaw    = String(body?.payment_method_code ?? "pix").toUpperCase();
    const possuiIE     = Boolean(body?.possui_inscricao_estadual);

    const precoBase      = productPrices[idProduto] ?? 1000;
    const precoTotalBruto = precoBase * quantidade;

    // Billing range discount
    const range = billingRanges.find((r) => {
      const min = Number(r.min_value);
      const max = r.max_value === null ? Number.POSITIVE_INFINITY : Number(r.max_value);
      return valorFat >= min && valorFat <= max;
    }) ?? billingRanges[0];
    const descontoFaixaPct = Number(range.discount_percentage);
    const descontoFaixa    = precoTotalBruto * descontoFaixaPct;
    const aposRange        = precoTotalBruto - descontoFaixa;

    // Payment method discount/markup
    const pmRule = paymentMethods.find(
      (pm) => pm.code === pmCodeRaw && pm.billing_range_id === range.id,
    ) ?? paymentMethods.find((pm) => pm.code === pmCodeRaw);
    const adjType = pmRule?.adjustment_type ?? "discount";
    const adjPct  = Number(pmRule?.adjustment_percentage ?? 0.05);
    const descontoFormaPagamento  = adjType === "discount" ? aposRange * adjPct : 0;
    const acrescimoFormaPagamento = adjType === "markup"   ? aposRange * adjPct : 0;
    const aposPayment = aposRange - descontoFormaPagamento + acrescimoFormaPagamento;

    // IE discount
    const ieDiscountPct = possuiIE ? Number(pricingSettings.ie_discount_percentage) : 0;
    const descontoIE    = aposPayment * ieDiscountPct;

    const precoTotalFinal   = aposPayment - descontoIE;
    const precoFinalUnitario = precoTotalFinal / quantidade;

    return HttpResponse.json({
      calculo: {
        precoTotalBruto,
        descontoFaixa,
        bonusFidelidade: 0,
        bonusCampanha: 0,
        descontoFormaPagamento,
        acrescimoFormaPagamento,
        descontoIE,
        precoTotalFinal,
        precoFinalUnitario,
        paymentMethodCode: pmCodeRaw,
        paymentAdjustmentType: adjType,
        paymentAdjustmentPercentage: adjPct,
      },
    });
  }),

  // Metas de vendedores
  http.get("/api/admin/metas", () => {
    return HttpResponse.json({
      metas: mockUsuarios.map((u) => ({
        id_user: u.id_user,
        nome: u.nome,
        meta_receita: u.meta_receita,
        realizado: u.realizado,
        pipeline: u.pipeline,
        pct: u.pct,
      })),
    });
  }),

  // Ranking
  http.get("/api/admin/ranking", () => {
    return HttpResponse.json({
      ok: true,
      teison: { meta_total: 1100000, realizado_total: 827600, pipeline: 182050, pct: 75.2 },
      vendedores: mockUsuarios.map((u) => ({
        id_vendedor: u.id_user,
        nome: u.nome,
        cargo: u.cargo,
        foto: u.foto,
        meta_receita: u.meta_receita,
        realizado: u.realizado,
        pipeline: u.pipeline,
        pct: u.pct,
      })),
    });
  }),

  // PricingEngine configuração
  http.get("/api/admin/pricing", () => {
    return HttpResponse.json({ rules: [] });
  }),

  http.post("/api/admin/pricing", async ({ request }) => {
    const body = await request.json() as unknown;
    return HttpResponse.json({ success: true, data: body });
  }),

  // Fidelidade
  http.get("/api/admin/fidelidade", () => {
    return HttpResponse.json({ campanhas: [] });
  }),

  // Metas por vendedor — PainelMeta espera { ok, mes: "YYYY-MM", meta, realizado, ... }
  http.get("/api/metas/vendedor/:id", ({ params }) => {
    const u = mockUsuarios.find((u) => u.id_user === Number(params.id));
    const now = new Date();
    const mes = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const diasTotais = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const diasRestantes = diasTotais - now.getDate();
    return HttpResponse.json({
      ok: true,
      mes,
      meta: u?.meta_receita ?? 300000,
      realizado: u?.realizado ?? 0,
      pipeline: u?.pipeline ?? 0,
      projecao: (u?.realizado ?? 0) * 1.15,
      pct: u?.pct ?? 0,
      dias_totais: diasTotais,
      dias_restantes: diasRestantes,
      ritmo_necessario: Math.round(((u?.meta_receita ?? 300000) - (u?.realizado ?? 0)) / Math.max(diasRestantes, 1)),
    });
  }),

  // Metas de todos os vendedores (empreendimentos/outras páginas)
  http.get("/api/metas/vendedores", () => {
    return HttpResponse.json({
      ok: true,
      vendedores: mockUsuarios.map((u) => ({
        id_user: u.id_user,
        nome: u.nome,
        meta_receita: u.meta_receita,
        realizado: u.realizado,
        pipeline: u.pipeline,
        pct: u.pct,
      })),
    });
  }),
];
