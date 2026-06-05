import { http, HttpResponse } from "msw";

// ── Dados base ────────────────────────────────────────────────────────────────

const staff = [
  { id_user: 1, nome: "Demo Admin" },
  { id_user: 2, nome: "Demo Vendedor" },
  { id_user: 3, nome: "Ana Lima" },
];

const spareParts = [
  { id: 1, pn: "SPC-PSU-48V",  description: "Fonte DC 48V/2A",             stock_qty: 12, unit_price: 180,  cost_price: 110,  sap_item_code: "SPC001" },
  { id: 2, pn: "SPC-CAB-CAT6", description: "Cabo Ethernet Cat6 2m",        stock_qty: 45, unit_price: 35,   cost_price: 18,   sap_item_code: "SPC002" },
  { id: 3, pn: "SPC-MNT-WL",   description: "Suporte de Parede Universal",  stock_qty: 28, unit_price: 65,   cost_price: 32,   sap_item_code: "SPC003" },
  { id: 4, pn: "SPC-SFP-10G",  description: "Módulo SFP+ 10G Monomodo",    stock_qty: 8,  unit_price: 420,  cost_price: 260,  sap_item_code: "SPC004" },
  { id: 5, pn: "SPC-ANT-5G",   description: "Antena Externa 4G/5G",        stock_qty: 15, unit_price: 230,  cost_price: 140,  sap_item_code: "SPC005" },
];

const partners = [
  { id: 1, name: "TecInstal SP",       contact_name: "Roberto Faria",   email: "roberto@tecinstal.com.br",  phone: "(11) 98000-1234", document: "12.345.678/0001-90", city: "São Paulo",    state: "SP", endereco: "Rua Augusta, 900",       estados_atuacao: "SP,RJ",     obs_regiao: null, equipe_disponivel: "4 técnicos",  tem_engenheiro: 1, nr10: 1, nr35: 1, ferramentas: "Kit completo", veiculo_eletrico: 1, tipos_servico: "instalacao,manutencao", cartao_cnpj_path: null, politica_precos_path: null, site_url: null, instagram_url: null, linkedin_url: null, notes: "Parceiro preferencial SP", active: 1 },
  { id: 2, name: "Rede Serv Brasil",   contact_name: "Patricia Nunes",  email: "patricia@redeserv.com.br", phone: "(21) 99000-5678", document: "98.765.432/0001-11", city: "Rio de Janeiro",state: "RJ", endereco: "Av. Rio Branco, 156",    estados_atuacao: "RJ,MG,ES",  obs_regiao: null, equipe_disponivel: "8 técnicos",  tem_engenheiro: 1, nr10: 1, nr35: 0, ferramentas: "Kit parcial",  veiculo_eletrico: 0, tipos_servico: "instalacao,vistoria",   cartao_cnpj_path: null, politica_precos_path: null, site_url: null, instagram_url: null, linkedin_url: null, notes: null, active: 1 },
  { id: 3, name: "DataCenter Maint",   contact_name: "Cláudio Mendes",  email: "claudio@dcmaint.com.br",  phone: "(41) 97000-9012", document: "55.123.456/0001-77", city: "Curitiba",     state: "PR", endereco: "Rua XV de Novembro, 200", estados_atuacao: "PR,SC,RS",  obs_regiao: null, equipe_disponivel: "2 técnicos",  tem_engenheiro: 0, nr10: 0, nr35: 0, ferramentas: "Kit básico",   veiculo_eletrico: 0, tipos_servico: "manutencao",            cartao_cnpj_path: null, politica_precos_path: null, site_url: null, instagram_url: null, linkedin_url: null, notes: "Sul do país", active: 1 },
];

const resources = [
  { id: 1, name: "Sala de Testes",          type: "sala",    identifier: "SALA-01", description: "Bancada com equipamentos para diagnóstico" },
  { id: 2, name: "Van de Serviço SP-01",    type: "veiculo", identifier: "ABC-1234", description: "Van equipada para atendimento externo" },
  { id: 3, name: "Kit Ferramentas Rede",    type: "equip",   identifier: "KIT-NET", description: "Crimpadeira, testador, fusão de fibra" },
];

const reservations = [
  { id: 1, resource_id: 2, resource_name: "Van de Serviço SP-01", starts_at: "2026-06-06T08:00:00Z", ends_at: "2026-06-06T17:00:00Z", notes: "Atendimento TechSpace Coworking", user_nome: "Ana Lima" },
  { id: 2, resource_id: 1, resource_name: "Sala de Testes",       starts_at: "2026-06-06T14:00:00Z", ends_at: "2026-06-06T16:00:00Z", notes: "Diagnóstico FlowEdge Pro",      user_nome: "Demo Admin" },
];

