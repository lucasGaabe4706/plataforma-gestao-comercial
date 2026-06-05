import express from "express";
import db from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import { getIO } from "../socket.js";

const router = express.Router();

function q(sql, params = []) {
  return new Promise((resolve, reject) =>
    db.query(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)))
  );
}

// GET /api/chat/conversas — lista conversas com última mensagem e não lidas
router.get("/conversas", authenticate, async (req, res) => {
  const meId = req.user.id_user;
  try {
    const partners = await q(
      `SELECT DISTINCT IF(id_remetente=?, id_destinatario, id_remetente) AS outro_id
       FROM chat_mensagens WHERE id_remetente=? OR id_destinatario=?`,
      [meId, meId, meId]
    );

    const conversas = await Promise.all(
      partners.map(async ({ outro_id }) => {
        const [user] = await q(
          `SELECT id_user, nome FROM users WHERE id_user=?`,
          [outro_id]
        );
        const [ultima] = await q(
          `SELECT texto, criado_em FROM chat_mensagens
           WHERE (id_remetente=? AND id_destinatario=?) OR (id_remetente=? AND id_destinatario=?)
           ORDER BY criado_em DESC LIMIT 1`,
          [meId, outro_id, outro_id, meId]
        );
        const [{ nao_lidas }] = await q(
          `SELECT COUNT(*) AS nao_lidas FROM chat_mensagens
           WHERE id_remetente=? AND id_destinatario=? AND lida=0`,
          [outro_id, meId]
        );
        return {
          outro_id,
          outro_nome: user?.nome ?? "Usuário",
          ultima_mensagem: ultima?.texto ?? null,
          ultima_em: ultima?.criado_em ?? null,
          nao_lidas: Number(nao_lidas ?? 0),
        };
      })
    );

    conversas.sort((a, b) => {
      if (!a.ultima_em) return 1;
      if (!b.ultima_em) return -1;
      return new Date(b.ultima_em) - new Date(a.ultima_em);
    });

    res.json({ ok: true, conversas });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/chat/mensagens/:userId — histórico e marca como lidas
router.get("/mensagens/:userId", authenticate, async (req, res) => {
  const meId = req.user.id_user;
  const outroId = parseInt(req.params.userId);
  if (!outroId) return res.status(400).json({ ok: false, error: "userId inválido" });
  try {
    const mensagens = await q(
      `SELECT id, id_remetente, texto, criado_em
       FROM chat_mensagens
       WHERE (id_remetente=? AND id_destinatario=?) OR (id_remetente=? AND id_destinatario=?)
       ORDER BY criado_em ASC`,
      [meId, outroId, outroId, meId]
    );
    await q(
      `UPDATE chat_mensagens SET lida=1
       WHERE id_remetente=? AND id_destinatario=? AND lida=0`,
      [outroId, meId]
    );
    res.json({ ok: true, mensagens });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/chat/mensagens/:userId — envia mensagem e emite via Socket.IO
router.post("/mensagens/:userId", authenticate, async (req, res) => {
  const meId = req.user.id_user;
  const outroId = parseInt(req.params.userId);
  const { texto } = req.body;
  if (!texto?.trim()) return res.status(400).json({ ok: false, error: "Texto vazio" });
  if (!outroId) return res.status(400).json({ ok: false, error: "userId inválido" });
  try {
    const result = await q(
      `INSERT INTO chat_mensagens (id_remetente, id_destinatario, texto) VALUES (?, ?, ?)`,
      [meId, outroId, texto.trim()]
    );
    const [msg] = await q(
      `SELECT id, id_remetente, id_destinatario, texto, criado_em FROM chat_mensagens WHERE id=?`,
      [result.insertId]
    );
    const io = getIO();
    if (io) {
      io.to(`user-${outroId}`).emit("chat:mensagem", {
        id: msg.id,
        id_remetente: meId,
        id_destinatario: outroId,
        texto: msg.texto,
        criado_em: msg.criado_em,
      });
    }
    res.json({ ok: true, mensagem: msg });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

export default router;
