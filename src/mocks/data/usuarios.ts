export const mockUsuarios = [
  {
    id_user: 1,
    nome: "Demo Admin",
    email: "admin@demo.com",
    cargo: "admin",
    ativo: 1,
    foto: null,
    meta_receita: 500000,
    realizado: 413800,
    pipeline: 99750,
    pct: 82.8,
  },
  {
    id_user: 2,
    nome: "Demo Vendedor",
    email: "vendedor@demo.com",
    cargo: "vendedor",
    ativo: 1,
    foto: null,
    meta_receita: 300000,
    realizado: 189300,
    pipeline: 33000,
    pct: 63.1,
  },
  {
    id_user: 3,
    nome: "Ana Lima",
    email: "ana@demo.com",
    cargo: "vendedor",
    ativo: 1,
    foto: null,
    meta_receita: 300000,
    realizado: 224500,
    pipeline: 49300,
    pct: 74.8,
  },
];

export const DEMO_USER = {
  id_user: 1,
  nome: "Demo Admin",
  email: "admin@demo.com",
  cargo: "admin",
  foto: null,
};

export const DEMO_TOKEN = "mock-jwt-token-hubos-portfolio-2026";

export const ALL_MODULES_ALLOWED = [
  "comercial", "operacoes", "empreendimentos", "dashboard_executivo",
  "backoffice", "ti_suporte", "suporte", "sucesso_cliente", "supply_chain",
];
