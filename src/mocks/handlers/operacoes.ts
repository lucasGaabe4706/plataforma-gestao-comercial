import { http, HttpResponse } from "msw";

// ── Importações ───────────────────────────────────────────────────────────────

const mockImportacoes = [
  {
    id: 1,
    nome_processo: "Importação Ásia Q2-2026",
    data_chegada: "2026-06-18T00:00:00Z",
    status: "em_andamento",
    produtos: [
      { id_produto: 1, nome_produto: "FlowEdge Mini",  part_number: "HOS-FE-001",   descricao: "Gateway IoT Compacto",        quantidade: 40 },
      { id_produto: 2, nome_produto: "FlowEdge Pro",   part_number: "HOS-FEP-002",  descricao: "Gateway Industrial 5G",       quantidade: 20 },
      { id_produto: 3, nome_produto: "NexSense T1",    part_number: "HOS-NST-003",  descricao: "Sensor de Temperatura",       quantidade: 60 },
      { id_produto: 4, nome_produto: "NexSense Env",   part_number: "HOS-NSE-004",  descricao: "Sensor Ambiental Multi",      quantidade: 30 },
      { id_produto: 6, nome_produto: "GridAP X6",      part_number: "HOS-AP6-006",  descricao: "Access Point Wi-Fi 6E",       quantidade: 15 },
      { id_produto: 7, nome_produto: "HubPanel 24",    part_number: "HOS-HP24-007", descricao: "Painel de Automação 24 zonas",quantidade: 5  },
    ],
  },
  {
    id: 2,
    nome_processo: "Importação Europa Q1-2026",
    data_chegada: "2026-03-10T00:00:00Z",
    status: "concluida",
    produtos: [
      { id_produto: 6, nome_produto: "GridAP X6",     part_number: "HOS-AP6-006",  descricao: "Access Point Wi-Fi 6E",   quantidade: 24 },
      { id_produto: 5, nome_produto: "GridSwitch 8P", part_number: "HOS-GS8-005",  descricao: "Switch Gerenciável PoE",  quantidade: 30 },
      { id_produto: 8, nome_produto: "NexCore Edge",  part_number: "HOS-NCE-008",  descricao: "Servidor Edge Computing", quantidade: 8  },
    ],
  },
  {
    id: 3,
    nome_processo: "Importação Ásia Q3-2026",
    data_chegada: "2026-09-05T00:00:00Z",
    status: "em_andamento",
    produtos: [
      { id_produto: 1, nome_produto: "FlowEdge Mini", part_number: "HOS-FE-001",   descricao: "Gateway IoT Compacto",    quantidade: 50  },
      { id_produto: 3, nome_produto: "NexSense T1",   part_number: "HOS-NST-003",  descricao: "Sensor de Temperatura",   quantidade: 100 },
      { id_produto: 4, nome_produto: "NexSense Env",  part_number: "HOS-NSE-004",  descricao: "Sensor Ambiental Multi",  quantidade: 50  },
      { id_produto: 8, nome_produto: "NexCore Edge",  part_number: "HOS-NCE-008",  descricao: "Servidor Edge Computing", quantidade: 6   },
    ],
  },
];

// ── Logística ─────────────────────────────────────────────────────────────────

const mockEntregas = [
  { docEntry: 1001, docNum: 1001, docDate: "2026-05-15", docDueDate: "2026-05-20", cardCode: "C0001", cardName: "TechSpace Coworking",      numAtCard: "OC-2026-0045", transportadora: "TransBrasil Cargo", trnspCode: 1, uf: "SP", status: "entregue"    },
  { docEntry: 1002, docNum: 1002, docDate: "2026-05-18", docDueDate: "2026-05-23", cardCode: "C0002", cardName: "Grupo Nórdico Facilities",  numAtCard: "OC-2026-0046", transportadora: "JadLog",            trnspCode: 2, uf: "RJ", status: "entregue"    },
  { docEntry: 1003, docNum: 1003, docDate: "2026-05-22", docDueDate: "2026-05-28", cardCode: "C0003", cardName: "Frota Express Logística",   numAtCard: null,           transportadora: "JadLog",            trnspCode: 2, uf: "MG", status: "entregue"    },
  { docEntry: 1004, docNum: 1004, docDate: "2026-05-28", docDueDate: "2026-06-03", cardCode: "C0004", cardName: "Hotel Grand Ville",         numAtCard: "OC-2026-0050", transportadora: "Fedex Brasil",      trnspCode: 3, uf: "SC", status: "em_transito" },
  { docEntry: 1005, docNum: 1005, docDate: "2026-05-29", docDueDate: "2026-06-04", cardCode: "C0005", cardName: "Clínica Saúde Total",       numAtCard: null,           transportadora: "TransBrasil Cargo", trnspCode: 1, uf: "SP", status: "em_transito" },
  { docEntry: 1006, docNum: 1006, docDate: "2026-06-01", docDueDate: "2026-06-07", cardCode: "C0006", cardName: "Construtora Ômega",         numAtCard: "OC-2026-0053", transportadora: "Fedex Brasil",      trnspCode: 3, uf: "PR", status: "em_transito" },
  { docEntry: 1007, docNum: 1007, docDate: "2026-06-02", docDueDate: "2026-06-08", cardCode: "C0007", cardName: "Varejo Plus SP",            numAtCard: null,           transportadora: "JadLog",            trnspCode: 2, uf: "SP", status: "em_transito" },
  { docEntry: 1008, docNum: 1008, docDate: "2026-06-03", docDueDate: "2026-06-10", cardCode: "C0001", cardName: "TechSpace Coworking",       numAtCard: "OC-2026-0055", transportadora: "TransBrasil Cargo", trnspCode: 1, uf: "SP", status: "pendente"    },
  { docEntry: 1009, docNum: 1009, docDate: "2026-06-04", docDueDate: "2026-06-12", cardCode: "C0008", cardName: "Academia FitHub",           numAtCard: null,           transportadora: "Fedex Brasil",      trnspCode: 3, uf: "RS", status: "pendente"    },
  { docEntry: 1010, docNum: 1010, docDate: "2026-06-05", docDueDate: "2026-06-14", cardCode: "C0009", cardName: "Indústrias Nexum",          numAtCard: "OC-2026-0058", transportadora: "TransBrasil Cargo", trnspCode: 1, uf: "MG", status: "pendente"    },
];

