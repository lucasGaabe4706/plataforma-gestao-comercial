import { http, HttpResponse } from "msw";

// ── Dados base ────────────────────────────────────────────────────────────────

const mockTemplates = [
  {
    id: 1, nome: "Pesquisa Pós-Atendimento", descricao: "Avalie o atendimento técnico recebido.",
    criado_em: "2026-04-01T10:00:00Z",
    total_enviado: 18, total_respondido: 14, total_visualizado: 16, taxa_resposta: 77.8,
  },
  {
    id: 2, nome: "NPS Trimestral", descricao: "Como está sua experiência com a HubOS este trimestre?",
    criado_em: "2026-03-01T09:00:00Z",
    total_enviado: 35, total_respondido: 28, total_visualizado: 32, taxa_resposta: 80.0,
  },
  {
    id: 3, nome: "Avaliação de Onboarding", descricao: "Nos conte como foi seu primeiro mês com a plataforma.",
    criado_em: "2026-05-01T08:00:00Z",
    total_enviado: 12, total_respondido: 9, total_visualizado: 11, taxa_resposta: 75.0,
  },
];

const camposPorTemplate: Record<number, unknown[]> = {
  1: [
    { id: 1, template_id: 1, ordem: 1, tipo: "nps",      label: "Em uma escala de 0 a 10, como avalia nosso suporte técnico?", obrigatorio: 1, config: null,                              placeholder: null       },
    { id: 2, template_id: 1, ordem: 2, tipo: "rating",   label: "Avalie a rapidez do atendimento",                            obrigatorio: 1, config: JSON.stringify({ max: 5 }),        placeholder: null       },
    { id: 3, template_id: 1, ordem: 3, tipo: "textarea", label: "Deixe um comentário",                                        obrigatorio: 0, config: null,                              placeholder: "Opcional" },
  ],
  2: [
    { id: 4, template_id: 2, ordem: 1, tipo: "nps",    label: "Em uma escala de 0 a 10, recomendaria a HubOS a um colega?", obrigatorio: 1, config: null, placeholder: null },
    { id: 5, template_id: 2, ordem: 2, tipo: "simnao", label: "Você renovaria seu contrato?",                               obrigatorio: 0, config: null, placeholder: null },
  ],
  3: [
    { id: 6, template_id: 3, ordem: 1, tipo: "rating",   label: "Como foi o processo de instalação?",          obrigatorio: 1, config: JSON.stringify({ max: 5 }),                                             placeholder: null       },
    { id: 7, template_id: 3, ordem: 2, tipo: "select",   label: "Qual recurso você mais utilizou até agora?",  obrigatorio: 1, config: JSON.stringify({ opcoes: ["Dashboard","Suporte","Relatórios","Integrações"] }), placeholder: null },
    { id: 8, template_id: 3, ordem: 3, tipo: "textarea", label: "Sugestões de melhoria",                       obrigatorio: 0, config: null,                                                                    placeholder: "Opcional" },
  ],
};

const mockClientes = [
  { id_cliente: 1, nome: "TechSpace Coworking",       cpf_cnpj: "11.222.333/0001-44", telefone: "(11) 98765-4321", email: "infra@techspace.com.br"       },
  { id_cliente: 2, nome: "Grupo Nórdico Facilities",  cpf_cnpj: "22.333.444/0001-55", telefone: "(21) 3222-9900",  email: "compras@gruponordico.com.br"  },
  { id_cliente: 3, nome: "Frota Express Logística",   cpf_cnpj: "33.444.555/0001-66", telefone: "(11) 4002-8922",  email: "frota@frotaexpress.com.br"    },
  { id_cliente: 4, nome: "Hotel Grand Ville",          cpf_cnpj: "44.555.666/0001-77", telefone: "(11) 3555-2200",  email: "manutencao@grandville.com.br" },
  { id_cliente: 5, nome: "Clínica Saúde Total",        cpf_cnpj: "55.666.777/0001-88", telefone: "(11) 2933-4455",  email: "clinica@saudetotal.com.br"    },
  { id_cliente: 6, nome: "Construtora Novalux",        cpf_cnpj: "66.777.888/0001-99", telefone: "(19) 3301-7700",  email: "obras@novalux.com.br"         },
  { id_cliente: 7, nome: "IndTech Solutions",          cpf_cnpj: "77.888.999/0001-00", telefone: "(11) 5050-1234",  email: "ti@indtech.com.br"            },
];

