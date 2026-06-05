import { http, HttpResponse } from "msw";

const kpisBase = {
  receita: 8450000,
  cmv: 5120000,
  margemContribuicao: 3330000,
  margemContribuicaoPercentual: 39.4,
  contasPagar: 3180000,
  contasReceber: 4720000,
  saldoBancario: 2640000,
  estoque: 6180000,
  geracaoCaixa: 1540000,
};

const variacoes = {
  receita: 8.4, cmv: 3.5, margemRS: 6.1, margemPct: 1.2,
  caixa: 18.5, ap: -2.1, ar: 5.8, saldo: 12.3, estoque: -3.2,
};

export const executivoHandlers = [
  // Dashboard principal (KPIs)
  http.get("/api/executivo/dashboard", () => {
    return HttpResponse.json({
      success: true,
      data: { fonte: "mock", kpis: kpisBase, variacoes, ultimaAtualizacao: new Date().toISOString() },
    });
  }),

  // Sync status
  http.get("/api/executivo/sync/status", () => {
    return HttpResponse.json({ success: true, status: "idle", ultima_sincronizacao: new Date().toISOString() });
  }),

  // Trigger sync
  http.post("/api/executivo/sync/all", () => {
    return HttpResponse.json({ success: true, message: "Sincronização iniciada" });
  }),

  // Faturamento detalhamento
  http.get("/api/executivo/faturamento/detalhamento", () => {
    return HttpResponse.json({
      success: true,
      data: {
        totalLinhas: 5,
        linhas: [
          { id: 1, empresaId: "LATAM", tipoDocumento: "NF-e", docNum: 10421, numeroNF: "10421", dataEmissao: "2026-05-15", cliente: "Condomínio Verde Park", cardCode: "C0001", partNumber: "LS-WB-006", descricao: "Wallbox Pro", quantidade: 3, receitaBruta: 29400, custoTotal: 17640, margemContribuicao: 11760, statusPagamento: "pago", filial: "SP" },
          { id: 2, empresaId: "LATAM", tipoDocumento: "NF-e", docNum: 10422, numeroNF: "10422", dataEmissao: "2026-05-18", cliente: "Frota Express Logística", cardCode: "C0002", partNumber: "LS-TW-007", descricao: "Twins Duo", quantidade: 2, receitaBruta: 33000, custoTotal: 19800, margemContribuicao: 13200, statusPagamento: "aberto", filial: "SP" },
          { id: 3, empresaId: "LATAM", tipoDocumento: "NF-e", docNum: 10423, numeroNF: "10423", dataEmissao: "2026-05-20", cliente: "Hotel Grand Ville", cardCode: "C0003", partNumber: "LS-OCPP-003", descricao: "Smart OCPP", quantidade: 4, receitaBruta: 30000, custoTotal: 18000, margemContribuicao: 12000, statusPagamento: "pago", filial: "SC" },
          { id: 4, empresaId: "APAC", tipoDocumento: "NF-e", docNum: 10424, numeroNF: "10424", dataEmissao: "2026-05-22", cliente: "Park Center APAC", cardCode: "C0004", partNumber: "LS-DC-008", descricao: "Eletroposto DC", quantidade: 1, receitaBruta: 85000, custoTotal: 51000, margemContribuicao: 34000, statusPagamento: "aberto", filial: "APAC" },
          { id: 5, empresaId: "LATAM", tipoDocumento: "NF-e", docNum: 10425, numeroNF: "10425", dataEmissao: "2026-05-28", cliente: "Clínica Saúde Total", cardCode: "C0005", partNumber: "LS-SM-001", descricao: "Smart Mini", quantidade: 2, receitaBruta: 6400, custoTotal: 3840, margemContribuicao: 2560, statusPagamento: "pago", filial: "SP" },
        ],
      },
    });
  }),

  // Contas a pagar
  http.get("/api/executivo/contas-pagar/detalhamento", () => {
    return HttpResponse.json({
      success: true,
      data: {
        totalTitulos: 3,
        titulos: [
          { id: 1, empresaId: "LATAM", docEntry: 501, docNum: 501, numeroNF: "F-2026-0501", cardCode: "F0001", fornecedor: "Componentes Eletrônicos LTDA", filial: "SP", dataEmissao: "2026-05-01", dataVencimento: "2026-06-01", valorDocumento: 480000, valorPago: 0, saldoEmAberto: 480000, diasEmAberto: 2, statusVencimento: "a_vencer" },
          { id: 2, empresaId: "LATAM", docEntry: 502, docNum: 502, numeroNF: "F-2026-0502", cardCode: "F0002", fornecedor: "Metalúrgica Sul SA", filial: "SC", dataEmissao: "2026-04-20", dataVencimento: "2026-05-20", valorDocumento: 1840000, valorPago: 1360000, saldoEmAberto: 480000, diasEmAberto: 14, statusVencimento: "vencido" },
          { id: 3, empresaId: "APAC", docEntry: 503, docNum: 503, numeroNF: "F-2026-0503", cardCode: "F0003", fornecedor: "Tech Parts APAC", filial: "APAC", dataEmissao: "2026-05-15", dataVencimento: "2026-06-15", valorDocumento: 2140000, valorPago: 0, saldoEmAberto: 2140000, diasEmAberto: 0, statusVencimento: "a_vencer" },
        ],
      },
    });
  }),

  // Contas a receber
  http.get("/api/executivo/contas-receber/detalhamento", () => {
    return HttpResponse.json({
      success: true,
      data: {
        totalTitulos: 3,
        titulos: [
          { id: 1, empresaId: "LATAM", docEntry: 601, docNum: 10421, numeroNF: "10421", cardCode: "C0001", cliente: "Condomínio Verde Park", filial: "SP", dataEmissao: "2026-05-15", dataVencimento: "2026-06-15", valorDocumento: 29400, valorPago: 0, saldoEmAberto: 29400, diasEmAberto: 0, statusVencimento: "a_vencer" },
          { id: 2, empresaId: "LATAM", docEntry: 602, docNum: 10420, numeroNF: "10420", cardCode: "C0006", cliente: "Hospital São Lucas", filial: "SP", dataEmissao: "2026-04-20", dataVencimento: "2026-05-20", valorDocumento: 620000, valorPago: 0, saldoEmAberto: 620000, diasEmAberto: 14, statusVencimento: "vencido" },
          { id: 3, empresaId: "APAC", docEntry: 603, docNum: 10419, numeroNF: "10419", cardCode: "C0004", cliente: "Park Center APAC", filial: "APAC", dataEmissao: "2026-05-22", dataVencimento: "2026-06-22", valorDocumento: 85000, valorPago: 0, saldoEmAberto: 85000, diasEmAberto: 0, statusVencimento: "a_vencer" },
        ],
      },
    });
  }),

  // Saldo bancário
  http.get("/api/executivo/saldo-bancario/detalhamento", () => {
    return HttpResponse.json({
      success: true,
      data: {
        totalContas: 3,
        contas: [
          { id: 1, empresaId: "LATAM", acctCode: "1.01.01.02.01", acctName: "Bradesco CC Principal", filial: "SP", saldo: 1840000, moeda: "BRL", dataReferencia: new Date().toISOString().split("T")[0] },
          { id: 2, empresaId: "LATAM", acctCode: "1.01.01.02.02", acctName: "Itaú CC Operacional", filial: "SC", saldo: 800000, moeda: "BRL", dataReferencia: new Date().toISOString().split("T")[0] },
          { id: 3, empresaId: "APAC", acctCode: "1.01.01.02.10", acctName: "Bank of China - APAC", filial: "APAC", saldo: 1820000, moeda: "BRL", dataReferencia: new Date().toISOString().split("T")[0] },
        ],
      },
    });
  }),

  // Estoque detalhamento
  http.get("/api/executivo/estoque/detalhamento", () => {
    return HttpResponse.json({
      success: true,
      data: {
        totalLinhas: 5,
        linhas: [
          { id: 1, empresaId: "LATAM", itemCode: "LS-WB-006", itemName: "Wallbox Pro", deposito: "WH_STOCK", filial: "SP", quantidade: 8, precoMedio: 5880, valorTotal: 47040, dataReferencia: new Date().toISOString().split("T")[0] },
          { id: 2, empresaId: "LATAM", itemCode: "LS-TW-007", itemName: "Twins Duo", deposito: "WH_STOCK", filial: "SP", quantidade: 5, precoMedio: 9900, valorTotal: 49500, dataReferencia: new Date().toISOString().split("T")[0] },
          { id: 3, empresaId: "LATAM", itemCode: "LS-OCPP-003", itemName: "Smart OCPP", deposito: "WH_STOCK", filial: "SC", quantidade: 12, precoMedio: 4500, valorTotal: 54000, dataReferencia: new Date().toISOString().split("T")[0] },
          { id: 4, empresaId: "APAC", itemCode: "LS-DC-008", itemName: "Eletroposto DC", deposito: "WH_STOCK", filial: "APAC", quantidade: 2, precoMedio: 51000, valorTotal: 102000, dataReferencia: new Date().toISOString().split("T")[0] },
          { id: 5, empresaId: "LATAM", itemCode: "LS-SM-001", itemName: "Smart Mini", deposito: "WH_STOCK", filial: "SP", quantidade: 24, precoMedio: 1920, valorTotal: 46080, dataReferencia: new Date().toISOString().split("T")[0] },
        ],
      },
    });
  }),

  // Geração de caixa
  http.get("/api/executivo/geracao-caixa/detalhamento", () => {
    return HttpResponse.json({
      success: true,
      data: {
        totalLinhas: 4,
        linhas: [
          { id: 1, empresaId: "LATAM", tipo: "entrada", docEntry: 701, docNum: 701, docDate: "2026-05-15", cardCode: "C0001", cardName: "Condomínio Verde Park", filial: "SP", cashSum: 29400, transferSum: 0, boeSum: 0, valorTotal: 29400 },
          { id: 2, empresaId: "LATAM", tipo: "saida", docEntry: 702, docNum: 702, docDate: "2026-05-18", cardCode: "F0001", cardName: "Componentes Eletrônicos LTDA", filial: "SP", cashSum: 0, transferSum: 480000, boeSum: 0, valorTotal: -480000 },
          { id: 3, empresaId: "LATAM", tipo: "entrada", docEntry: 703, docNum: 703, docDate: "2026-05-20", cardCode: "C0003", cardName: "Hotel Grand Ville", filial: "SC", cashSum: 30000, transferSum: 0, boeSum: 0, valorTotal: 30000 },
          { id: 4, empresaId: "APAC", tipo: "entrada", docEntry: 704, docNum: 704, docDate: "2026-05-22", cardCode: "C0004", cardName: "Park Center APAC", filial: "APAC", cashSum: 0, transferSum: 85000, boeSum: 0, valorTotal: 85000 },
        ],
      },
    });
  }),

  // PVs em aberto
  http.get("/api/executivo/pvs-em-aberto", () => {
    return HttpResponse.json({
      success: true,
      data: {
        periodo: { dataInicio: "2026-05-01", dataFim: "2026-05-31" },
        count: 2,
        total: 132750,
        pvs: [
          { docNum: 2001, docDate: "2026-05-18", docDueDate: "2026-06-18", cardCode: "C0002", cardName: "Shopping Metrópolis", docTotal: 99750, docCurrency: "BRL" },
          { docNum: 2002, docDate: "2026-05-28", docDueDate: "2026-06-28", cardCode: "C0005", cardName: "Clínica Saúde Total", docTotal: 6400, docCurrency: "BRL" },
        ],
      },
    });
  }),

  // Receita (gráfico)
  http.get("/api/executivo/receita", () => {
    return HttpResponse.json({ success: true, data: [] });
  }),

  // Cotação USD
  http.get("/api/executivo/cotacao-usd", () => {
    return HttpResponse.json({ success: true, cotacao: 5.12, data: new Date().toISOString() });
  }),

  // Receita mensal — RevenueChart espera { meses: [...] }
  http.get("/api/executivo/receita-mensal", () => {
    return HttpResponse.json({
      success: true,
      meses: [
        { mes: "Jan/26", LATAM: 7_980_000, APAC: 6_240_000 },
        { mes: "Fev/26", LATAM: 8_120_000, APAC: 6_380_000 },
        { mes: "Mar/26", LATAM: 8_280_000, APAC: 6_520_000 },
        { mes: "Abr/26", LATAM: 8_390_000, APAC: 6_640_000 },
        { mes: "Mai/26", LATAM: 8_450_000, APAC: 6_720_000 },
        { mes: "Jun/26", LATAM: 8_600_000, APAC: 6_850_000 },
      ],
    });
  }),

  // Resumo por empresa — CompanySummaryTable espera { empresas: [...] }
  http.get("/api/executivo/resumo-empresas", () => {
    return HttpResponse.json({
      success: true,
      empresas: [
        { empresa: "LS Company LATAM", receita: 8_450_000, cmv: 5_120_000, margemRS: 3_330_000, margemPct: 39.4, contasReceber: 4_720_000, contasPagar: 3_180_000, saldoBancario: 2_640_000, estoque: 6_180_000 },
        { empresa: "LS Company APAC",  receita: 6_720_000, cmv: 4_390_000, margemRS: 2_330_000, margemPct: 34.7, contasReceber: 3_280_000, contasPagar: 2_140_000, saldoBancario: 1_820_000, estoque: 4_960_000 },
      ],
    });
  }),

  // Aging financeiro — FinancialAgingChart espera { faixas: [...] }
  http.get("/api/executivo/aging-financeiro", () => {
    return HttpResponse.json({
      success: true,
      faixas: [
        { faixa: "Vencido",    aPagar: 480_000,   aReceber: 620_000 },
        { faixa: "0-30 dias",  aPagar: 1_840_000, aReceber: 2_980_000 },
        { faixa: "31-60 dias", aPagar: 1_620_000, aReceber: 2_140_000 },
        { faixa: "61-90 dias", aPagar: 920_000,   aReceber: 1_480_000 },
        { faixa: "90+ dias",   aPagar: 460_000,   aReceber: 780_000 },
      ],
    });
  }),

  // Caixa projetado — ProjectedCashChart espera { saldoAtual, semanas: [...] }
  http.get("/api/executivo/caixa-projetado", () => {
    return HttpResponse.json({
      success: true,
      saldoAtual: 4_460_000,
      semanas: [
        { semana: "S1", saldo: 4_460_000 }, { semana: "S2", saldo: 4_820_000 },
        { semana: "S3", saldo: 5_140_000 }, { semana: "S4", saldo: 4_980_000 },
        { semana: "S5", saldo: 5_320_000 }, { semana: "S6", saldo: 5_640_000 },
        { semana: "S7", saldo: 5_180_000 }, { semana: "S8", saldo: 5_460_000 },
        { semana: "S9", saldo: 5_820_000 }, { semana: "S10", saldo: 6_140_000 },
        { semana: "S11", saldo: 6_320_000 }, { semana: "S12", saldo: 6_580_000 },
      ],
    });
  }),

  // Top SKUs — StockBySkuTable espera { totalSkus, skus: [...] }
  http.get("/api/executivo/top-skus", () => {
    return HttpResponse.json({
      success: true,
      totalSkus: 5,
      skus: [
        { sku: "LS-EXC-9000", descricao: "Escavadeira LS9000",        quantidade: 12, valor: 1_840_000, empresa: "LS Company LATAM" },
        { sku: "LS-LDR-450",  descricao: "Pá Carregadeira LS L450",   quantidade: 18, valor: 1_460_000, empresa: "LS Company APAC"  },
        { sku: "LS-EXC-6500", descricao: "Escavadeira LS6500",        quantidade: 22, valor: 1_320_000, empresa: "LS Company LATAM" },
        { sku: "LS-RLR-220",  descricao: "Rolo Compactador LS R220",  quantidade: 14, valor: 980_000,   empresa: "LS Company LATAM" },
        { sku: "LS-MOT-180",  descricao: "Motoniveladora LS M180",    quantidade: 9,  valor: 1_120_000, empresa: "LS Company APAC"  },
      ],
    });
  }),

  // Conciliação financeira
  http.get("/api/executivo/conciliacao", () => {
    return HttpResponse.json({ success: true, data: [], totalLinhas: 0 });
  }),

  // Catch-all para qualquer endpoint /api/executivo/* não mapeado
  http.get("/api/executivo/:path*", () => {
    return HttpResponse.json({ success: true, data: [], items: [] });
  }),
];
