// Mock data for HubOS Executive Dashboard

export type CompanyKey =
	| "CONSOLIDADO"
	| "LATAM"
	| "LSCO_SP"
	| "LSCO_SC"
	| "LSCO_NORTE"
	| "LSCO_SUL"
	| "LSCO_TEC"
	| "APAC";

export type PeriodKey = "hoje" | "7d" | "mes" | "3m" | "ano" | "personalizado";

export interface Kpi {
  key: string;
  label: string;
  value: number;
  variation: number; // percent vs previous period
  description: string;
  format: "currency" | "percent";
  info: string;
}

// Period multipliers to simulate filter behavior
export const periodMultiplier: Record<PeriodKey, number> = {
  hoje: 0.04,
  "7d": 0.22,
  mes: 1,
  "3m": 2.85,
  ano: 11.4,
  personalizado: 1,
};

// Base KPIs by company (monthly base values in BRL)
const baseKpis: Record<"LATAM" | "APAC", Omit<Kpi, "variation">[]> = {
  LATAM: [
    { key: "receita",   label: "Faturamento Bruto",          value: 0, description: "Vendas no período",                    format: "currency", info: "SAP Invoices (tipo A/R) com status Aberto ou Fechado, não cancelados, somando DocTotal." },
    { key: "margemRS",  label: "Margem de contribuição R$",   value: 0, description: "Receita - CMV",                        format: "currency", info: "Receita Bruta menos Custo Total das linhas de NF (GrossProfitTotalBasePrice)." },
    { key: "margemPct", label: "Margem de contribuição %",    value: 0, description: "Margem / Receita Bruta",               format: "percent",  info: "MargemRS ÷ Receita Bruta × 100." },
    { key: "cmv",       label: "CMV",                         value: 0, description: "Custo das mercadorias vendidas",       format: "currency", info: "Soma do CustoTotal de todas as linhas de NF do período (campo GrossProfitTotalBasePrice nas linhas)." },
    { key: "ap",        label: "Contas a pagar",              value: 0, description: "Total em aberto a fornecedores",       format: "currency", info: "SAP PurchaseInvoices com DocumentStatus = Aberto e Cancelled = N. Soma do SaldoEmAberto (DocTotal - PaidToDate)." },
    { key: "ar",        label: "Contas a receber",            value: 0, description: "Total em aberto de clientes",         format: "currency", info: "SAP Invoices com DocumentStatus = Aberto e Cancelled = N. Soma do SaldoEmAberto (DocTotal - PaidToDate)." },
    { key: "saldo",     label: "Saldo Bancário (Hoje)",       value: 0, description: "Caixa e equivalentes",                format: "currency", info: "SAP ChartOfAccounts contas 1.01.01.02.xx (Bancos) e 1.01.01.03.xx (Aplicações Financeiras). Campo Balance. Data de referência: hoje." },
    { key: "estoque",   label: "Estoque",                     value: 0, description: "Valor em depósitos de terceiros",     format: "currency", info: "SAP Items — depósitos com sufixo _TERCE apenas. Quantidade (InStock) × PreçoMédio (StandardAveragePrice por depósito)." },
    { key: "caixa",     label: "Geração de caixa",            value: 0, description: "Recebimentos - Pagamentos no período", format: "currency", info: "SAP IncomingPayments (recebimentos de clientes) menos OutgoingPayments (pagamentos a fornecedores) no período selecionado. Apenas documentos não cancelados." },
  ],
  APAC: [
    { key: "receita",   label: "Receita líquida",             value: 6_720_000, description: "Vendas no período",                    format: "currency", info: "SAP Invoices (tipo A/R) com status Aberto ou Fechado, não cancelados, somando DocTotal." },
    { key: "margemRS",  label: "Margem de contribuição R$",   value: 1_410_000, description: "Receita - CMV",                        format: "currency", info: "Receita Bruta menos Custo Total das linhas de NF (GrossProfitTotalBasePrice)." },
    { key: "margemPct", label: "Margem de contribuição %",    value: 21,        description: "Margem / Receita Bruta",               format: "percent",  info: "MargemRS ÷ Receita Bruta × 100." },
    { key: "cmv",       label: "CMV",                         value: 4_390_000, description: "Custo das mercadorias vendidas",       format: "currency", info: "Soma do CustoTotal de todas as linhas de NF do período (campo GrossProfitTotalBasePrice nas linhas)." },
    { key: "ap",        label: "Contas a pagar",              value: 2_140_000, description: "Total em aberto a fornecedores",       format: "currency", info: "SAP PurchaseInvoices com DocumentStatus = Aberto e Cancelled = N. Soma do SaldoEmAberto (DocTotal - PaidToDate)." },
    { key: "ar",        label: "Contas a receber",            value: 3_280_000, description: "Total em aberto de clientes",         format: "currency", info: "SAP Invoices com DocumentStatus = Aberto e Cancelled = N. Soma do SaldoEmAberto (DocTotal - PaidToDate)." },
    { key: "saldo",     label: "Saldo Bancário (Hoje)",       value: 1_820_000, description: "Caixa e equivalentes",                format: "currency", info: "SAP ChartOfAccounts contas 1.01.01.02.xx (Bancos) e 1.01.01.03.xx (Aplicações Financeiras). Campo Balance. Data de referência: hoje." },
    { key: "estoque",   label: "Estoque",                     value: 4_960_000, description: "Valor em depósitos de terceiros",     format: "currency", info: "SAP Items — depósitos com sufixo _TERCE apenas. Quantidade (InStock) × PreçoMédio (StandardAveragePrice por depósito)." },
    { key: "caixa",     label: "Geração de caixa",            value: 540_000,   description: "Recebimentos - Pagamentos no período", format: "currency", info: "SAP IncomingPayments (recebimentos de clientes) menos OutgoingPayments (pagamentos a fornecedores) no período selecionado. Apenas documentos não cancelados." },
  ],
};

