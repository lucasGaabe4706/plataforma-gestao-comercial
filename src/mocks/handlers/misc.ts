import { http, HttpResponse } from "msw";
import { mockProdutos } from "../data/produtos";

export const miscHandlers = [
  // Notificações
  http.get("/api/notificacoes", () => {
    return HttpResponse.json({ ok: true, notificacoes: [] });
  }),

  http.post("/api/notificacoes/lida/:id", () => {
    return HttpResponse.json({ ok: true });
  }),

  // Clientes por CPF/CNPJ — shape esperado por LocalClientLookup em Dados.tsx
  http.get("/api/clientes/documento/:doc", ({ params }) => {
    const doc = String(params.doc).replace(/\D/g, "");
    return HttpResponse.json({
      ok: true,
      found: true,
      cliente: {
        id_cliente: 1,
        cpf_cnpj: doc,
        cpf_cnpj_normalizado: doc,
        nome: "TechSpace Coworking Ltda.",
        email: "compras@techspace.com.br",
        telefone: "11987654321",
        cep: "01310-100",
        logradouro: "Av. Paulista",
        numero: "1000",
        bairro: "Bela Vista",
        cidade: "São Paulo",
        uf: "SP",
        complemento: "10º andar",
      },
    });
  }),

  // Orçamentos
  http.get("/api/orcamentos", () => {
    return HttpResponse.json({ orcamentos: [] });
  }),

  // Produtos disponíveis para orçamento — espera { ok, produtos: [...] }
  http.get("/api/orcamentos/produtos", () => {
    return HttpResponse.json({
      ok: true,
      produtos: mockProdutos.map((p) => ({
        id_produto: p.id,
        nome: p.Nome,
        part_number: p.PartNumber,
        descricao: p.Descricao,
        preco_base: p.precoBase,
        estoque: p.estoque,
        imagem: p.Imagem,
      })),
    });
  }),

  http.post("/api/orcamentos", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, id: Date.now(), numero_orcamento: `ORC-${Date.now()}`, ...body });
  }),

  // Pontos de empreendimento — GestaoEmpreendimentos espera { ok, pontos: [...] }
  http.get("/api/empreendimentos/pontos", () => {
    return HttpResponse.json({
      ok: true,
      pontos: [
        { id: 1, id_empreendimento: 1, empreendimento_nome: "Condomínio Verde Park", codigo_sap: "CPO-001", nome: "Vaga 01A", uf: "SP", cidade: "São Paulo", endereco: "Rua das Flores, 100", status_ponto: "em_operacao", concessionaria_energia: "Enel", descricao_equipamento: "Wallbox Pro 22kW", cpo_card_code: "C0001", cpo_nome: "Verde Park Adm", responsavel: "Demo Admin", id_vendedor: 1, vendedor_nome: "Demo Admin", assinatura_contrato: "2026-01-15", inicio_operacao: "2026-02-01", fim_operacao: null, valor_aluguel: 1400, status_carregador: "ativo", quantidade_carregadores: 1, valor_venda_carregador: 9800, pv: "PV-2026-001", data_faturamento: "2026-02-05", observacao: null, total_reservas: 42 },
        { id: 2, id_empreendimento: 1, empreendimento_nome: "Condomínio Verde Park", codigo_sap: "CPO-002", nome: "Vaga 01B", uf: "SP", cidade: "São Paulo", endereco: "Rua das Flores, 100", status_ponto: "em_operacao", concessionaria_energia: "Enel", descricao_equipamento: "Wallbox Pro 22kW", cpo_card_code: "C0001", cpo_nome: "Verde Park Adm", responsavel: "Demo Admin", id_vendedor: 1, vendedor_nome: "Demo Admin", assinatura_contrato: "2026-01-15", inicio_operacao: "2026-02-01", fim_operacao: null, valor_aluguel: 1400, status_carregador: "ativo", quantidade_carregadores: 1, valor_venda_carregador: 9800, pv: "PV-2026-002", data_faturamento: "2026-02-05", observacao: null, total_reservas: 38 },
        { id: 3, id_empreendimento: 2, empreendimento_nome: "Shopping Metrópolis", codigo_sap: "CPO-003", nome: "Estação DC Fast", uf: "SP", cidade: "Campinas", endereco: "Av. das Nações, 500", status_ponto: "em_elaboracao_projeto", concessionaria_energia: "CPFL", descricao_equipamento: "Eletroposto DC 60kW", cpo_card_code: "C0002", cpo_nome: "Metrópolis SA", responsavel: "Demo Vendedor", id_vendedor: 2, vendedor_nome: "Demo Vendedor", assinatura_contrato: "2026-03-10", inicio_operacao: null, fim_operacao: null, valor_aluguel: 2800, status_carregador: "pendente_compra", quantidade_carregadores: 1, valor_venda_carregador: 85000, pv: "PV-2026-003", data_faturamento: null, observacao: "Aguardando ligação de energia", total_reservas: 0 },
        { id: 4, id_empreendimento: 3, empreendimento_nome: "Hotel Grand Ville", codigo_sap: "CPO-004", nome: "Vaga VIP 01", uf: "SC", cidade: "Florianópolis", endereco: "Av. Beira Mar, 1200", status_ponto: "disponivel_para_venda", concessionaria_energia: "Celesc", descricao_equipamento: null, cpo_card_code: null, cpo_nome: null, responsavel: null, id_vendedor: null, vendedor_nome: null, assinatura_contrato: null, inicio_operacao: null, fim_operacao: null, valor_aluguel: null, status_carregador: null, quantidade_carregadores: null, valor_venda_carregador: null, pv: null, data_faturamento: null, observacao: null, total_reservas: 0 },
      ],
    });
  }),

  // Empreendimentos
  http.get("/api/empreendimentos", () => {
    return HttpResponse.json({
      ok: true,
      empreendimentos: [
        { id: 1, nome: "Condomínio Verde Park", cidade: "São Paulo", uf: "SP", total_pontos: 6, pontos_ativos: 3 },
        { id: 2, nome: "Shopping Metrópolis", cidade: "Campinas", uf: "SP", total_pontos: 10, pontos_ativos: 7 },
        { id: 3, nome: "Hotel Grand Ville", cidade: "Florianópolis", uf: "SC", total_pontos: 4, pontos_ativos: 4 },
      ],
    });
  }),

  http.get("/api/empreendimentos/:id", ({ params }) => {
    return HttpResponse.json({ ok: true, empreendimento: { id: params.id, nome: "Demo Empreendimento", pontos: [] } });
  }),

  // Pontos / reservas
  http.get("/api/pontos", () => {
    return HttpResponse.json({ ok: true, pontos: [] });
  }),

  http.post("/api/pontos", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...body });
  }),

  // Faturamento (backoffice)
  http.get("/api/faturamento", () => {
    return HttpResponse.json({ ok: true, notas: [] });
  }),

  // Pedidos — retorna array direto (FaturamentoBackoffice.tsx: Array.isArray(data) ? data : data?.items ?? [])
  http.get("/api/faturamento/pedidos", () => {
    return HttpResponse.json([
      {
        id: 1, id_proposta: "PROP-2026-001",
        cliente: "Condomínio Verde Park", cnpj: "12.345.678/0001-90",
        modalidade: "pronta_entrega", total: 49300,
        status: "pendente_validacao", created_at: "2026-05-12T14:30:00Z",
        vendedor_nome: "Demo Admin", vendedor_foto: null,
        pagamento: "boleto_30_60", frete_pagador: "cliente",
      },
      {
        id: 2, id_proposta: "PROP-2026-003",
        cliente: "Frota Express Logística", cnpj: "98.765.432/0001-11",
        modalidade: "entrega_futura", total: 33000,
        status: "aprovado", created_at: "2026-05-20T14:00:00Z",
        vendedor_nome: "Demo Vendedor", vendedor_foto: null,
        pagamento: "boleto_30", frete_pagador: "lscompany",
      },
      {
        id: 3, id_proposta: "PROP-2026-005",
        cliente: "Clínica Saúde Total", cnpj: "55.123.456/0001-77",
        modalidade: "pronta_entrega", total: 6400,
        status: "enviado_sap", created_at: "2026-05-28T08:45:00Z",
        vendedor_nome: "Ana Lima", vendedor_foto: null,
        pagamento: "pix", frete_pagador: "cliente",
      },
    ]);
  }),

  // Detalhe do pedido
  http.get("/api/faturamento/pedidos/:id", ({ params }) => {
    const id = Number(params.id);
    const base = {
      1: { cliente: "Condomínio Verde Park", cnpj: "12.345.678/0001-90", id_proposta: "PROP-2026-001", total: 49300, status: "pendente_validacao", modalidade: "pronta_entrega", pagamento: "boleto_30_60", frete_pagador: "cliente", created_at: "2026-05-12T14:30:00Z" },
      2: { cliente: "Frota Express Logística", cnpj: "98.765.432/0001-11", id_proposta: "PROP-2026-003", total: 33000, status: "aprovado", modalidade: "entrega_futura", pagamento: "boleto_30", frete_pagador: "lscompany", created_at: "2026-05-20T14:00:00Z" },
      3: { cliente: "Clínica Saúde Total", cnpj: "55.123.456/0001-77", id_proposta: "PROP-2026-005", total: 6400, status: "enviado_sap", modalidade: "pronta_entrega", pagamento: "pix", frete_pagador: "cliente", created_at: "2026-05-28T08:45:00Z" },
    }[id] ?? { cliente: "Cliente Demo", cnpj: "00.000.000/0001-00", id_proposta: "PROP-0000", total: 0, status: "pendente_validacao", modalidade: "pronta_entrega", pagamento: "pix", frete_pagador: "cliente", created_at: new Date().toISOString() };

    return HttpResponse.json({
      id, ...base,
      vendedor_nome: "Demo Admin", vendedor_foto: null,
      email_vendedor: "admin@demo.com", telefone_vendedor: "(11) 99999-0001",
      contato: { nome: "Responsável Comercial", email: "comercial@cliente.com.br", telefone: "(11) 98888-0001" },
      financeiro: { email: "financeiro@cliente.com.br", telefone: "(11) 98888-0002" },
      possui_inscricao_estadual: true, inscricao_estadual: "123.456.789.000",
      observacoes: "Entrega no horário comercial.",
      triangular: false,
      entrega: { forma: "retira_escritorio", transportadora_nome: "", transportadora_cnpj: "" },
      endereco_cadastro: { cep: "01310-100", logradouro: "Av. Paulista", numero: "1578", bairro: "Bela Vista", cidade: "São Paulo", uf: "SP" },
      endereco_entrega: { nome: "", cep: "01310-100", logradouro: "Av. Paulista", numero: "1578", bairro: "Bela Vista", cidade: "São Paulo", uf: "SP" },
      // sap nunca null — componente acessa .mensagem sem guard
      sap: base.status === "enviado_sap"
        ? { docEntry: "1042", mensagem: "Pedido criado com sucesso no SAP.", last_try_at: new Date().toISOString() }
        : { docEntry: "", mensagem: "", last_try_at: null },
      pn: { status: "found", cardCode: "C0001", paymentMethods: [{ code: "BOL30", desc: "Boleto 30 dias", isDefault: true }], triangular: false },
      // itens: qtd + unit (não quantidade/valor_unitario)
      itens: [
        { partNumber: "HOS-AP6-006",  nome: "GridAP X6",     descricao: "Access Point Wi-Fi 6E", qtd: 4, unit: 4500,  total: 18000 },
        { partNumber: "HOS-GS8-005",  nome: "GridSwitch 8P", descricao: "Switch PoE Gerenciável", qtd: 3, unit: 3200,  total: 9600  },
        { partNumber: "HOS-FEP-002",  nome: "FlowEdge Pro",  descricao: "Gateway Industrial 5G",  qtd: 1, unit: 6800,  total: 6800  },
        { partNumber: "HOS-NSE-004",  nome: "NexSense Env",  descricao: "Sensor Ambiental Multi",  qtd: 12, unit: 890, total: 10680 },
        { partNumber: "HOS-NST-003",  nome: "NexSense T1",   descricao: "Sensor de Temperatura",   qtd: 9, unit: 480,  total: 4320  },
      ],
    });
  }),

  // Ações no pedido
  http.post("/api/faturamento/pedidos/:id/reprovar", () => HttpResponse.json({ ok: true })),
  http.post("/api/faturamento/pedidos/:id/enviar-sap", () => HttpResponse.json({ ok: true, DocEntry: 1099, DocNum: 1099 })),
  http.post("/api/faturamento/:id", () => HttpResponse.json({ ok: true })),

  // SAP helpers
  http.post("/api/sap/sync/clientes", () => HttpResponse.json({ ok: true, sincronizados: 3 })),
  http.get("/api/sap/salespersons", () => {
    return HttpResponse.json([
      { value: "SP001", label: "Demo Admin" },
      { value: "SP002", label: "Demo Vendedor" },
      { value: "SP003", label: "Ana Lima" },
    ]);
  }),

  // Organizacao (setores/cargos) — Setor precisa de total_cargos, total_usuarios, cargos[]
  http.get("/api/organizacao/setores", () => {
    return HttpResponse.json({
      ok: true,
      setores: [
        {
          id: 1, nome: "Comercial", descricao: "Equipe de vendas e propostas",
          total_cargos: 2, total_usuarios: 2,
          cargos: [
            { id: 1, id_setor: 1, nome: "Vendedor",          slug: "vendedor" },
            { id: 2, id_setor: 1, nome: "Gerente Comercial", slug: "gerente_comercial" },
          ],
        },
        {
          id: 2, nome: "Operações", descricao: "Logística, estoque e importações",
          total_cargos: 1, total_usuarios: 0,
          cargos: [
            { id: 3, id_setor: 2, nome: "Analista de Estoque", slug: "analista_estoque" },
          ],
        },
        {
          id: 3, nome: "Financeiro", descricao: "Faturamento e backoffice",
          total_cargos: 1, total_usuarios: 0,
          cargos: [
            { id: 4, id_setor: 3, nome: "Analista Financeiro", slug: "analista_financeiro" },
          ],
        },
        {
          id: 4, nome: "TI", descricao: "Tecnologia da informação e suporte",
          total_cargos: 1, total_usuarios: 1,
          cargos: [
            { id: 5, id_setor: 4, nome: "Administrador", slug: "admin" },
          ],
        },
      ],
    });
  }),

  http.get("/api/organizacao/setores/:id/permissoes", () => {
    return HttpResponse.json({
      ok: true,
      permissoes: [
        { module_key: "comercial",          title: "Comercial",               allowed: true,  can_edit: true,  can_approve: false },
        { module_key: "operacoes",          title: "Estoque e Logística",     allowed: false, can_edit: false, can_approve: false },
        { module_key: "dashboard_executivo",title: "Dashboard Executivo",     allowed: false, can_edit: false, can_approve: false },
        { module_key: "backoffice",         title: "Backoffice",              allowed: false, can_edit: false, can_approve: false },
        { module_key: "ti_suporte",         title: "TI & Suporte",            allowed: false, can_edit: false, can_approve: false },
        { module_key: "suporte",            title: "Central de Suporte",      allowed: true,  can_edit: false, can_approve: false },
        { module_key: "sucesso_cliente",    title: "Sucesso do Cliente",      allowed: false, can_edit: false, can_approve: false },
        { module_key: "supply_chain",       title: "Supply Chain",            allowed: false, can_edit: false, can_approve: false },
        { module_key: "empreendimentos",    title: "Gestão de Pontos",        allowed: false, can_edit: false, can_approve: false },
      ],
    });
  }),

  http.get("/api/organizacao/cargos/:id/permissoes", () => {
    return HttpResponse.json({ ok: true, permissoes: [] });
  }),

  http.put("/api/organizacao/setores/:id", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...body });
  }),

  http.put("/api/organizacao/cargos/:id", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...body });
  }),

  http.put("/api/organizacao/setores/:id/permissoes", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...body });
  }),

  http.put("/api/organizacao/cargos/:id/permissoes", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...body });
  }),

  http.delete("/api/organizacao/setores/:id", () => HttpResponse.json({ ok: true })),
  http.delete("/api/organizacao/cargos/:id",  () => HttpResponse.json({ ok: true })),

  http.post("/api/organizacao/setores", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...body });
  }),

  http.post("/api/organizacao/cargos", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...body });
  }),

  http.get("/api/organizacao/cargos", () => {
    return HttpResponse.json({
      ok: true,
      cargos: [
        { id: 1, id_setor: 1, nome: "Vendedor",           slug: "vendedor" },
        { id: 2, id_setor: 1, nome: "Gerente Comercial",  slug: "gerente_comercial" },
        { id: 3, id_setor: 2, nome: "Analista de Estoque",slug: "analista_estoque" },
        { id: 4, id_setor: 3, nome: "Analista Financeiro",slug: "analista_financeiro" },
        { id: 5, id_setor: 4, nome: "Administrador",      slug: "admin" },
      ],
    });
  }),

  // Sugestões — retorna array direto (Array.isArray(data) ? data : [])
  http.get("/api/sugestoes", () => {
    return HttpResponse.json([
      {
        id_sugestao: 1, tipo: "melhoria", titulo: "Exportar propostas em PDF diretamente da lista",
        descricao: "Seria muito útil poder gerar o PDF de uma proposta sem precisar abri-la. Um botão na linha da tabela já resolveria.",
        status: "em_analise", prioridade: "alta",
        criada_em: "2026-05-10T09:00:00Z", atualizada_em: "2026-05-15T14:00:00Z",
        id_user: 2, nome_usuario: "Demo Vendedor", email_usuario: "vendedor@demo.com", total_anexos: 0,
      },
      {
        id_sugestao: 2, tipo: "bug", titulo: "Filtro de status na área do vendedor não persiste ao recarregar",
        descricao: "Quando seleciono 'Em negociação' e recarrego a página, o filtro volta para 'Todos'. Deveria lembrar a última seleção.",
        status: "em_desenvolvimento", prioridade: "media",
        criada_em: "2026-05-18T11:30:00Z", atualizada_em: "2026-05-20T10:00:00Z",
        id_user: 3, nome_usuario: "Ana Lima", email_usuario: "ana@demo.com", total_anexos: 1,
      },
      {
        id_sugestao: 3, tipo: "melhoria", titulo: "Adicionar campo de observações no orçamento",
        descricao: "Precisamos de um campo livre no orçamento para incluir condições especiais negociadas com o cliente, como descontos por volume ou prazo de entrega diferenciado.",
        status: "nova", prioridade: "baixa",
        criada_em: "2026-05-28T16:45:00Z", atualizada_em: "2026-05-28T16:45:00Z",
        id_user: 1, nome_usuario: "Demo Admin", email_usuario: "admin@demo.com", total_anexos: 0,
      },
    ]);
  }),

  http.get("/api/sugestoes/:id", ({ params }) => {
    return HttpResponse.json({
      id_sugestao: Number(params.id), tipo: "melhoria",
      titulo: "Detalhe da sugestão", descricao: "Descrição completa aqui.",
      status: "nova", prioridade: "media",
      criada_em: "2026-05-28T16:45:00Z", atualizada_em: "2026-05-28T16:45:00Z",
      id_user: 1, nome_usuario: "Demo Admin", email_usuario: "admin@demo.com",
      total_anexos: 0, anexos: [],
    });
  }),

  http.patch("/api/sugestoes/:id/status", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...body });
  }),

  http.post("/api/sugestoes", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id_sugestao: Date.now(), ...body });
  }),

  // Sync monitor
  http.get("/api/sync/status", () => {
    return HttpResponse.json({ ok: true, status: "idle", last_run: new Date().toISOString() });
  }),

  http.get("/api/sync/logs", () => {
    return HttpResponse.json({ ok: true, logs: [] });
  }),

  // Chat
  http.get("/api/chat/conversas", () => {
    return HttpResponse.json({
      ok: true,
      conversas: [
        { outro_id: 2, outro_nome: "Demo Vendedor", ultima_mensagem: "Oi, tudo bem?", nao_lidas: 1 },
        { outro_id: 3, outro_nome: "Ana Lima",      ultima_mensagem: null,            nao_lidas: 0 },
      ],
    });
  }),

  http.get("/api/chat/mensagens/:userId", () => {
    return HttpResponse.json({ ok: true, mensagens: [] });
  }),

  http.post("/api/chat/mensagens", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, id: Date.now(), ...body });
  }),

  http.get("/api/chat/messages", () => {
    return HttpResponse.json({ ok: true, messages: [] });
  }),

  // Supply chain — todos os endpoints retornam dados mock básicos
  http.get("/api/supply/dashboard", () => {
    return HttpResponse.json({ ok: true, kpis: { forecast_accuracy: 87, stock_coverage: 42, pending_orders: 3 } });
  }),

  http.get("/api/supply/:path*", () => {
    return HttpResponse.json({ ok: true, data: [], items: [], rows: [] });
  }),

  http.post("/api/supply/:path*", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...body });
  }),

  // Dashboard operacional
  http.get("/api/dashboard/operacao", () => {
    return HttpResponse.json({
      ok: true,
      estoque_total: mockProdutos.reduce((a, p) => a + p.estoque, 0),
      em_transito: mockProdutos.reduce((a, p) => a + p.emTransito, 0),
      reservados: mockProdutos.reduce((a, p) => a + p.reservados, 0),
    });
  }),

  http.get("/api/dashboard/wallet", () => {
    return HttpResponse.json({ ok: true, total_aberto: 413800, propostas: 5 });
  }),

  http.get("/api/dashboard/faturamento", () => {
    return HttpResponse.json({ ok: true, faturado_mes: 183300, meta_mes: 300000 });
  }),

  // ── Ranking de vendedores ───────────────────────────────────────────────────
  http.get("/api/metas/ranking", () => {
    const ranking = [
      { id_vendedor: 3, nome: "Ana Lima",          cargo: "Vendedora",         foto: null, meta_receita: 50000,  realizado: 51000,  pipeline: 12000, pct: 102.0 },
      { id_vendedor: 4, nome: "Carlos Mendes",     cargo: "Gerente Comercial", foto: null, meta_receita: 80000,  realizado: 71200,  pipeline: 22000, pct: 89.0  },
      { id_vendedor: 2, nome: "Demo Vendedor",     cargo: "Vendedor",          foto: null, meta_receita: 60000,  realizado: 46800,  pipeline: 18500, pct: 78.0  },
      { id_vendedor: 5, nome: "Rafael Costa",      cargo: "Vendedor",          foto: null, meta_receita: 50000,  realizado: 32500,  pipeline: 9000,  pct: 65.0  },
      { id_vendedor: 6, nome: "Juliana Ferreira",  cargo: "Vendedora",         foto: null, meta_receita: 40000,  realizado: 17200,  pipeline: 5400,  pct: 43.0  },
      { id_vendedor: 1, nome: "Demo Admin",        cargo: "Administrador",     foto: null, meta_receita: 20000,  realizado: 5000,   pipeline: 1000,  pct: 25.0  },
    ];

    const meta_total      = ranking.reduce((s, r) => s + r.meta_receita, 0); // 300 000
    const realizado_total = ranking.reduce((s, r) => s + r.realizado,    0); // 223 700
    const pct             = Math.round((realizado_total / meta_total) * 1000) / 10; // 74.6

    return HttpResponse.json({
      ok: true,
      ranking,
      teison: { meta_total, realizado_total, pct },
    });
  }),

  http.post("/api/metas/sync", () => {
    return HttpResponse.json({ ok: true, sincronizados: 6 });
  }),

  // Notificações builder
  http.get("/api/notificacoes/templates", () => {
    return HttpResponse.json({ ok: true, templates: [] });
  }),

  http.post("/api/notificacoes/enviar", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, enviados: 1, ...body });
  }),
];
