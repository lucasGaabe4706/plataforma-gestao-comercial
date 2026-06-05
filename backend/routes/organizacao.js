import express from "express";
import { dbPromise } from "../db.js";
import { verifyToken } from "./auth.js";

const router = express.Router();

const AVAILABLE_MODULES = [
  { module_key: "comercial",           title: "Comercial" },
  { module_key: "operacoes",           title: "Estoque e Logística" },
  { module_key: "ti_suporte",          title: "TI & Suporte" },
  { module_key: "backoffice",          title: "Backoffice" },
  { module_key: "dashboard_executivo", title: "Dashboard Executivo" },
  { module_key: "empreendimentos",     title: "Gestão de Empreendimentos" },
  { module_key: "suporte",             title: "Central de Suporte" },
  { module_key: "sucesso_cliente",     title: "Sucesso do Cliente" },
];

// ─── SETORES ──────────────────────────────────────────────────────────────────

// GET /api/organizacao/setores — lista setores com seus cargos
router.get("/setores", verifyToken, async (req, res) => {
  try {
    const [setores] = await dbPromise.query(
      `SELECT s.id, s.nome, s.descricao,
              COUNT(c.id) AS total_cargos,
              COUNT(u.id_user) AS total_usuarios
       FROM setores s
       LEFT JOIN cargos c ON c.id_setor = s.id
       LEFT JOIN users u ON u.id_cargo = c.id AND u.ativo = 1
       GROUP BY s.id
       ORDER BY s.nome ASC`
    );

    const [cargos] = await dbPromise.query(
      `SELECT c.id, c.id_setor, c.nome, c.slug,
              COUNT(u.id_user) AS total_usuarios
       FROM cargos c
       LEFT JOIN users u ON u.id_cargo = c.id AND u.ativo = 1
       GROUP BY c.id
       ORDER BY c.nome ASC`
    );

    const result = setores.map((s) => ({
      ...s,
      cargos: cargos.filter((c) => c.id_setor === s.id),
    }));

    res.json({ ok: true, setores: result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/organizacao/setores
router.post("/setores", verifyToken, async (req, res) => {
  const { nome, descricao } = req.body;
  if (!nome?.trim()) return res.status(400).json({ ok: false, error: "Nome obrigatório." });
  try {
    const [result] = await dbPromise.query(
      "INSERT INTO setores (nome, descricao) VALUES (?, ?)",
      [nome.trim(), descricao?.trim() || null]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PUT /api/organizacao/setores/:id
router.put("/setores/:id", verifyToken, async (req, res) => {
  const { nome, descricao } = req.body;
  if (!nome?.trim()) return res.status(400).json({ ok: false, error: "Nome obrigatório." });
  try {
    await dbPromise.query(
      "UPDATE setores SET nome = ?, descricao = ? WHERE id = ?",
      [nome.trim(), descricao?.trim() || null, req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// DELETE /api/organizacao/setores/:id
router.delete("/setores/:id", verifyToken, async (req, res) => {
  try {
    const [[{ total }]] = await dbPromise.query(
      "SELECT COUNT(*) AS total FROM cargos WHERE id_setor = ?",
      [req.params.id]
    );
    if (total > 0) return res.status(409).json({ ok: false, error: "Remova os cargos deste setor antes de excluí-lo." });
    await dbPromise.query("DELETE FROM setores WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/organizacao/setores/:id/permissoes
router.get("/setores/:id/permissoes", verifyToken, async (req, res) => {
  try {
    const [rows] = await dbPromise.query(
      "SELECT module_key, allowed, can_comment, can_edit, can_approve FROM setor_module_permissions WHERE id_setor = ?",
      [req.params.id]
    );
    const perms = AVAILABLE_MODULES.map((m) => {
      const row = rows.find((r) => r.module_key === m.module_key);
      return { ...m, allowed: row?.allowed ?? 0, can_comment: row?.can_comment ?? 0, can_edit: row?.can_edit ?? 0, can_approve: row?.can_approve ?? 0 };
    });
    res.json({ ok: true, permissoes: perms });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PUT /api/organizacao/setores/:id/permissoes
router.put("/setores/:id/permissoes", verifyToken, async (req, res) => {
  const { permissoes } = req.body;
  if (!Array.isArray(permissoes)) return res.status(400).json({ ok: false, error: "permissoes deve ser array." });
  try {
    await dbPromise.query("DELETE FROM setor_module_permissions WHERE id_setor = ?", [req.params.id]);
    for (const p of permissoes) {
      if (!p.module_key) continue;
      await dbPromise.query(
        "INSERT INTO setor_module_permissions (id_setor, module_key, allowed, can_comment, can_edit, can_approve) VALUES (?, ?, ?, ?, ?, ?)",
        [req.params.id, p.module_key, p.allowed ? 1 : 0, p.can_comment ? 1 : 0, p.can_edit ? 1 : 0, p.can_approve ? 1 : 0]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── CARGOS ───────────────────────────────────────────────────────────────────

// POST /api/organizacao/cargos
router.post("/cargos", verifyToken, async (req, res) => {
  const { id_setor, nome, slug } = req.body;
  if (!id_setor || !nome?.trim()) return res.status(400).json({ ok: false, error: "Setor e nome são obrigatórios." });
  const finalSlug = slug?.trim() || nome.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
  try {
    const [result] = await dbPromise.query(
      "INSERT INTO cargos (id_setor, nome, slug) VALUES (?, ?, ?)",
      [id_setor, nome.trim(), finalSlug]
    );
    res.json({ ok: true, id: result.insertId, slug: finalSlug });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ ok: false, error: "Já existe um cargo com esse slug." });
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PUT /api/organizacao/cargos/:id
router.put("/cargos/:id", verifyToken, async (req, res) => {
  const { id_setor, nome } = req.body;
  if (!id_setor || !nome?.trim()) return res.status(400).json({ ok: false, error: "Setor e nome são obrigatórios." });
  try {
    await dbPromise.query(
      "UPDATE cargos SET id_setor = ?, nome = ? WHERE id = ?",
      [id_setor, nome.trim(), req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// DELETE /api/organizacao/cargos/:id
router.delete("/cargos/:id", verifyToken, async (req, res) => {
  try {
    const [[{ total }]] = await dbPromise.query(
      "SELECT COUNT(*) AS total FROM users WHERE id_cargo = ? AND ativo = 1",
      [req.params.id]
    );
    if (total > 0) return res.status(409).json({ ok: false, error: `Existem ${total} usuário(s) com este cargo. Reassigne-os antes de excluir.` });
    await dbPromise.query("DELETE FROM cargos WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/organizacao/cargos/:id/permissoes
router.get("/cargos/:id/permissoes", verifyToken, async (req, res) => {
  try {
    const [rows] = await dbPromise.query(
      "SELECT module_key, allowed, can_comment, can_edit, can_approve FROM cargo_module_permissions WHERE id_cargo = ?",
      [req.params.id]
    );
    const perms = AVAILABLE_MODULES.map((m) => {
      const row = rows.find((r) => r.module_key === m.module_key);
      return { ...m, allowed: row?.allowed ?? 0, can_comment: row?.can_comment ?? 0, can_edit: row?.can_edit ?? 0, can_approve: row?.can_approve ?? 0 };
    });
    res.json({ ok: true, permissoes: perms });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PUT /api/organizacao/cargos/:id/permissoes
router.put("/cargos/:id/permissoes", verifyToken, async (req, res) => {
  const { permissoes } = req.body;
  if (!Array.isArray(permissoes)) return res.status(400).json({ ok: false, error: "permissoes deve ser array." });
  try {
    await dbPromise.query("DELETE FROM cargo_module_permissions WHERE id_cargo = ?", [req.params.id]);
    for (const p of permissoes) {
      if (!p.module_key) continue;
      await dbPromise.query(
        "INSERT INTO cargo_module_permissions (id_cargo, module_key, allowed, can_comment, can_edit, can_approve) VALUES (?, ?, ?, ?, ?, ?)",
        [req.params.id, p.module_key, p.allowed ? 1 : 0, p.can_comment ? 1 : 0, p.can_edit ? 1 : 0, p.can_approve ? 1 : 0]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/organizacao/reaplica-permissoes — reaplicar setor+cargo em todos os usuários ativos
router.post("/reaplica-permissoes", verifyToken, async (req, res) => {
  try {
    const [usuarios] = await dbPromise.query(
      "SELECT id_user, id_cargo FROM users WHERE ativo = 1 AND id_cargo IS NOT NULL"
    );

    let atualizados = 0;
    for (const u of usuarios) {
      const [[cargoRow]] = await dbPromise.query(
        "SELECT id_setor FROM cargos WHERE id = ? LIMIT 1",
        [u.id_cargo]
      );
      const idSetor = cargoRow?.id_setor ?? null;

      const [setorPerms] = idSetor
        ? await dbPromise.query(
            "SELECT module_key, allowed, can_comment, can_edit, can_approve FROM setor_module_permissions WHERE id_setor = ?",
            [idSetor]
          )
        : [[]];

      const [cargoPerms] = await dbPromise.query(
        "SELECT module_key, allowed, can_comment, can_edit, can_approve FROM cargo_module_permissions WHERE id_cargo = ?",
        [u.id_cargo]
      );

      const merged = new Map();
      for (const p of setorPerms) merged.set(p.module_key, { ...p });
      for (const p of cargoPerms) merged.set(p.module_key, { ...p });

      await dbPromise.query("DELETE FROM user_module_permissions WHERE id_user = ?", [u.id_user]);
      for (const [module_key, p] of merged) {
        await dbPromise.query(
          "INSERT INTO user_module_permissions (id_user, module_key, allowed, can_comment, can_edit, can_approve) VALUES (?, ?, ?, ?, ?, ?)",
          [u.id_user, module_key, p.allowed, p.can_comment ?? 0, p.can_edit, p.can_approve]
        );
      }
      atualizados++;
    }

    res.json({ ok: true, atualizados, total: usuarios.length });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
