import { http, HttpResponse } from "msw";
import { DEMO_USER, DEMO_TOKEN, ALL_MODULES_ALLOWED } from "../data/usuarios";

export const authHandlers = [
  // Login
  http.post("/api/auth/login", async ({ request }) => {
    const body = await request.json() as { email?: string; senha?: string };
    // Accept any credentials in demo mode
    const nome = body?.email?.split("@")[0] ?? "Demo";
    const user = { ...DEMO_USER, nome: nome.charAt(0).toUpperCase() + nome.slice(1) };
    return HttpResponse.json({ success: true, token: DEMO_TOKEN, user });
  }),

  // Me
  http.get("/api/auth/me", () => {
    return HttpResponse.json({ success: true, user: DEMO_USER });
  }),

  // Refresh
  http.post("/api/auth/refresh", () => {
    return HttpResponse.json({ success: true, token: DEMO_TOKEN });
  }),

  // Permissões por módulo
  http.get("/api/autorizacoes/usuarios/:id/modulos", () => {
    const modules = ALL_MODULES_ALLOWED.map((key) => ({ module_key: key, allowed: true }));
    return HttpResponse.json({ ok: true, modules });
  }),

  // Lista de módulos para TI/Autorizações
  http.get("/api/autorizacoes/modulos", () => {
    return HttpResponse.json({
      ok: true,
      modules: [
        { module_key: "comercial",          title: "Comercial",                  path: "/comercial",             total_com_acesso: 3 },
        { module_key: "operacoes",          title: "Estoque e Logística",        path: "/operacoes",             total_com_acesso: 1 },
        { module_key: "empreendimentos",    title: "Gestão de Pontos",           path: "/empreendimentos",       total_com_acesso: 1 },
        { module_key: "dashboard_executivo",title: "Dashboard Executivo",        path: "/executivo",             total_com_acesso: 1 },
        { module_key: "backoffice",         title: "Backoffice",                 path: "/backoffice/faturamento",total_com_acesso: 1 },
        { module_key: "ti_suporte",         title: "TI & Suporte",               path: "/ti",                    total_com_acesso: 1 },
        { module_key: "suporte",            title: "Central de Suporte",         path: "/suporte",               total_com_acesso: 2 },
        { module_key: "sucesso_cliente",    title: "Sucesso do Cliente",         path: "/sucesso",               total_com_acesso: 1 },
        { module_key: "supply_chain",       title: "Supply Chain Planning",      path: "/supply/dashboard",      total_com_acesso: 1 },
      ],
    });
  }),

  // Usuários com acesso por módulo
  http.get("/api/autorizacoes/modulos/:key/usuarios", () => {
    return HttpResponse.json({
      ok: true,
      users: [
        { id_user: 1, nome: "Demo Admin",    email: "admin@demo.com",    cargo: "admin",   allowed: true,  can_comment: true, can_edit: true,  can_approve: true },
        { id_user: 2, nome: "Demo Vendedor", email: "vendedor@demo.com", cargo: "vendedor",allowed: true,  can_comment: true, can_edit: false, can_approve: false },
        { id_user: 3, nome: "Ana Lima",      email: "ana@demo.com",      cargo: "vendedor",allowed: false, can_comment: false,can_edit: false, can_approve: false },
      ],
    });
  }),

  http.put("/api/autorizacoes/modulos/:key/usuarios", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>;
    return HttpResponse.json({ ok: true, ...body });
  }),

  // Autorizações gerais (TI)
  http.get("/api/autorizacoes/:id", () => {
    return HttpResponse.json({ ok: true, autorizacoes: [] });
  }),
];
