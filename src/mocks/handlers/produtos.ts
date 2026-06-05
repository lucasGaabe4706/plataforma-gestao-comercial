import { http, HttpResponse } from "msw";
import { mockProdutos } from "../data/produtos";

export const produtosHandlers = [
  // /api/produtos — serve tanto para Comercial (camelCase: Nome, PartNumber) quanto TI (snake_case: nome, part_number, ativo)
  http.get("/api/produtos", ({ request }) => {
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.toLowerCase() ?? "";
    const filtered = q
      ? mockProdutos.filter(
          (p) =>
            p.Nome.toLowerCase().includes(q) ||
            p.PartNumber.toLowerCase().includes(q) ||
            p.Descricao.toLowerCase().includes(q) ||
            p.Etiquetas.some((e) => e.toLowerCase().includes(q))
        )
      : mockProdutos;

    // Inclui aliases snake_case para TI/Produtos.tsx
    const enriched = filtered.map((p) => ({
      ...p,
      nome: p.Nome,
      part_number: p.PartNumber,
      preco_base: p.precoBase,
      imagem: p.Imagem,
      disponivel: p.estoque,
      ativo: true,
    }));
    return HttpResponse.json(enriched);
  }),

  // Toggle ativo (TI)
  http.put("/api/produtos/status/:id", async ({ request }) => {
    const body = await request.json() as { ativo?: boolean };
    return HttpResponse.json({ success: true, ativo: body?.ativo ?? true });
  }),

  // Produto por ID
  http.get("/api/produtos/:id", ({ params }) => {
    const product = mockProdutos.find((p) => p.id === Number(params.id));
    if (!product) return HttpResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    return HttpResponse.json(product);
  }),

  // Criar produto (TI)
  http.post("/api/produtos", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, id: Date.now(), ...body });
  }),

  // Atualizar produto
  http.put("/api/produtos/:id", async ({ params, request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ success: true, id: params.id, ...body });
  }),

  // Estoque (operações)
  http.get("/api/estoque", () => {
    return HttpResponse.json(
      mockProdutos.map((p) => ({
        id_produto: p.id,
        nome: p.Nome,
        part_number: p.PartNumber,
        disponivel: p.estoque,
        em_negociacao: p.emNegociacao,
        reservado: p.reservados,
        em_transito: p.emTransito,
        imagem: p.Imagem,
        atualizado_em: new Date().toISOString(),
      }))
    );
  }),

  http.get("/api/estoque/:id", ({ params }) => {
    const p = mockProdutos.find((p) => p.id === Number(params.id));
    if (!p) return HttpResponse.json({ error: "Não encontrado" }, { status: 404 });
    return HttpResponse.json({ id_produto: p.id, nome: p.Nome, disponivel: p.estoque });
  }),
];