const mockEnviosPorTemplate: Record<number, unknown[]> = {
  1: [
    { id: 101, slug: "env-101", status: "respondido", criado_em: "2026-05-28T09:00:00Z", visualizado_em: "2026-05-28T14:00:00Z", respondido_em: "2026-05-28T14:32:00Z", cliente_nome: "TechSpace Coworking",      cpf_cnpj: "11.222.333/0001-44", cliente_email: "infra@techspace.com.br"       },
    { id: 102, slug: "env-102", status: "respondido", criado_em: "2026-05-25T10:00:00Z", visualizado_em: "2026-05-25T11:00:00Z", respondido_em: "2026-05-25T11:45:00Z", cliente_nome: "Grupo Nórdico Facilities",  cpf_cnpj: "22.333.444/0001-55", cliente_email: "compras@gruponordico.com.br"  },
    { id: 103, slug: "env-103", status: "respondido", criado_em: "2026-05-22T08:30:00Z", visualizado_em: "2026-05-22T09:00:00Z", respondido_em: "2026-05-22T09:20:00Z", cliente_nome: "Clínica Saúde Total",       cpf_cnpj: "55.666.777/0001-88", cliente_email: "clinica@saudetotal.com.br"    },
    { id: 104, slug: "env-104", status: "visualizado", criado_em: "2026-06-01T09:00:00Z", visualizado_em: "2026-06-01T10:00:00Z", respondido_em: null,                   cliente_nome: "Frota Express Logística",   cpf_cnpj: "33.444.555/0001-66", cliente_email: "frota@frotaexpress.com.br"    },
    { id: 105, slug: "env-105", status: "pendente",   criado_em: "2026-06-03T08:00:00Z", visualizado_em: null,                   respondido_em: null,                   cliente_nome: "Hotel Grand Ville",          cpf_cnpj: "44.555.666/0001-77", cliente_email: "manutencao@grandville.com.br" },
    { id: 106, slug: "env-106", status: "pendente",   criado_em: "2026-06-03T09:00:00Z", visualizado_em: null,                   respondido_em: null,                   cliente_nome: "IndTech Solutions",          cpf_cnpj: "77.888.999/0001-00", cliente_email: "ti@indtech.com.br"            },
  ],
  2: [
    { id: 201, slug: "env-201", status: "respondido", criado_em: "2026-04-10T09:00:00Z", visualizado_em: "2026-04-10T10:00:00Z", respondido_em: "2026-04-10T10:25:00Z", cliente_nome: "TechSpace Coworking",      cpf_cnpj: "11.222.333/0001-44", cliente_email: "infra@techspace.com.br"    },
    { id: 202, slug: "env-202", status: "respondido", criado_em: "2026-04-10T09:00:00Z", visualizado_em: "2026-04-10T11:00:00Z", respondido_em: "2026-04-11T09:00:00Z", cliente_nome: "Construtora Novalux",      cpf_cnpj: "66.777.888/0001-99", cliente_email: "obras@novalux.com.br"      },
    { id: 203, slug: "env-203", status: "visualizado", criado_em: "2026-04-12T09:00:00Z", visualizado_em: "2026-04-13T08:00:00Z", respondido_em: null,                   cliente_nome: "IndTech Solutions",        cpf_cnpj: "77.888.999/0001-00", cliente_email: "ti@indtech.com.br"         },
    { id: 204, slug: "env-204", status: "pendente",   criado_em: "2026-04-15T10:00:00Z", visualizado_em: null,                   respondido_em: null,                   cliente_nome: "Hotel Grand Ville",         cpf_cnpj: "44.555.666/0001-77", cliente_email: "manutencao@grandville.com.br" },
  ],
  3: [
    { id: 301, slug: "env-301", status: "respondido", criado_em: "2026-05-10T09:00:00Z", visualizado_em: "2026-05-10T10:00:00Z", respondido_em: "2026-05-10T10:40:00Z", cliente_nome: "Frota Express Logística", cpf_cnpj: "33.444.555/0001-66", cliente_email: "frota@frotaexpress.com.br" },
    { id: 302, slug: "env-302", status: "respondido", criado_em: "2026-05-12T08:00:00Z", visualizado_em: "2026-05-12T09:00:00Z", respondido_em: "2026-05-12T09:30:00Z", cliente_nome: "Clínica Saúde Total",     cpf_cnpj: "55.666.777/0001-88", cliente_email: "clinica@saudetotal.com.br" },
    { id: 303, slug: "env-303", status: "pendente",   criado_em: "2026-06-02T10:00:00Z", visualizado_em: null,                   respondido_em: null,                   cliente_nome: "Construtora Novalux",     cpf_cnpj: "66.777.888/0001-99", cliente_email: "obras@novalux.com.br"     },
  ],
};