const variations: Record<string, { LATAM: number; APAC: number }> = {
  receita: { LATAM: 8.4, APAC: 4.2 },
  margemRS: { LATAM: 6.1, APAC: -2.3 },
  margemPct: { LATAM: 1.2, APAC: -1.8 },
  cmv: { LATAM: 3.5, APAC: 5.1 },
  ap: { LATAM: -2.1, APAC: 6.7 },
  ar: { LATAM: 5.8, APAC: 3.4 },
  saldo: { LATAM: 12.3, APAC: -4.6 },
  estoque: { LATAM: -3.2, APAC: 1.9 },
  caixa: { LATAM: 18.5, APAC: -8.2 },
};

export function getKpis(company: CompanyKey, period: PeriodKey): Kpi[] {
  const mult = periodMultiplier[period];

  const sources: readonly ("LATAM" | "APAC")[] =
    company === "CONSOLIDADO" ? ["LATAM", "APAC"] :
    company === "APAC"        ? ["APAC"] :
                                ["LATAM"];

  return baseKpis.LATAM.map((tpl) => {
    let total = 0;
    let varSum = 0;
    sources.forEach((src) => {
      const item = baseKpis[src as "LATAM" | "APAC"].find((k) => k.key === tpl.key)!;
      total += item.value;
      varSum += variations[tpl.key][src as "LATAM" | "APAC"];
    });
    const isPercent = tpl.format === "percent";
    return {
      ...tpl,
      value: isPercent ? total / sources.length : total * mult,
      variation: varSum / sources.length,
    };
  });
}

// Receita mensal (LATAM x APAC) — últimos 12 meses
export const receitaMensal = [
  { mes: "Jun/25", LATAM: 7_120_000, APAC: 5_980_000 },
  { mes: "Jul/25", LATAM: 7_480_000, APAC: 6_120_000 },
  { mes: "Ago/25", LATAM: 7_650_000, APAC: 6_240_000 },
  { mes: "Set/25", LATAM: 7_820_000, APAC: 6_410_000 },
  { mes: "Out/25", LATAM: 7_950_000, APAC: 6_580_000 },
  { mes: "Nov/25", LATAM: 8_120_000, APAC: 6_390_000 },
  { mes: "Dez/25", LATAM: 8_640_000, APAC: 6_820_000 },
  { mes: "Jan/26", LATAM: 7_980_000, APAC: 6_240_000 },
  { mes: "Fev/26", LATAM: 8_120_000, APAC: 6_380_000 },
  { mes: "Mar/26", LATAM: 8_280_000, APAC: 6_520_000 },
  { mes: "Abr/26", LATAM: 8_390_000, APAC: 6_640_000 },
  { mes: "Mai/26", LATAM: 8_450_000, APAC: 6_720_000 },
];

export const margemMensal = [
  { mes: "Jun/25", margemRS: 2_980_000, margemPct: 22.7 },
  { mes: "Jul/25", margemRS: 3_120_000, margemPct: 23.0 },
  { mes: "Ago/25", margemRS: 3_240_000, margemPct: 23.3 },
  { mes: "Set/25", margemRS: 3_310_000, margemPct: 23.3 },
  { mes: "Out/25", margemRS: 3_410_000, margemPct: 23.5 },
  { mes: "Nov/25", margemRS: 3_280_000, margemPct: 22.6 },
  { mes: "Dez/25", margemRS: 3_620_000, margemPct: 23.4 },
  { mes: "Jan/26", margemRS: 3_240_000, margemPct: 22.8 },
  { mes: "Fev/26", margemRS: 3_380_000, margemPct: 23.3 },
  { mes: "Mar/26", margemRS: 3_510_000, margemPct: 23.7 },
  { mes: "Abr/26", margemRS: 3_620_000, margemPct: 24.1 },
  { mes: "Mai/26", margemRS: 3_690_000, margemPct: 24.3 },
];