// ── Governança de Estoque ─────────────────────────────────────────────────────

const mockPool = [
  { part_number: "HOS-FE-001",   nome: "FlowEdge Mini",  fisico: 34, eadi: 0, transito: 8,  eta_transito: "2026-06-18", total: 42,  alocado: 3,  saldo_livre: 39  },
  { part_number: "HOS-FEP-002",  nome: "FlowEdge Pro",   fisico: 14, eadi: 0, transito: 4,  eta_transito: "2026-06-18", total: 18,  alocado: 6,  saldo_livre: 12  },
  { part_number: "HOS-NST-003",  nome: "NexSense T1",    fisico: 120,eadi: 0, transito: 20, eta_transito: "2026-06-18", total: 140, alocado: 9,  saldo_livre: 131 },
  { part_number: "HOS-NSE-004",  nome: "NexSense Env",   fisico: 60, eadi: 0, transito: 10, eta_transito: "2026-06-18", total: 70,  alocado: 26, saldo_livre: 44  },
  { part_number: "HOS-GS8-005",  nome: "GridSwitch 8P",  fisico: 22, eadi: 0, transito: 6,  eta_transito: "2026-06-18", total: 28,  alocado: 5,  saldo_livre: 23  },
  { part_number: "HOS-AP6-006",  nome: "GridAP X6",      fisico: 18, eadi: 0, transito: 5,  eta_transito: "2026-06-18", total: 23,  alocado: 8,  saldo_livre: 15  },
  { part_number: "HOS-HP24-007", nome: "HubPanel 24",    fisico: 7,  eadi: 2, transito: 3,  eta_transito: "2026-09-05", total: 12,  alocado: 6,  saldo_livre: 6   },
  { part_number: "HOS-NCE-008",  nome: "NexCore Edge",   fisico: 4,  eadi: 0, transito: 2,  eta_transito: "2026-09-05", total: 6,   alocado: 4,  saldo_livre: 2   },
];

const mockPVs = [
  {
    doc_num: 1042, doc_entry: 1042,
    card_code: "C0002", card_name: "Grupo Nórdico Facilities",
    doc_date: "2026-05-18", doc_due_date: "2026-07-01",
    num_at_card: "OC-2026-0046", doc_total: 100400,
    totalmente_alocada: false,
    produtos_necessarios: [
      { line_num: 0, part_number: "HOS-NCE-008",  nome: "NexCore Edge",  quantidade_necessaria: 2,  quantidade_alocada: 2,  pendente: 0 },
      { line_num: 1, part_number: "HOS-HP24-007", nome: "HubPanel 24",   quantidade_necessaria: 2,  quantidade_alocada: 1,  pendente: 1 },
      { line_num: 2, part_number: "HOS-FEP-002",  nome: "FlowEdge Pro",  quantidade_necessaria: 3,  quantidade_alocada: 0,  pendente: 3 },
    ],
  },
  {
    doc_num: 1055, doc_entry: 1055,
    card_code: "C0003", card_name: "Frota Express Logística",
    doc_date: "2026-05-20", doc_due_date: "2026-06-20",
    num_at_card: null, doc_total: 32860,
    totalmente_alocada: false,
    produtos_necessarios: [
      { line_num: 0, part_number: "HOS-FEP-002",  nome: "FlowEdge Pro",  quantidade_necessaria: 3,  quantidade_alocada: 3,  pendente: 0 },
      { line_num: 1, part_number: "HOS-NSE-004",  nome: "NexSense Env",  quantidade_necessaria: 14, quantidade_alocada: 12, pendente: 2 },
    ],
  },
  {
    doc_num: 1063, doc_entry: 1063,
    card_code: "C0005", card_name: "Clínica Saúde Total",
    doc_date: "2026-05-28", doc_due_date: "2026-06-30",
    num_at_card: "OC-2026-0055", doc_total: 6640,
    totalmente_alocada: false,
    produtos_necessarios: [
      { line_num: 0, part_number: "HOS-NST-003",  nome: "NexSense T1",   quantidade_necessaria: 6,  quantidade_alocada: 0,  pendente: 6 },
      { line_num: 1, part_number: "HOS-NSE-004",  nome: "NexSense Env",  quantidade_necessaria: 4,  quantidade_alocada: 0,  pendente: 4 },
    ],
  },
];

