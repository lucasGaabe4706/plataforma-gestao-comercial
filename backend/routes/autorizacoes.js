// backend/routes/autorizacoes.js

import express from "express";
import db from "../db.js";
import { verifyToken } from "./auth.js";

const router = express.Router();

const AVAILABLE_MODULES = [
  { module_key: "comercial",           title: "Comercial",                  path: "/comercial" },
  { module_key: "operacoes",           title: "Operações",                  path: "/operacoes" },
  { module_key: "ti_suporte",          title: "TI & Suporte",               path: "/ti" },
  { module_key: "backoffice",          title: "Backoffice",                 path: "/backoffice/faturamento" },
  { module_key: "dashboard_executivo", title: "Dashboard Executivo",        path: "/executivo" },
  { module_key: "empreendimentos",     title: "Gestão de Empreendimentos",  path: "/empreendimentos" },
  { module_key: "suporte",             title: "Central de Suporte",         path: "/suporte" },
  { module_key: "sucesso_cliente",     title: "Sucesso do Cliente",         path: "/sucesso" },
  { module_key: "supply_chain",        title: "Supply Chain Planning",      path: "/supply/dashboard" },
];

// GET /api/autorizacoes/usuarios
router.get("/usuarios", verifyToken, (req, res) => {
  const sql = `
    SELECT id_user, nome, email, cargo, ativo
    FROM users
    WHERE ativo = 1
    ORDER BY nome ASC
  `;

  db.query(sql, (error, results) => {
    if (error) {
      console.error("Erro ao buscar usuários para autorizações:", error);
      return res.status(500).json({ ok: false, error: "Erro ao buscar usuários para autorizações.", details: error.message });
    }
    return res.status(200).json({ ok: true, total: results.length, usuarios: results });
  });
});

// GET /api/autorizacoes/usuarios/:id/modulos
router.get("/usuarios/:id/modulos", verifyToken, (req, res) => {
  const idUser = Number(req.params.id);

  if (!idUser) {
    return res.status(400).json({ ok: false, error: "ID do usuário inválido." });
  }

  // TI tem todos os módulos liberados automaticamente, sem precisar de cadastro
  db.query("SELECT cargo FROM users WHERE id_user = ? LIMIT 1", [idUser], (err, userRows) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });

    if (["ti", "desenvolvedor"].includes(userRows[0]?.cargo)) {
      return res.status(200).json({
        ok: true,
        id_user: idUser,
        modules: AVAILABLE_MODULES.map((m) => ({ ...m, allowed: true, can_comment: true, can_edit: true, can_approve: true })),
      });
    }

    const sql = `
      SELECT module_key, allowed, can_comment, can_edit, can_approve
      FROM user_module_permissions
      WHERE id_user = ?
    `;

    db.query(sql, [idUser], (error, results) => {
      if (error) {
        return res.status(500).json({ ok: false, error: "Erro ao buscar permissões do usuário.", details: error.message });
      }

      const permissionsMap = new Map(
        results.map((row) => [row.module_key, {
          allowed:     Number(row.allowed)     === 1,
          can_comment: Number(row.can_comment) === 1,
          can_edit:    Number(row.can_edit)    === 1,
          can_approve: Number(row.can_approve) === 1,
        }])
      );

      const modules = AVAILABLE_MODULES.map((module) => {
        const p = permissionsMap.get(module.module_key);
        return {
          ...module,
          allowed:     p?.allowed     ?? false,
          can_comment: p?.can_comment ?? false,
          can_edit:    p?.can_edit    ?? false,
          can_approve: p?.can_approve ?? false,
        };
      });

      return res.status(200).json({ ok: true, id_user: idUser, modules });
    });
  });
});

// GET /api/autorizacoes/modulos
router.get("/modulos", verifyToken, (req, res) => {
  const sql = `
    SELECT module_key, COUNT(*) AS total_com_acesso
    FROM user_module_permissions
    WHERE allowed = 1
    GROUP BY module_key
  `;

  db.query(sql, (error, counts) => {
    if (error) {
      return res.status(500).json({ ok: false, error: "Erro ao buscar módulos.", details: error.message });
    }

    const countMap = new Map(counts.map((r) => [r.module_key, Number(r.total_com_acesso)]));
    const modules = AVAILABLE_MODULES.map((m) => ({ ...m, total_com_acesso: countMap.get(m.module_key) ?? 0 }));
    return res.status(200).json({ ok: true, modules });
  });
});

