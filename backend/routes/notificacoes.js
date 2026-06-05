/**
 * routes/notificacoes.js
 * ------------------------------------------------------------
 * Objetivo:
 * - Listar notificações do usuário logado
 * - Marcar notificações como lidas
 */

import express from "express";
import db from "../db.js";
import { dbPromise } from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import { notificarVarios } from "../services/notificar.js";

const router = express.Router();

// 🔒 todas rotas exigem login
router.use(authenticate);

// ======================================================
// 📥 LISTAR NOTIFICAÇÕES DO USUÁRIO
// ======================================================
router.get("/", (req, res) => {
  const idUsuario = req.user.id_user;

  const sql = `
    SELECT 
      id,
      tipo,
      titulo,
      mensagem,
      link,
      entidade_tipo,
      entidade_id,
      lida,
      DATE_FORMAT(criada_em, '%d/%m %H:%i') AS criada_em
    FROM notificacoes
    WHERE id_usuario = ? AND lida = 0
    ORDER BY criada_em DESC
    LIMIT 20
  `;

  db.query(sql, [idUsuario], (err, results) => {
    if (err) {
      console.error("Erro ao buscar notificações:", err);
      return res.status(500).json({ error: "Erro ao buscar notificações" });
    }

    res.json(results || []);
  });
});

// ======================================================
// ✅ MARCAR TODAS COMO LIDAS
// ======================================================
router.put("/marcar-todas", (req, res) => {
  const idUsuario = req.user.id_user;

  const sql = `
    UPDATE notificacoes
    SET lida = 1
    WHERE id_usuario = ? AND lida = 0
  `;

  db.query(sql, [idUsuario], (err) => {
    if (err) {
      console.error("Erro ao marcar todas como lidas:", err);
      return res.status(500).json({ error: "Erro ao atualizar notificações" });
    }

    res.json({ success: true });
  });
});

// ======================================================
// ✅ MARCAR COMO LIDA
// ======================================================
router.put("/:id/lida", (req, res) => {
  const { id } = req.params;
  const idUsuario = req.user.id_user;

  const sql = `
    UPDATE notificacoes
    SET lida = 1
    WHERE id = ? AND id_usuario = ?
  `;

  db.query(sql, [id, idUsuario], (err) => {
    if (err) {
      console.error("Erro ao marcar notificação como lida:", err);
      return res.status(500).json({ error: "Erro ao atualizar notificação" });
    }

    res.json({ success: true });
  });
});

// ======================================================
// 📢 BROADCAST — envia notificação para grupo de cargos
// ======================================================
router.post("/broadcast", async (req, res) => {
  const enviada_por = req.user.id_user;
  const { cargo_origem, acao, id_cargos_destino, mensagem, link } = req.body;

  if (!acao || !mensagem || !Array.isArray(id_cargos_destino) || id_cargos_destino.length === 0) {
    return res.status(400).json({ error: "acao, mensagem e id_cargos_destino são obrigatórios." });
  }

  const ACOES = {
    comunicado: "Comunicado",
    aviso:      "Aviso",
    alerta:     "Alerta",
    urgente:    "Urgente",
    meta:       "Meta",
    sistema:    "Sistema",
  };
  const titulo = cargo_origem
    ? `${ACOES[acao] ?? acao} — ${cargo_origem}`
    : (ACOES[acao] ?? acao);

  try {
    // Busca destinos (cargos)
    const [cargosRows] = await dbPromise.query(
      "SELECT id, nome FROM cargos WHERE id IN (?)",
      [id_cargos_destino.filter(id => id !== 0)]
    );
    const destinosNomes = id_cargos_destino.includes(0)
      ? [{ id: 0, nome: "Todos" }]
      : cargosRows;

    // Busca usuários destino
    let usuarios;
    if (id_cargos_destino.includes(0)) {
      [usuarios] = await dbPromise.query(
        "SELECT id_user FROM users WHERE ativo = 1"
      );
    } else {
      [usuarios] = await dbPromise.query(
        "SELECT id_user FROM users WHERE ativo = 1 AND id_cargo IN (?)",
        [id_cargos_destino]
      );
    }

    if (usuarios.length === 0) {
      return res.status(400).json({ error: "Nenhum usuário encontrado para os cargos selecionados." });
    }

    // Insere notificação para cada usuário
    await notificarVarios(usuarios.map((u) => u.id_user), { tipo: acao, titulo, mensagem, link: link || null });

    // Registra campanha no histórico
    const [camp] = await dbPromise.query(
      `INSERT INTO notificacao_campanhas
         (cargo_origem, acao, titulo, mensagem, link, destinos_json, total_enviado, enviada_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cargo_origem || null,
        acao,
        titulo,
        mensagem,
        link || null,
        JSON.stringify(destinosNomes),
        usuarios.length,
        enviada_por,
      ]
    );

    res.json({ ok: true, total_enviado: usuarios.length, id_campanha: camp.insertId });
  } catch (err) {
    console.error("Erro no broadcast:", err);
    res.status(500).json({ error: "Erro ao enviar notificações." });
  }
});

// ======================================================
// 📋 HISTÓRICO DE CAMPANHAS (TI only)
// ======================================================
router.get("/campanhas", async (req, res) => {
  if (req.user.cargo !== "ti") {
    return res.status(403).json({ error: "Acesso negado." });
  }
  try {
    const [rows] = await dbPromise.query(
      `SELECT nc.id, nc.cargo_origem, nc.acao, nc.titulo, nc.mensagem,
              nc.link, nc.destinos_json, nc.total_enviado,
              DATE_FORMAT(nc.criado_em, '%d/%m/%Y %H:%i') AS criado_em,
              u.nome AS enviada_por_nome
       FROM notificacao_campanhas nc
       JOIN users u ON u.id_user = nc.enviada_por
       ORDER BY nc.criado_em DESC
       LIMIT 50`
    );
    res.json(rows);
  } catch (err) {
    console.error("Erro ao buscar campanhas:", err);
    res.status(500).json({ error: "Erro ao buscar histórico." });
  }
});

// ======================================================
// 🔢 PREVIEW — quantos usuários serão notificados
// ======================================================
router.get("/preview-destinos", async (req, res) => {
  const ids = req.query.cargos;
  if (!ids) return res.json({ total: 0, usuarios: [] });

  const idList = String(ids).split(",").map(Number).filter(Boolean);
  const todos = idList.includes(0);

  try {
    let rows;
    if (todos) {
      [rows] = await dbPromise.query(
        "SELECT u.id_user, u.nome, c.nome AS cargo_nome FROM users u LEFT JOIN cargos c ON c.id = u.id_cargo WHERE u.ativo = 1"
      );
    } else {
      [rows] = await dbPromise.query(
        "SELECT u.id_user, u.nome, c.nome AS cargo_nome FROM users u LEFT JOIN cargos c ON c.id = u.id_cargo WHERE u.ativo = 1 AND u.id_cargo IN (?)",
        [idList]
      );
    }
    res.json({ total: rows.length, usuarios: rows.slice(0, 10) });
  } catch (err) {
    res.status(500).json({ error: "Erro." });
  }
});

export default router;