const etapas = [
  { id: 1, slug: "aberto",             label: "Aberto",              ordem: 1, cor: "#3B82F6", ativa: 1, total_atividades: 0 },
  { id: 2, slug: "em_diagnostico",     label: "Em Diagnóstico",      ordem: 2, cor: "#8B5CF6", ativa: 1, total_atividades: 3 },
  { id: 3, slug: "aguardando_peca",    label: "Aguardando Peça",     ordem: 3, cor: "#F59E0B", ativa: 1, total_atividades: 2 },
  { id: 4, slug: "em_reparo",          label: "Em Reparo",           ordem: 4, cor: "#F97316", ativa: 1, total_atividades: 3 },
  { id: 5, slug: "resolvido",          label: "Resolvido",           ordem: 5, cor: "#10B981", ativa: 1, total_atividades: 2 },
  { id: 6, slug: "fechado",            label: "Fechado",             ordem: 6, cor: "#94A3B8", ativa: 1, total_atividades: 0 },
];

const atividadesPorEtapa: Record<string, unknown[]> = {
  em_diagnostico: [
    { id: 101, etapa_id: 2, ordem: 1, label: "Verificar conectividade de rede", tipo: "checkbox", config: null, obrigatoria: 1, ativa: 1 },
    { id: 102, etapa_id: 2, ordem: 2, label: "Realizar diagnóstico remoto",     tipo: "checkbox", config: null, obrigatoria: 1, ativa: 1 },
    { id: 103, etapa_id: 2, ordem: 3, label: "Documentar falha identificada",   tipo: "textarea", config: null, obrigatoria: 1, ativa: 1 },
  ],
  aguardando_peca: [
    { id: 201, etapa_id: 3, ordem: 1, label: "Solicitar peça de reposição",     tipo: "checkbox", config: null, obrigatoria: 1, ativa: 1 },
    { id: 202, etapa_id: 3, ordem: 2, label: "Confirmar disponibilidade",        tipo: "checkbox", config: null, obrigatoria: 0, ativa: 1 },
  ],
  em_reparo: [
    { id: 301, etapa_id: 4, ordem: 1, label: "Substituir componente defeituoso", tipo: "checkbox", config: null, obrigatoria: 1, ativa: 1 },
    { id: 302, etapa_id: 4, ordem: 2, label: "Realizar teste funcional",          tipo: "checkbox", config: null, obrigatoria: 1, ativa: 1 },
    { id: 303, etapa_id: 4, ordem: 3, label: "Registrar resultado do teste",      tipo: "textarea", config: null, obrigatoria: 0, ativa: 1 },
  ],
  resolvido: [
    { id: 401, etapa_id: 5, ordem: 1, label: "Enviar relatório de atendimento",  tipo: "checkbox", config: null, obrigatoria: 1, ativa: 1 },
    { id: 402, etapa_id: 5, ordem: 2, label: "Solicitar avaliação NPS",           tipo: "checkbox", config: null, obrigatoria: 0, ativa: 1 },
  ],
};