// ── Handlers ──────────────────────────────────────────────────────────────────

export const operacoesHandlers = [
  // Importações
  http.get("/api/importacoes", () => HttpResponse.json(mockImportacoes)),

  http.post("/api/importacoes", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...body });
  }),

  http.put("/api/importacoes/:id", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...body });
  }),

  http.delete("/api/importacoes/:id", () => HttpResponse.json({ ok: true })),

  // Logística
  http.get("/api/logistica/painel", () => {
    const porUF = Object.entries(
      mockEntregas.reduce<Record<string, number>>((acc, e) => {
        acc[e.uf] = (acc[e.uf] ?? 0) + 1;
        return acc;
      }, {})
    )
      .sort((a, b) => b[1] - a[1])
      .map(([uf, qtd]) => ({ uf, qtd }));

    const porTransportadora = Object.entries(
      mockEntregas.reduce<Record<string, number>>((acc, e) => {
        acc[e.transportadora] = (acc[e.transportadora] ?? 0) + 1;
        return acc;
      }, {})
    )
      .sort((a, b) => b[1] - a[1])
      .map(([nome, qtd]) => ({ nome, qtd }));

    return HttpResponse.json({
      success: true,
      data: {
        kpis: {
          totalPedidos: mockEntregas.length,
          totalTransportadoras: porTransportadora.length,
          pendentes:   mockEntregas.filter(e => e.status === "pendente").length,
          emTransito:  mockEntregas.filter(e => e.status === "em_transito").length,
          entregues:   mockEntregas.filter(e => e.status === "entregue").length,
        },
        porStatus: [
          { status: "Pendente",    valor: mockEntregas.filter(e => e.status === "pendente").length,   key: "pendente"    },
          { status: "Em Trânsito", valor: mockEntregas.filter(e => e.status === "em_transito").length, key: "em_transito" },
          { status: "Entregue",    valor: mockEntregas.filter(e => e.status === "entregue").length,   key: "entregue"    },
        ],
        porUF,
        porTransportadora,
        entregas: mockEntregas,
      },
    });
  }),

  // Governança de estoque
  http.get("/api/governanca-estoque/visao-geral", () => HttpResponse.json(mockPool)),

  http.get("/api/governanca-estoque/pvs-em-aberto", () => HttpResponse.json(mockPVs)),

  http.get("/api/governanca-estoque/alocacoes/pv/:docNum", ({ params }) => {
    const docNum = Number(params.docNum);
    const pv = mockPVs.find(p => p.doc_num === docNum);
    if (!pv) return HttpResponse.json([]);
    return HttpResponse.json(
      pv.produtos_necessarios
        .filter(p => p.quantidade_alocada > 0)
        .map((p, i) => ({
          id: docNum * 100 + i,
          source_id: i + 1,
          source_type: "estoque_fisico",
          status_fisico: "disponivel",
          source_label: `Lote #${String(docNum).slice(-3)}${i}`,
          part_number: p.part_number,
          nome_produto: p.nome,
          quantidade_alocada: p.quantidade_alocada,
          prioridade: i + 1,
          status: "alocado",
        }))
    );
  }),

  http.get("/api/governanca-estoque/sources/:partNumber", ({ params }) => {
    const pool = mockPool.find(p => p.part_number === decodeURIComponent(params.partNumber as string));
    if (!pool) return HttpResponse.json([]);
    return HttpResponse.json([
      {
        id: 1,
        part_number: pool.part_number,
        source_type: "estoque_fisico",
        status_fisico: "disponivel",
        source_reference_label: "Estoque SP",
        quantidade_total: pool.fisico,
        quantidade_disponivel: pool.saldo_livre,
        data_prevista_disponibilidade: null,
        observacao: null,
      },
      ...(pool.transito > 0 ? [{
        id: 2,
        part_number: pool.part_number,
        source_type: "em_transito",
        status_fisico: "em_transito",
        source_reference_label: `Importação ${pool.eta_transito}`,
        quantidade_total: pool.transito,
        quantidade_disponivel: pool.transito,
        data_prevista_disponibilidade: pool.eta_transito,
        observacao: "Aguardando chegada",
      }] : []),
    ]);
  }),

  http.post("/api/governanca-estoque/alocar", async () => {
    return HttpResponse.json({ ok: true });
  }),

  http.delete("/api/governanca-estoque/alocacoes/:id", () => {
    return HttpResponse.json({ ok: true });
  }),
];