const respostasPorEnvio: Record<number, unknown[]> = {
  101: [
    { label: "Em uma escala de 0 a 10, como avalia nosso suporte técnico?", tipo: "nps",      valor: "9",                       ordem: 1 },
    { label: "Avalie a rapidez do atendimento",                             tipo: "rating",   valor: "5",                       ordem: 2 },
    { label: "Deixe um comentário",                                          tipo: "textarea", valor: "Atendimento excelente!",   ordem: 3 },
  ],
  102: [
    { label: "Em uma escala de 0 a 10, como avalia nosso suporte técnico?", tipo: "nps",      valor: "7",          ordem: 1 },
    { label: "Avalie a rapidez do atendimento",                             tipo: "rating",   valor: "4",          ordem: 2 },
    { label: "Deixe um comentário",                                          tipo: "textarea", valor: null,         ordem: 3 },
  ],
  201: [
    { label: "Em uma escala de 0 a 10, recomendaria a HubOS a um colega?", tipo: "nps",    valor: "9",   ordem: 1 },
    { label: "Você renovaria seu contrato?",                                tipo: "simnao", valor: "sim", ordem: 2 },
  ],
};

const analyticsPorTemplate: Record<number, unknown> = {
  1: {
    funil: { enviados: 18, visitas: 16, respondidos: 14, taxa_conclusao: 77.8, avg_tempo: 186 },
    por_campo: [
      { campo_id: 1, label: "Avaliação NPS", tipo: "nps", obrigatorio: true,
        distribuicao: [
          { valor: "6", count: 1 }, { valor: "7", count: 2 }, { valor: "8", count: 3 },
          { valor: "9", count: 5 }, { valor: "10", count: 3 },
        ],
      },
      { campo_id: 2, label: "Rapidez", tipo: "rating", obrigatorio: true,
        distribuicao: [
          { valor: "3", count: 1 }, { valor: "4", count: 4 }, { valor: "5", count: 9 },
        ],
      },
      { campo_id: 3, label: "Comentário", tipo: "textarea", obrigatorio: false, distribuicao: [] },
    ],
    campos_pulados: [
      { campo_id: 3, label: "Comentário", tipo: "textarea", pulados: 8, total_respostas: 6 },
    ],
  },
  2: {
    funil: { enviados: 35, visitas: 32, respondidos: 28, taxa_conclusao: 80.0, avg_tempo: 95 },
    por_campo: [
      { campo_id: 4, label: "Recomendação NPS", tipo: "nps", obrigatorio: true,
        distribuicao: [
          { valor: "5", count: 1 }, { valor: "7", count: 4 }, { valor: "8", count: 8 },
          { valor: "9", count: 10 }, { valor: "10", count: 5 },
        ],
      },
      { campo_id: 5, label: "Renovação", tipo: "simnao", obrigatorio: false,
        distribuicao: [{ valor: "sim", count: 22 }, { valor: "nao", count: 3 }],
      },
    ],
    campos_pulados: [
      { campo_id: 5, label: "Renovação", tipo: "simnao", pulados: 3, total_respostas: 25 },
    ],
  },
  3: {
    funil: { enviados: 12, visitas: 11, respondidos: 9, taxa_conclusao: 75.0, avg_tempo: 240 },
    por_campo: [
      { campo_id: 6, label: "Instalação", tipo: "rating", obrigatorio: true,
        distribuicao: [
          { valor: "4", count: 2 }, { valor: "5", count: 7 },
        ],
      },
      { campo_id: 7, label: "Recurso mais usado", tipo: "select", obrigatorio: true,
        distribuicao: [
          { valor: "Dashboard", count: 3 }, { valor: "Suporte", count: 4 },
          { valor: "Relatórios", count: 1 }, { valor: "Integrações", count: 1 },
        ],
      },
      { campo_id: 8, label: "Sugestões", tipo: "textarea", obrigatorio: false, distribuicao: [] },
    ],
    campos_pulados: [
      { campo_id: 8, label: "Sugestões", tipo: "textarea", pulados: 7, total_respostas: 2 },
    ],
  },
};

// ── Handlers ──────────────────────────────────────────────────────────────────