const mockTickets = [
  {
    id: 1, public_code: "TKT-0001", stage: "aberto",          priority: "alta",
    source: "email", assignee_id: null, assignee_nome: null,
    customer_name: "TechSpace Coworking",    customer_document: "11.222.333/0001-44",
    customer_email: "infra@techspace.com.br", customer_phone: "(11) 98765-4321",
    customer_address: "Av. Faria Lima, 3477, São Paulo, SP",
    purchase_date: "2026-04-10", invoice_number: "NF-2026-0045", charger_id: "HOS-FE-0023",
    product_pn: "HOS-FE-001", product_description: "FlowEdge Mini",
    install_address: "Av. Faria Lima, 3477, São Paulo, SP",
    problem_type: "sem_comunicacao", problem_description: "Gateway offline há 48h. Não responde ao ping.",
    em_garantia: true, closed_at: null, created_at: "2026-06-03T09:00:00Z",
    ativ_total: 0, ativ_concluidas: 0,
  },
  {
    id: 2, public_code: "TKT-0002", stage: "em_diagnostico",  priority: "media",
    source: "portal", assignee_id: 1, assignee_nome: "Demo Admin",
    customer_name: "Grupo Nórdico Facilities", customer_document: "22.333.444/0001-55",
    customer_email: "compras@gruponordico.com.br", customer_phone: "(11) 3222-9900",
    customer_address: "Rua do Comércio, 100, Rio de Janeiro, RJ",
    purchase_date: "2026-03-22", invoice_number: "NF-2026-0031", charger_id: "HOS-NSE-0008",
    product_pn: "HOS-NSE-004", product_description: "NexSense Env",
    install_address: "Rua do Comércio, 100 — Sala 302, Rio de Janeiro, RJ",
    problem_type: "leitura_incorreta", problem_description: "Sensor CO₂ com leitura inconsistente. Exibindo valores acima de 4000ppm sem causa aparente.",
    em_garantia: true, closed_at: null, created_at: "2026-06-01T14:30:00Z",
    ativ_total: 3, ativ_concluidas: 1,
  },
  {
    id: 3, public_code: "TKT-0003", stage: "aguardando_peca", priority: "alta",
    source: "telefone", assignee_id: 3, assignee_nome: "Ana Lima",
    customer_name: "Frota Express Logística", customer_document: "33.444.555/0001-66",
    customer_email: "frota@frotaexpress.com.br", customer_phone: "(11) 4002-8922",
    customer_address: "Rodovia Anhanguera, km 68, Campinas, SP",
    purchase_date: "2026-02-14", invoice_number: "NF-2026-0019", charger_id: "HOS-FEP-0012",
    product_pn: "HOS-FEP-002", product_description: "FlowEdge Pro",
    install_address: "Galpão Logístico — Bloco C, Campinas, SP",
    problem_type: "hardware", problem_description: "Porta SFP+ não reconhece transceptor. Indicador de link apagado.",
    em_garantia: false, closed_at: null, created_at: "2026-05-29T10:00:00Z",
    ativ_total: 2, ativ_concluidas: 2,
  },
  {
    id: 4, public_code: "TKT-0004", stage: "em_reparo",       priority: "media",
    source: "portal", assignee_id: 1, assignee_nome: "Demo Admin",
    customer_name: "Hotel Grand Ville",       customer_document: "44.555.666/0001-77",
    customer_email: "manutencao@grandville.com.br", customer_phone: "(11) 3555-2200",
    customer_address: "Av. Beira Mar, 1200, Florianópolis, SC",
    purchase_date: "2026-01-05", invoice_number: "NF-2026-0005", charger_id: "HOS-HP24-0003",
    product_pn: "HOS-HP24-007", product_description: "HubPanel 24",
    install_address: "Hall de Entrada, Hotel Grand Ville, Florianópolis, SC",
    problem_type: "display", problem_description: "Display touchscreen apagado após queda de energia. Painel não responde.",
    em_garantia: true, closed_at: null, created_at: "2026-05-25T11:00:00Z",
    ativ_total: 3, ativ_concluidas: 1,
  },
  {
    id: 5, public_code: "TKT-0005", stage: "resolvido",        priority: "baixa",
    source: "email", assignee_id: 1, assignee_nome: "Demo Admin",
    customer_name: "Clínica Saúde Total",     customer_document: "55.666.777/0001-88",
    customer_email: "clinica@saudetotal.com.br", customer_phone: "(11) 2933-4455",
    customer_address: "Rua das Acácias, 200, São Paulo, SP",
    purchase_date: "2026-04-20", invoice_number: "NF-2026-0040", charger_id: "HOS-AP6-0015",
    product_pn: "HOS-AP6-006", product_description: "GridAP X6",
    install_address: "Recepção Principal, Clínica Saúde Total, São Paulo, SP",
    problem_type: "conectividade", problem_description: "Queda intermitente de sinal Wi-Fi 6E. Resolvido com atualização de firmware.",
    em_garantia: true, closed_at: "2026-06-02T16:30:00Z", created_at: "2026-05-28T08:45:00Z",
    ativ_total: 2, ativ_concluidas: 2,
  },
];