export const receitaPorEmpresa = [
  { empresa: "LS Company LATAM", value: 8_450_000 },
  { empresa: "LS Company APAC", value: 6_720_000 },
];

export const agingFinanceiro = [
  { faixa: "Vencido", aPagar: 480_000, aReceber: 620_000 },
  { faixa: "0-30 dias", aPagar: 1_840_000, aReceber: 2_980_000 },
  { faixa: "31-60 dias", aPagar: 1_620_000, aReceber: 2_140_000 },
  { faixa: "61-90 dias", aPagar: 920_000, aReceber: 1_480_000 },
  { faixa: "90+ dias", aPagar: 460_000, aReceber: 780_000 },
];

export const estoqueSku = [
  { sku: "LS-EXC-9000", descricao: "Escavadeira LS9000", quantidade: 12, valor: 1_840_000, empresa: "LS Company LATAM" as const },
  { sku: "LS-LDR-450", descricao: "Pá Carregadeira LS L450", quantidade: 18, valor: 1_460_000, empresa: "LS Company APAC" as const },
  { sku: "LS-EXC-6500", descricao: "Escavadeira LS6500", quantidade: 22, valor: 1_320_000, empresa: "LS Company LATAM" as const },
  { sku: "LS-RLR-220", descricao: "Rolo Compactador LS R220", quantidade: 14, valor: 980_000, empresa: "LS Company LATAM" as const },
  { sku: "LS-MOT-180", descricao: "Motoniveladora LS M180", quantidade: 9, valor: 1_120_000, empresa: "LS Company APAC" as const },
  { sku: "LS-FRK-35", descricao: "Empilhadeira LS F35", quantidade: 32, valor: 720_000, empresa: "LS Company APAC" as const },
  { sku: "LS-MNI-120", descricao: "Mini Escavadeira LS MX120", quantidade: 26, valor: 980_000, empresa: "LS Company LATAM" as const },
  { sku: "LS-CRG-80", descricao: "Mini Carregadeira LS C80", quantidade: 15, valor: 540_000, empresa: "LS Company APAC" as const },
];

export const caixaProjetado = [
  { semana: "S1", saldo: 4_460_000 },
  { semana: "S2", saldo: 4_820_000 },
  { semana: "S3", saldo: 5_140_000 },
  { semana: "S4", saldo: 4_980_000 },
  { semana: "S5", saldo: 5_320_000 },
  { semana: "S6", saldo: 5_640_000 },
  { semana: "S7", saldo: 5_180_000 },
  { semana: "S8", saldo: 5_460_000 },
  { semana: "S9", saldo: 5_820_000 },
  { semana: "S10", saldo: 6_140_000 },
  { semana: "S11", saldo: 6_320_000 },
  { semana: "S12", saldo: 6_580_000 },
];

export const resumoEmpresa = [
  {
    empresa: "LS Company LATAM",
    receita: 8_450_000,
    cmv: 5_120_000,
    margemRS: 2_280_000,
    margemPct: 27,
    contasReceber: 4_720_000,
    contasPagar: 3_180_000,
    saldoBancario: 2_640_000,
    estoque: 6_180_000,
  },
  {
    empresa: "LS Company APAC",
    receita: 6_720_000,
    cmv: 4_390_000,
    margemRS: 1_410_000,
    margemPct: 21,
    contasReceber: 3_280_000,
    contasPagar: 2_140_000,
    saldoBancario: 1_820_000,
    estoque: 4_960_000,
  },
];

export interface Alerta {
  tipo: "danger" | "warning" | "info";
  titulo: string;
  descricao: string;
}

export const alertas: Alerta[] = [
  { tipo: "warning", titulo: "Margem APAC abaixo de 22%", descricao: "LS Company APAC operando a 21% — abaixo do limite saudável de 22%." },
  { tipo: "danger", titulo: "Contas vencidas acima de R$ 100.000", descricao: "R$ 620.000 em contas a receber vencidas. Acionar cobrança." },
  { tipo: "warning", titulo: "Estoque crítico — LS-MOT-180", descricao: "Apenas 9 unidades em estoque na APAC. Sugerido reposição." },
  { tipo: "info", titulo: "Caixa projetado positivo", descricao: "Projeção de 12 semanas indica crescimento sustentável de caixa." },
];