// GET /api/autorizacoes/modulos/:key/usuarios
router.get("/modulos/:key/usuarios", verifyToken, (req, res) => {
  const moduleKey = req.params.key;

  if (!AVAILABLE_MODULES.find((m) => m.module_key === moduleKey)) {
    return res.status(400).json({ ok: false, error: "Módulo inválido." });
  }

  const sql = `
    SELECT
      u.id_user, u.nome, u.email, u.cargo,
      COALESCE(p.allowed,     0) AS allowed,
      COALESCE(p.can_comment, 0) AS can_comment,
      COALESCE(p.can_edit,    0) AS can_edit,
      COALESCE(p.can_approve, 0) AS can_approve
    FROM users u
    LEFT JOIN user_module_permissions p
      ON p.id_user = u.id_user AND p.module_key = ?
    WHERE u.ativo = 1
    ORDER BY u.nome ASC
  `;

  db.query(sql, [moduleKey], (error, results) => {
    if (error) {
      return res.status(500).json({ ok: false, error: "Erro ao buscar usuários.", details: error.message });
    }

    const users = results.map((row) => ({
      id_user:     row.id_user,
      nome:        row.nome,
      email:       row.email,
      cargo:       row.cargo,
      allowed:     Number(row.allowed)     === 1,
      can_comment: Number(row.can_comment) === 1,
      can_edit:    Number(row.can_edit)    === 1,
      can_approve: Number(row.can_approve) === 1,
    }));

    return res.status(200).json({ ok: true, module_key: moduleKey, users });
  });
});

// PUT /api/autorizacoes/modulos/:key/usuarios
router.put("/modulos/:key/usuarios", verifyToken, (req, res) => {
  const moduleKey = req.params.key;
  const { users } = req.body;

  if (!AVAILABLE_MODULES.find((m) => m.module_key === moduleKey)) {
    return res.status(400).json({ ok: false, error: "Módulo inválido." });
  }

  if (!Array.isArray(users)) {
    return res.status(400).json({ ok: false, error: "Payload de usuários inválido." });
  }

  db.query("DELETE FROM user_module_permissions WHERE module_key = ?", [moduleKey], (deleteError) => {
    if (deleteError) {
      return res.status(500).json({ ok: false, error: "Erro ao limpar permissões.", details: deleteError.message });
    }

    const toInsert = users.filter((u) => u.allowed || u.can_comment || u.can_edit || u.can_approve);

    if (toInsert.length === 0) {
      return res.status(200).json({ ok: true, message: "Permissões atualizadas com sucesso." });
    }

    const values = toInsert.map((u) => [
      u.id_user, moduleKey,
      u.allowed     ? 1 : 0,
      u.can_comment ? 1 : 0,
      u.can_edit    ? 1 : 0,
      u.can_approve ? 1 : 0,
    ]);

    db.query(
      "INSERT INTO user_module_permissions (id_user, module_key, allowed, can_comment, can_edit, can_approve) VALUES ?",
      [values],
      (insertError) => {
        if (insertError) {
          return res.status(500).json({ ok: false, error: "Erro ao salvar permissões.", details: insertError.message });
        }
        return res.status(200).json({ ok: true, message: "Permissões atualizadas com sucesso." });
      }
    );
  });
});

// PUT /api/autorizacoes/usuarios/:id/modulos
router.put("/usuarios/:id/modulos", verifyToken, (req, res) => {
  const idUser = Number(req.params.id);
  const { modules } = req.body;

  if (!idUser) {
    return res.status(400).json({ ok: false, error: "ID do usuário inválido." });
  }

  // Impede alteração de permissões de usuários TI — eles têm acesso total automático
  db.query("SELECT cargo FROM users WHERE id_user = ? LIMIT 1", [idUser], (err, rows) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    if (rows[0]?.cargo === "ti") {
      return res.status(403).json({
        ok: false,
        error: "Usuários com cargo TI têm acesso total automático e não podem ter permissões modificadas.",
      });
    }
    continuarSalvamento();
  });

  function continuarSalvamento() {
    if (!Array.isArray(modules)) {
      return res.status(400).json({ ok: false, error: "Payload de módulos inválido." });
    }

    const validModuleKeys = new Set(AVAILABLE_MODULES.map((m) => m.module_key));

    for (const module of modules) {
      if (!validModuleKeys.has(module.module_key)) {
        return res.status(400).json({ ok: false, error: `Módulo inválido informado: ${module.module_key}` });
      }
    }

    db.query("DELETE FROM user_module_permissions WHERE id_user = ?", [idUser], (deleteError) => {
      if (deleteError) {
        return res.status(500).json({ ok: false, error: "Erro ao limpar permissões antigas.", details: deleteError.message });
      }

      if (modules.length === 0) {
        return res.status(200).json({ ok: true, message: "Permissões atualizadas com sucesso." });
      }

      const values = modules.map((module) => [
        idUser,
        module.module_key,
        module.allowed     ? 1 : 0,
        module.can_comment ? 1 : 0,
        module.can_edit    ? 1 : 0,
        module.can_approve ? 1 : 0,
      ]);

      db.query(
        "INSERT INTO user_module_permissions (id_user, module_key, allowed, can_comment, can_edit, can_approve) VALUES ?",
        [values],
        (insertError) => {
          if (insertError) {
            return res.status(500).json({ ok: false, error: "Erro ao salvar permissões.", details: insertError.message });
          }
          return res.status(200).json({ ok: true, message: "Permissões atualizadas com sucesso." });
        }
      );
    });
  }
});

export default router;
