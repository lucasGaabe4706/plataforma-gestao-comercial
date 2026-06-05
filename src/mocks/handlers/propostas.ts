import { http, HttpResponse } from "msw";
import { mockPropostas, mockAprovacoes } from "../data/propostas";

let propostas = [...mockPropostas];

export const propostasHandlers = [
  // Listar propostas
  http.get("/api/propostas", ({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const filtered = status ? propostas.filter((p) => p.status === status) : propostas;
    return HttpResponse.json(filtered);
  }),

  // Criar proposta
  http.post("/api/propostas", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    const nova = {
      id: `PROP-2026-${String(propostas.length + 1).padStart(3, "0")}`,
      numero_proposta: `PROP-2026-${String(propostas.length + 1).padStart(3, "0")}`,
      dataCriacao: new Date().toISOString(),
      status: "ativa",
      status_aprovacao: null,
      motivo_rejeicao: null,
      aprovado_em: null,
      pdf_path: null,
      ...body,
    };
    propostas = [nova as typeof propostas[0], ...propostas];
    return HttpResponse.json({
      success: true,
      id_proposta: nova.id,
      numero_proposta: nova.numero_proposta,
      status: nova.status ?? "ativa",
      proposta: nova,
    }, { status: 201 });
  }),

  // Propostas aguardando aprovação
  http.get("/api/propostas/aguardando-aprovacao", () => {
    return HttpResponse.json(mockAprovacoes);
  }),

  // Aprovações de uma proposta
  http.get("/api/propostas/aprovacoes/:id", ({ params }) => {
    const apr = mockAprovacoes.find((a) => a.id_proposta === params.id || String(a.id_aprovacao) === params.id);
    if (!apr) return HttpResponse.json({ error: "Não encontrado" }, { status: 404 });
    return HttpResponse.json(apr);
  }),

  // Proposta por ID
  http.get("/api/propostas/:id", ({ params }) => {
    const prop = propostas.find((p) => p.id === params.id || p.numero_proposta === params.id);
    if (!prop) return HttpResponse.json({ error: "Proposta não encontrada" }, { status: 404 });
    return HttpResponse.json(prop);
  }),

  // Atualizar proposta
  http.put("/api/propostas/:id", async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>;
    propostas = propostas.map((p) => (p.id === params.id ? { ...p, ...body } : p));
    return HttpResponse.json({ success: true });
  }),

  // Upload/substituição de PDF (no-op no modo mock)
  http.post("/api/propostas/upload-pdf", () =>
    HttpResponse.json({ success: true, pdf_path: "/uploads/propostas/demo.pdf" })
  ),
  http.post("/api/propostas/replace-pdf", () =>
    HttpResponse.json({ success: true, pdf_path: "/uploads/propostas/demo.pdf" })
  ),

  // Aprovar proposta
  http.put("/api/propostas/:id/aprovar", async ({ params, request }) => {
    const body = await request.json() as { aprovado?: boolean; observacao?: string };
    const status = body?.aprovado !== false ? "aprovada" : "rejeitada";
    propostas = propostas.map((p) =>
      p.id === params.id
        ? { ...p, status: body?.aprovado !== false ? "para_faturar" : "recusada", status_aprovacao: status, aprovado_em: new Date().toISOString() }
        : p
    );
    return HttpResponse.json({ success: true, status });
  }),

  // Enviar para aprovação
  http.post("/api/propostas/:id/solicitar-aprovacao", () => {
    return HttpResponse.json({ success: true });
  }),

  // Propostas do vendedor por status
  http.get("/api/propostas/minhas/:id/status/:status", () => {
    return HttpResponse.json(propostas);
  }),

  // Excluir proposta (lixeira)
  http.delete("/api/propostas/:id", ({ params }) => {
    propostas = propostas.filter((p) => p.id !== params.id);
    return HttpResponse.json({ success: true });
  }),
];