const ticketEvents: Record<number, unknown[]> = {
  1: [
    { id: 1, event_type: "criado",   content: "Chamado aberto via e-mail.",              user_id: null, user_nome: null,       created_at: "2026-06-03T09:00:00Z", metadata: null },
    { id: 2, event_type: "sistema",  content: "Aguardando atribuição de responsável.",    user_id: null, user_nome: "Sistema",  created_at: "2026-06-03T09:01:00Z", metadata: null },
  ],
  2: [
    { id: 3, event_type: "criado",   content: "Chamado aberto via portal.",               user_id: null, user_nome: null,       created_at: "2026-06-01T14:30:00Z", metadata: null },
    { id: 4, event_type: "comentario",content: "Sensor CO₂ com leitura acima de 4000ppm. Suspeita de falha no módulo de medição.", user_id: 1, user_nome: "Demo Admin", created_at: "2026-06-01T15:10:00Z", metadata: null },
    { id: 5, event_type: "etapa",    content: "Etapa avançada para Em Diagnóstico.",     user_id: 1, user_nome: "Demo Admin", created_at: "2026-06-02T09:00:00Z", metadata: { tipo: "avanco", nivel: "normal" } },
  ],
  3: [
    { id: 6, event_type: "criado",   content: "Chamado aberto via telefone.",             user_id: null, user_nome: null,       created_at: "2026-05-29T10:00:00Z", metadata: null },
    { id: 7, event_type: "comentario",content: "Porta SFP+ diagnosticada com defeito físico. Necessária substituição do módulo SPC-SFP-10G.", user_id: 3, user_nome: "Ana Lima", created_at: "2026-05-30T11:00:00Z", metadata: null },
    { id: 8, event_type: "etapa",    content: "Etapa avançada para Aguardando Peça.",    user_id: 3, user_nome: "Ana Lima",  created_at: "2026-05-30T11:30:00Z", metadata: null },
  ],
  4: [
    { id: 9,  event_type: "criado",  content: "Chamado aberto via portal.",               user_id: null, user_nome: null,       created_at: "2026-05-25T11:00:00Z", metadata: null },
    { id: 10, event_type: "etapa",   content: "Etapa avançada para Em Reparo.",           user_id: 1, user_nome: "Demo Admin", created_at: "2026-05-26T09:30:00Z", metadata: null },
  ],
  5: [
    { id: 11, event_type: "criado",  content: "Chamado aberto via e-mail.",               user_id: null, user_nome: null,       created_at: "2026-05-28T08:45:00Z", metadata: null },
    { id: 12, event_type: "comentario",content: "Firmware atualizado para v4.2.1. Sinal estabilizado.", user_id: 1, user_nome: "Demo Admin", created_at: "2026-05-29T10:00:00Z", metadata: null },
    { id: 13, event_type: "etapa",   content: "Chamado resolvido.",                       user_id: 1, user_nome: "Demo Admin", created_at: "2026-06-02T16:30:00Z", metadata: null },
  ],
};

const ticketActivities: Record<number, unknown[]> = {
  2: [
    { id: 1001, ordem: 1, label: "Verificar conectividade de rede", tipo: "checkbox", config: null, obrigatoria: true, concluida: true,  resposta: { valor: true },           concluido_por: 1, concluido_em: "2026-06-02T09:30:00Z" },
    { id: 1002, ordem: 2, label: "Realizar diagnóstico remoto",     tipo: "checkbox", config: null, obrigatoria: true, concluida: false, resposta: null,                       concluido_por: null, concluido_em: null },
    { id: 1003, ordem: 3, label: "Documentar falha identificada",   tipo: "textarea", config: null, obrigatoria: true, concluida: false, resposta: null,                       concluido_por: null, concluido_em: null },
  ],
  3: [
    { id: 2001, ordem: 1, label: "Solicitar peça de reposição",     tipo: "checkbox", config: null, obrigatoria: true, concluida: true,  resposta: { valor: true },           concluido_por: 3, concluido_em: "2026-05-30T12:00:00Z" },
    { id: 2002, ordem: 2, label: "Confirmar disponibilidade",        tipo: "checkbox", config: null, obrigatoria: false, concluida: true, resposta: { valor: true },           concluido_por: 3, concluido_em: "2026-05-31T09:00:00Z" },
  ],
};


// ── Handlers ──────────────────────────────────────────────────────────────────