export const sucessoHandlers = [

  // ── Templates ─────────────────────────────────────────────────────────────
  http.get("/api/sucesso/templates", () => {
    return HttpResponse.json({ ok: true, templates: mockTemplates });
  }),

  http.get("/api/sucesso/templates/:id/campos", ({ params }) => {
    const campos = camposPorTemplate[Number(params.id)] ?? [];
    return HttpResponse.json({ ok: true, campos });
  }),

  http.get("/api/sucesso/templates/:id", ({ params }) => {
    const t = mockTemplates.find(x => x.id === Number(params.id));
    if (!t) return HttpResponse.json({ ok: false }, { status: 404 });
    return HttpResponse.json({ ok: true, template: { ...t, campos: camposPorTemplate[t.id] ?? [] } });
  }),

  http.post("/api/sucesso/templates", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...b });
  }),

  http.patch("/api/sucesso/templates/:id", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.delete("/api/sucesso/templates/:id", () => HttpResponse.json({ ok: true })),

  // ── Campos ────────────────────────────────────────────────────────────────
  http.post("/api/sucesso/templates/:id/campos", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...b });
  }),

  http.post("/api/sucesso/templates/:id/campos/reordenar", async () => {
    return HttpResponse.json({ ok: true });
  }),

  http.patch("/api/sucesso/campos/:id", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...b });
  }),

  http.delete("/api/sucesso/campos/:id", () => HttpResponse.json({ ok: true })),

  // ── Clientes ──────────────────────────────────────────────────────────────
  http.get("/api/sucesso/clientes", ({ request }) => {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const page = Number(url.searchParams.get("page") ?? 1);
    const limit = Number(url.searchParams.get("limit") ?? 20);
    const filtered = q
      ? mockClientes.filter(c => c.nome.toLowerCase().includes(q) || c.cpf_cnpj.includes(q))
      : mockClientes;
    const start = (page - 1) * limit;
    return HttpResponse.json({ ok: true, clientes: filtered.slice(start, start + limit), total: filtered.length });
  }),

  http.post("/api/sucesso/clientes", async ({ request }) => {
    const b = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id_cliente: Date.now(), ...b });
  }),

  // ── Envios ────────────────────────────────────────────────────────────────
  http.post("/api/sucesso/envios", async () => {
    const slug = `env-${String(Date.now()).slice(-6)}`;
    return HttpResponse.json({ ok: true, slug });
  }),

  http.get("/api/sucesso/envios/:id/resposta", ({ params }) => {
    const respostas = respostasPorEnvio[Number(params.id)] ?? [];
    return HttpResponse.json({ ok: true, respostas_campos: respostas });
  }),

  // ── Dados / Analytics ─────────────────────────────────────────────────────
  http.get("/api/sucesso/dados", () => {
    return HttpResponse.json({ ok: true, templates: mockTemplates });
  }),

  http.get("/api/sucesso/dados/:id/analytics", ({ params }) => {
    const analytics = analyticsPorTemplate[Number(params.id)];
    if (!analytics) return HttpResponse.json({ ok: false }, { status: 404 });
    return HttpResponse.json({ ok: true, ...analytics as Record<string, unknown> });
  }),

  http.get("/api/sucesso/dados/:id", ({ params }) => {
    const t = mockTemplates.find(x => x.id === Number(params.id));
    if (!t) return HttpResponse.json({ ok: false }, { status: 404 });
    const id = Number(params.id);
    const envios = mockEnviosPorTemplate[id] ?? [];
    return HttpResponse.json({
      ok: true,
      template: { id: t.id, nome: t.nome, descricao: t.descricao },
      kpis: {
        total_enviado:    t.total_enviado,
        total_respondido: t.total_respondido,
        total_visualizado: t.total_visualizado,
        total_pendente:   t.total_enviado - t.total_respondido,
        taxa_resposta:    t.taxa_resposta,
        media_nps:        id === 1 ? 8.4  : id === 2 ? 8.1  : 9.0,
        media_avaliacao:  id === 1 ? 8.6  : id === 2 ? 8.3  : 9.2,
        pct_satisfacao:   id === 1 ? 85.7 : id === 2 ? 89.3 : 88.9,
      },
      envios,
    });
  }),

  // ── Formulário público ────────────────────────────────────────────────────
  http.get("/api/sucesso/formulario/:slug", ({ params }) => {
    const slug = String(params.slug);
    const idMap: Record<string, number> = {
      "pos-atendimento": 1, "nps-trimestral": 2, "onboarding": 3,
    };
    const envioId = parseInt(slug.replace("env-", ""), 10);
    let templateId = idMap[slug] ?? 1;
    if (!isNaN(envioId)) {
      if (envioId >= 100 && envioId < 200) templateId = 1;
      else if (envioId >= 200 && envioId < 300) templateId = 2;
      else templateId = 3;
    }
    const t = mockTemplates.find(x => x.id === templateId) ?? mockTemplates[0];
    return HttpResponse.json({
      ok: true,
      template_nome: t.nome,
      template_descricao: t.descricao,
      cliente_nome: "Cliente Demo",
      envio_id: envioId || 101,
      campos: camposPorTemplate[t.id] ?? [],
    });
  }),

  http.post("/api/sucesso/responder/:slug", async () => HttpResponse.json({ ok: true })),

  // ── NPS legacy ────────────────────────────────────────────────────────────
  http.get("/api/sucesso/nps", () => {
    return HttpResponse.json({ ok: true, nps: mockTemplates.map(t => ({ id: t.id, titulo: t.nome, slug: t.nome.toLowerCase().replace(/\s+/g, "-"), link: null })) });
  }),
];
