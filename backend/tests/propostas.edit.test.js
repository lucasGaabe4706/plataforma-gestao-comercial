import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the db module before importing the route
vi.mock("../db.js", () => ({
  default: {
    getConnection: vi.fn(),
    query: vi.fn(),
  },
}));

vi.mock("../socket.js", () => ({ getIO: () => null }));
vi.mock("../middleware/authenticate.js", () => ({ authenticate: (_req, _res, next) => next() }));
vi.mock("../routes/auth.js", () => ({ verifyToken: (_req, _res, next) => next() }));
vi.mock("../middleware/checkModulePermission.js", () => ({ checkModulePermission: () => (_req, _res, next) => next() }));
vi.mock("../utils/comprimirPdf.js", () => ({ comprimirPdfBuffer: vi.fn() }));

import {
  calcularTotalProposta,
  detectarReducaoPreco,
  validarStatusEditavel,
} from "../routes/propostas.js";

// ─── Testes de funções puras ───────────────────────────────────────────────

describe("calcularTotalProposta", () => {
  it("soma (qty × preco_aplicado) + frete corretamente", () => {
    const itens = [
      { quantidade: 2, preco_aplicado: 100 },
      { quantidade: 3, preco_aplicado: 200 },
    ];
    // 2*100 + 3*200 = 800; + frete 50 = 850
    expect(calcularTotalProposta(itens, 50)).toBe(850);
  });

  it("retorna apenas subtotal quando frete_valor é 0", () => {
    const itens = [{ quantidade: 1, preco_aplicado: 500 }];
    expect(calcularTotalProposta(itens, 0)).toBe(500);
  });
});

describe("detectarReducaoPreco", () => {
  it("retorna false quando nenhum item tem preço reduzido", () => {
    const itens = [
      { preco_base: 100, preco_aplicado: 100 },
      { preco_base: 200, preco_aplicado: 250 },
    ];
    expect(detectarReducaoPreco(itens)).toBe(false);
  });

  it("retorna true quando ao menos 1 item tem preço reduzido", () => {
    const itens = [
      { preco_base: 100, preco_aplicado: 100 },
      { preco_base: 200, preco_aplicado: 150 },
    ];
    expect(detectarReducaoPreco(itens)).toBe(true);
  });
});

describe("validarStatusEditavel", () => {
  it('retorna true para "em_negociacao"', () => {
    expect(validarStatusEditavel("em_negociacao")).toBe(true);
  });

  it('retorna true para "ativa"', () => {
    expect(validarStatusEditavel("ativa")).toBe(true);
  });

  it('retorna false para "para_faturar"', () => {
    expect(validarStatusEditavel("para_faturar")).toBe(false);
  });

  it('retorna false para "em_aprovacao"', () => {
    expect(validarStatusEditavel("em_aprovacao")).toBe(false);
  });
});

// ─── Testes de integração (mock DB) ───────────────────────────────────────

import db from "../db.js";
import express from "express";
import request from "supertest";

async function buildApp() {
  const { default: router } = await import("../routes/propostas.js");
  const app = express();
  app.use(express.json());
  // Inject fake user into req
  app.use((req, _res, next) => {
    req.user = { id_user: 1, cargo: "vendedor", nome: "Test Vendedor" };
    next();
  });
  app.use("/api/propostas", router);
  return app;
}

function makeItens(reducao = false) {
  return [
    {
      id_produto: 1,
      nome_produto: "Produto A",
      descricao: "Desc",
      part_number: "PN-001",
      quantidade: 2,
      preco_base: 500,
      preco_aplicado: reducao ? 400 : 500,
      prazo: "30 dias",
    },
  ];
}

describe("PUT /api/propostas/:id — integração", () => {
  let app;

  beforeEach(async () => {
    vi.clearAllMocks();
    app = await buildApp();
  });

  it("sem redução de preço: mantém status, salva itens", async () => {
    const mockConnection = {
      beginTransaction: vi.fn((cb) => cb(null)),
      query: vi.fn(),
      commit: vi.fn((cb) => cb(null)),
      rollback: vi.fn((cb) => cb && cb()),
      release: vi.fn(),
    };

    // Mock query calls in order:
    // 1. SELECT proposta  2. UPDATE propostas  3. DELETE itens  4. INSERT item
    let callCount = 0;
    mockConnection.query.mockImplementation((_sql, _params, cb) => {
      callCount++;
      if (callCount === 1) return cb(null, [{ id_proposta: 10, id_vendedor: 1, status: "em_negociacao", numero_proposta: "TS26001" }]);
      if (callCount === 2) return cb(null, { affectedRows: 1 }); // UPDATE
      if (callCount === 3) return cb(null, { affectedRows: 1 }); // DELETE
      if (callCount === 4) return cb(null, { insertId: 100 });   // INSERT item
      cb(null, []);
    });

    db.getConnection.mockImplementation((cb) => cb(null, mockConnection));

    const res = await request(app)
      .put("/api/propostas/10")
      .send({
        cliente: { nomeRazaoSocial: "Empresa X", cpfCnpj: "12345678000100" },
        condicoes: { pagamento: "30/60/90", frete_valor: 0 },
        itens: makeItens(false),
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBe("em_negociacao");
    expect(res.body.autorizacao_necessaria).toBe(false);
  });

  it("com redução de preço: muda para em_aprovacao e cria snapshot", async () => {
    const mockConnection = {
      beginTransaction: vi.fn((cb) => cb(null)),
      query: vi.fn(),
      commit: vi.fn((cb) => cb(null)),
      rollback: vi.fn((cb) => cb && cb()),
      release: vi.fn(),
    };

    let callCount = 0;
    mockConnection.query.mockImplementation((_sql, _params, cb) => {
      callCount++;
      if (callCount === 1) return cb(null, [{ id_proposta: 10, id_vendedor: 1, status: "em_negociacao", numero_proposta: "TS26001" }]);
      if (callCount === 2) return cb(null, { affectedRows: 1 }); // UPDATE propostas
      if (callCount === 3) return cb(null, { affectedRows: 1 }); // DELETE itens
      if (callCount === 4) return cb(null, { insertId: 100 });   // INSERT item
      if (callCount === 5) return cb(null, { insertId: 55 });    // INSERT proposta_aprovacoes
      if (callCount === 6) return cb(null, [{ id_item: 100, id_produto: 1, nome_produto: "Produto A", descricao: "Desc", quantidade: 2, preco_base: 500, preco_aplicado: 400, total_item: 800 }]); // SELECT itens salvos
      if (callCount === 7) return cb(null, { insertId: 200 });   // INSERT proposta_aprovacao_itens
      if (callCount === 8) return cb(null, [{ id_user: 2, nome: "Gestor", cargo: "gestor" }]); // SELECT aprovadores
      if (callCount === 9) return cb(null, { insertId: 300 });   // INSERT notificacao
      cb(null, []);
    });

    db.getConnection.mockImplementation((cb) => cb(null, mockConnection));

    const res = await request(app)
      .put("/api/propostas/10")
      .send({
        cliente: { nomeRazaoSocial: "Empresa X", cpfCnpj: "12345678000100" },
        condicoes: { pagamento: "30/60/90", frete_valor: 0 },
        itens: makeItens(true),
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBe("em_aprovacao");
    expect(res.body.autorizacao_necessaria).toBe(true);
    expect(res.body.id_aprovacao).toBe(55);
  });
});