export const suporteHandlers = [

  // ── Reports / Dashboard ──────────────────────────────────────────────────
  http.get("/api/suporte/reports", () => {
    return HttpResponse.json({
      ok: true,
      kpis: { total_abertos: 4, sem_responsavel: 1, total_fechados: 1, nps_medio: 8.4 },
      por_etapa: [
        { stage: "aberto",          total: 1 },
        { stage: "em_diagnostico",  total: 1 },
        { stage: "aguardando_peca", total: 1 },
        { stage: "em_reparo",       total: 1 },
        { stage: "resolvido",       total: 1 },
      ],
      custo_total: { custo_pecas: 420, custo_despesas: 150, custo_parceiros: 800 },
    });
  }),

  // ── Tickets ──────────────────────────────────────────────────────────────
  http.get("/api/suporte/tickets", () => {
    return HttpResponse.json({ ok: true, tickets: mockTickets });
  }),

  http.get("/api/suporte/tickets/:id", ({ params }) => {
    const ticket = mockTickets.find(t => t.id === Number(params.id));
    if (!ticket) return HttpResponse.json({ ok: false }, { status: 404 });
    const id = ticket.id;
    return HttpResponse.json({
      ok: true,
      ticket,
      events:       ticketEvents[id]      ?? [],
      parts:        id === 3 ? [{ id: 1, pn: "SPC-SFP-10G", part_description: "Módulo SFP+ 10G Monomodo", quantity: 1, unit_price: 420 }] : [],
      expenses:     id === 4 ? [{ id: 1, category: "deslocamento", description: "Viagem Florianópolis", amount: 450, status: "pendente" }] : [],
      partnerCosts: id === 3 ? [{ id: 1, partner_name: "TecInstal SP", description: "Mão de obra substituição SFP", amount: 380, status: "aprovado" }] : [],
      attachments:  [],
      activeSession: null,
    });
  }),

  http.post("/api/suporte/tickets", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), public_code: `TKT-${String(Date.now()).slice(-4)}`, ...body });
  }),

  http.post("/api/suporte/tickets/publico", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), public_code: `TKT-${String(Date.now()).slice(-4)}`, ...body });
  }),

  http.put("/api/suporte/tickets/:id",   async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, ...b }); }),
  http.patch("/api/suporte/tickets/:id", async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, ...b }); }),

  // Avançar etapa — pendentes sempre array (crash guard)
  http.post("/api/suporte/tickets/:id/avancar-etapa", () => {
    return HttpResponse.json({ ok: true, pendentes: [] });
  }),

  // Eventos / timeline
  http.post("/api/suporte/tickets/:id/events", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  // Sessões de atendimento
  http.post("/api/suporte/tickets/:id/sessions/start", () => HttpResponse.json({ ok: true, id: Date.now() })),
  http.post("/api/suporte/tickets/:id/sessions/stop",  () => HttpResponse.json({ ok: true })),

  // Peças usadas no chamado
  http.post("/api/suporte/tickets/:id/parts", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  // Despesas
  http.post  ("/api/suporte/tickets/:id/expenses",        async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, id: Date.now(), ...b }); }),
  http.patch ("/api/suporte/tickets/:id/expenses/:itemId",async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, ...b }); }),

  // Custos de parceiro
  http.post  ("/api/suporte/tickets/:id/partner-costs",        async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, id: Date.now(), ...b }); }),
  http.patch ("/api/suporte/tickets/:id/partner-costs/:itemId",async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, ...b }); }),

  // Garantia
  http.patch("/api/suporte/tickets/:id/garantia", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  // Atividades por chamado
  http.get("/api/suporte/tickets/:id/atividades", ({ params }) => {
    return HttpResponse.json({ ok: true, atividades: ticketActivities[Number(params.id)] ?? [] });
  }),

  http.post("/api/suporte/tickets/:id/atividades/:atividadeId/responder", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.post("/api/suporte/tickets/:id/atividades/:atividadeId/upload", async () => {
    return HttpResponse.json({ ok: true, arquivos: [] });
  }),

  // Solicitação de peça extra
  http.post("/api/suporte/tickets/:id/spare-part-requests", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...b });
  }),

  // Orçamento — orcamento nunca null (crash guard)
  http.get("/api/suporte/tickets/:id/orcamento", () => {
    return HttpResponse.json({ ok: true, orcamento: { itens: [], frete: 0, observacoes: "" } });
  }),

  http.post("/api/suporte/tickets/:id/orcamento", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.post("/api/suporte/tickets/:id/orcamento/submeter", () => HttpResponse.json({ ok: true })),

  http.post("/api/suporte/orcamentos/:id/aprovar", () => HttpResponse.json({ ok: true })),
  http.post("/api/suporte/orcamentos/:id/recusar", () => HttpResponse.json({ ok: true })),

  // Anexos
  http.get("/api/suporte/attachments/:id", () => {
    return new HttpResponse(new Blob(["mock-file"], { type: "application/octet-stream" }), {
      headers: { "Content-Type": "application/octet-stream" },
    });
  }),

  // ── Kanban ───────────────────────────────────────────────────────────────
  http.get("/api/suporte/kanban", () => {
    const colunas = etapas.slice(0, 5).map(e => ({
      stage: e.slug, label: e.label, cor: e.cor,
      tickets: mockTickets.filter(t => t.stage === e.slug),
    }));
    return HttpResponse.json({ ok: true, colunas });
  }),

  // ── Staff ─────────────────────────────────────────────────────────────────
  http.get("/api/suporte/staff", () => HttpResponse.json({ ok: true, staff })),

  // ── Spare Parts ───────────────────────────────────────────────────────────
  http.get("/api/suporte/spare-parts", () => HttpResponse.json({ ok: true, parts: spareParts })),

  http.get("/api/suporte/spare-parts/ultima-sync", () => {
    return HttpResponse.json({ ok: true, ultima_sync: "2026-06-01T08:00:00Z" });
  }),

  http.get("/api/suporte/spare-parts/sap-search", ({ request }) => {
    const pn = new URL(request.url).searchParams.get("pn") ?? "";
    const found = spareParts.find(p => p.pn.toLowerCase().includes(pn.toLowerCase()));
    if (found) return HttpResponse.json({ ok: true, description: found.description, cost_price: found.cost_price });
    return HttpResponse.json({ ok: true, description: null, cost_price: null });
  }),

  http.post  ("/api/suporte/spare-parts",     async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, id: Date.now(), ...b }); }),
  http.patch ("/api/suporte/spare-parts/:id", async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, ...b }); }),
  http.delete("/api/suporte/spare-parts/:id", () => HttpResponse.json({ ok: true })),

  http.post("/api/suporte/spare-parts/sincronizar-sap", () => {
    return HttpResponse.json({ ok: true, atualizadas: spareParts.length, erros: 0 });
  }),

  // ── Parceiros / Partners ──────────────────────────────────────────────────
  http.get("/api/suporte/partners",     () => HttpResponse.json({ ok: true, partners })),
  http.get("/api/suporte/parceiros",    () => HttpResponse.json({ ok: true, parceiros: partners })),
  http.post  ("/api/suporte/partners",     async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, id: Date.now(), ...b }); }),
  http.patch ("/api/suporte/partners/:id", async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, ...b }); }),
  http.delete("/api/suporte/partners/:id", () => HttpResponse.json({ ok: true })),

  // ── Recursos / Reservas ───────────────────────────────────────────────────
  http.get("/api/suporte/resources",    () => HttpResponse.json({ ok: true, resources })),
  http.get("/api/suporte/recursos",     () => HttpResponse.json({ ok: true, recursos: resources })),
  http.get("/api/suporte/reservations", () => HttpResponse.json({ ok: true, reservations })),
  http.post  ("/api/suporte/resources",        async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, id: Date.now(), ...b }); }),
  http.delete("/api/suporte/resources/:id",    () => HttpResponse.json({ ok: true })),
  http.post  ("/api/suporte/reservations",     async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, id: Date.now(), ...b }); }),
  http.delete("/api/suporte/reservations/:id", () => HttpResponse.json({ ok: true })),

  // ── Etapas / Atividades template ──────────────────────────────────────────
  http.get("/api/suporte/etapas", () => HttpResponse.json({ ok: true, etapas })),

  http.post("/api/suporte/etapas", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...b });
  }),

  http.patch("/api/suporte/etapas/:id", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.get("/api/suporte/etapas/:slug/atividades", ({ params }) => {
    return HttpResponse.json({ ok: true, atividades: atividadesPorEtapa[params.slug as string] ?? [] });
  }),

  http.post("/api/suporte/etapas/:slug/atividades", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...b });
  }),

  http.patch ("/api/suporte/atividades-template/:id", async ({ request }) => { const b = await request.json() as Record<string, unknown>; return HttpResponse.json({ ok: true, ...b }); }),
  http.delete("/api/suporte/atividades-template/:id", () => HttpResponse.json({ ok: true })),

  // ── Atividades (rota antiga) ───────────────────────────────────────────────
  http.get("/api/suporte/atividades", () => HttpResponse.json({ ok: true, atividades: [] })),

  // ── Relatórios ────────────────────────────────────────────────────────────
  http.get("/api/suporte/relatorios", () => HttpResponse.json({ ok: true, relatorios: [] })),

  // ── Configuração ──────────────────────────────────────────────────────────
  http.get("/api/suporte/config/:key", ({ params }) => {
    return HttpResponse.json({ ok: true, valor: params.key === "suporte_nps_survey_id" ? 1 : null });
  }),

  http.put("/api/suporte/config/:key", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

];
