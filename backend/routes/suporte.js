import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import db from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import puppeteer from "puppeteer";
import { sapGet } from "./sapClient.js";
import { sincronizarCustosSparePartsSap } from "../services/supSapSync.js";
import { getIO } from "../socket.js";
import { notificar, notificarVarios } from "../services/notificar.js";

const __dirname2 = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname2, "../../");
const logoSuportePath = path.join(frontendRoot, "public", "assets", "teison-logo.png");

const router = express.Router();

// ─── helpers ──────────────────────────────────────────────────────────────────

function dbQuery(sql, params) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => {
      if (err) reject(err); else resolve(rows);
    });
  });
}

function generateCode() {
  return "TKT-" + Math.random().toString(36).substring(2, 10).toUpperCase();
}

// Verifica acesso ao módulo suporte: cargo legado OU permissão via módulo
async function isStaff(user) {
  if (!user) return false;
  if (["admin", "ti", "suporte", "gestor", "vendedor", "backoffice", "operacoes",
       "adm_empreendimentos", "analista", "adm_posvendas", "coord_posvendas"].includes(user.cargo)) return true;
  const idUser = user.id_user;
  if (!idUser) return false;
  const [[row]] = await db.promise().query(
    `SELECT COALESCE(
       (SELECT allowed FROM user_module_permissions WHERE id_user = ? AND module_key = ? LIMIT 1),
       (SELECT cmp.allowed FROM cargo_module_permissions cmp
        JOIN users u ON u.id_cargo = cmp.id_cargo
        WHERE u.id_user = ? AND cmp.module_key = ? LIMIT 1),
       (SELECT smp.allowed FROM setor_module_permissions smp
        JOIN cargos c ON c.id_setor = smp.id_setor
        JOIN users u ON u.id_cargo = c.id
        WHERE u.id_user = ? AND smp.module_key = ? LIMIT 1)
    ) AS allowed`,
    [idUser, 'suporte', idUser, 'suporte', idUser, 'suporte']
  );
  return Number(row?.allowed) === 1;
}

function isAdmin(cargo) {
  return ["admin", "ti"].includes(cargo);
}

async function getNivelSuporte(user) {
  if (!user) return null;
  if (["admin", "ti"].includes(user.cargo)) return "staff";
  const idUser = user.id_user;
  if (!idUser) return null;
  const [[row]] = await db.promise().query(
    `SELECT
       COALESCE(
         (SELECT can_edit FROM user_module_permissions WHERE id_user = ? AND module_key = 'suporte' LIMIT 1),
         (SELECT cmp.can_edit FROM cargo_module_permissions cmp JOIN users u ON u.id_cargo = cmp.id_cargo WHERE u.id_user = ? AND cmp.module_key = 'suporte' LIMIT 1),
         0
       ) AS can_edit,
       COALESCE(
         (SELECT can_approve FROM user_module_permissions WHERE id_user = ? AND module_key = 'suporte' LIMIT 1),
         (SELECT cmp.can_approve FROM cargo_module_permissions cmp JOIN users u ON u.id_cargo = cmp.id_cargo WHERE u.id_user = ? AND cmp.module_key = 'suporte' LIMIT 1),
         0
       ) AS can_approve,
       COALESCE(
         (SELECT can_comment FROM user_module_permissions WHERE id_user = ? AND module_key = 'suporte' LIMIT 1),
         (SELECT cmp.can_comment FROM cargo_module_permissions cmp JOIN users u ON u.id_cargo = cmp.id_cargo WHERE u.id_user = ? AND cmp.module_key = 'suporte' LIMIT 1),
         0
       ) AS can_comment`,
    [idUser, idUser, idUser, idUser, idUser, idUser]
  );
  if (Number(row?.can_edit)    === 1) return "staff";
  if (Number(row?.can_approve) === 1) return "comum";
  if (Number(row?.can_comment) === 1) return "matriz";
  return "basico";
}

// Verifica can_edit no módulo suporte: bypass para admin/ti, ou via módulo (hierarquia: usuário > cargo > setor)
async function canEditSuporte(user) {
  if (!user) return false;
  if (["admin", "ti"].includes(user.cargo)) return true;
  const idUser = user.id_user;
  if (!idUser) return false;
  const [[row]] = await db.promise().query(
    `SELECT COALESCE(
       (SELECT can_edit FROM user_module_permissions
        WHERE id_user = ? AND module_key = ? LIMIT 1),
       (SELECT cmp.can_edit FROM cargo_module_permissions cmp
        JOIN users u ON u.id_cargo = cmp.id_cargo
        WHERE u.id_user = ? AND cmp.module_key = ? LIMIT 1),
       (SELECT smp.can_edit FROM setor_module_permissions smp
        JOIN cargos c ON c.id_setor = smp.id_setor
        JOIN users u ON u.id_cargo = c.id
        WHERE u.id_user = ? AND smp.module_key = ? LIMIT 1)
     ) AS can_edit`,
    [idUser, 'suporte', idUser, 'suporte', idUser, 'suporte']
  );
  return Number(row?.can_edit) === 1;
}

// multer para evidências e comprovantes
const uploadsDir = path.resolve("uploads/suporte");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadsDir),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

// multer para anexos de parceiros
const parceirosUploadsDir = path.resolve("uploads/parceiros");
if (!fs.existsSync(parceirosUploadsDir)) fs.mkdirSync(parceirosUploadsDir, { recursive: true });

const parceirosStorage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, parceirosUploadsDir),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});
const partnerUpload = multer({ storage: parceirosStorage, limits: { fileSize: 10 * 1024 * 1024 } })
  .fields([{ name: "cartao_cnpj", maxCount: 1 }, { name: "politica_precos", maxCount: 1 }]);

// ─── TICKETS ──────────────────────────────────────────────────────────────────

// GET /api/suporte/tickets
router.get("/tickets", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const { stage, priority, assignee_id } = req.query;
    const wheres = [];
    const params = [];

    if (stage)       { wheres.push("t.stage = ?");       params.push(stage); }
    if (priority)    { wheres.push("t.priority = ?");     params.push(priority); }
    if (assignee_id) { wheres.push("t.assignee_id = ?"); params.push(assignee_id); }

    const where = wheres.length ? `WHERE ${wheres.join(" AND ")}` : "";

    const tickets = await dbQuery(
      `SELECT t.*,
              u.nome  AS assignee_nome,
              u2.nome AS created_by_nome,
              (SELECT COUNT(*) FROM suporte_atividades_template at2
               JOIN suporte_etapas e2 ON e2.id = at2.etapa_id
               WHERE e2.slug = CAST(t.stage AS CHAR) AND at2.obrigatoria = 1 AND at2.ativa = 1) AS ativ_total,
              (SELECT COUNT(*) FROM suporte_atividades_resposta r2
               JOIN suporte_atividades_template at3 ON at3.id = r2.atividade_id
               JOIN suporte_etapas e3 ON e3.id = at3.etapa_id
               WHERE r2.ticket_id = t.id AND e3.slug = CAST(t.stage AS CHAR) AND at3.obrigatoria = 1 AND r2.concluida = 1) AS ativ_concluidas
       FROM suporte_tickets t
       LEFT JOIN users u  ON u.id_user  = t.assignee_id
       LEFT JOIN users u2 ON u2.id_user = t.created_by
       ${where}
       ORDER BY t.created_at DESC`,
      params
    );
    res.json({ ok: true, tickets });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/tickets  (público — sem autenticação)
const ticketUpload = upload.fields([
  { name: "files", maxCount: 10 },
  { name: "invoice_file", maxCount: 1 },
]);

router.post("/tickets/publico", ticketUpload, async (req, res) => {
  try {
    const {
      customer_name, customer_document, customer_email, customer_phone, customer_address,
      purchase_date, invoice_number, charger_id, product_pn, product_description,
      install_address, problem_type, problem_description,
    } = req.body;

    if (!customer_name || !customer_document || !customer_address ||
        !product_pn || !product_description || !install_address || !problem_description) {
      return res.status(400).json({ ok: false, error: "Campos obrigatórios ausentes." });
    }

    let public_code;
    for (let i = 0; i < 5; i++) {
      public_code = generateCode();
      const [ex] = await dbQuery("SELECT id FROM suporte_tickets WHERE public_code = ?", [public_code]);
      if (!ex) break;
    }

    const result = await dbQuery(
      `INSERT INTO suporte_tickets
         (public_code, source, customer_name, customer_document, customer_email,
          customer_phone, customer_address, purchase_date, invoice_number, charger_id,
          product_pn, product_description, install_address, problem_type, problem_description)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [public_code, "cliente", customer_name, customer_document,
       customer_email || null, customer_phone || null, customer_address,
       purchase_date || null, invoice_number || null, charger_id || null,
       product_pn, product_description, install_address,
       problem_type || "outros", problem_description]
    );
    const ticketId = result.insertId;

    const allFiles = [...(req.files?.files ?? []), ...(req.files?.invoice_file ?? [])];
    for (const f of allFiles) {
      await dbQuery(
        `INSERT INTO suporte_ticket_attachments (ticket_id, storage_path, file_name, mime_type, size_bytes)
         VALUES (?,?,?,?,?)`,
        [ticketId, f.path, f.originalname, f.mimetype, f.size]
      );
    }

    await dbQuery(
      `INSERT INTO suporte_ticket_events (ticket_id, event_type, content) VALUES (?,?,?)`,
      [ticketId, "mudanca_etapa", "Ticket criado"]
    );

    res.json({ ok: true, id: ticketId, public_code });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/tickets  (interno — autenticado)
router.post("/tickets", authenticate, ticketUpload, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const {
      customer_name, customer_document, customer_email, customer_phone, customer_address,
      purchase_date, invoice_number, charger_id, product_pn, product_description,
      install_address, problem_type, problem_description, priority,
    } = req.body;

    let public_code;
    for (let i = 0; i < 5; i++) {
      public_code = generateCode();
      const [ex] = await dbQuery("SELECT id FROM suporte_tickets WHERE public_code = ?", [public_code]);
      if (!ex) break;
    }

    const result = await dbQuery(
      `INSERT INTO suporte_tickets
         (public_code, source, priority, created_by, assignee_id,
          customer_name, customer_document, customer_email, customer_phone, customer_address,
          purchase_date, invoice_number, charger_id, product_pn, product_description,
          install_address, problem_type, problem_description)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [public_code, "interno", priority || "media", req.user.id_user, req.user.id_user,
       customer_name, customer_document, customer_email || null, customer_phone || null, customer_address,
       purchase_date || null, invoice_number || null, charger_id || null,
       product_pn, product_description, install_address,
       problem_type || "outros", problem_description]
    );
    const ticketId = result.insertId;

    const allFiles = [...(req.files?.files ?? []), ...(req.files?.invoice_file ?? [])];
    for (const f of allFiles) {
      await dbQuery(
        `INSERT INTO suporte_ticket_attachments (ticket_id, storage_path, file_name, mime_type, size_bytes, uploaded_by)
         VALUES (?,?,?,?,?,?)`,
        [ticketId, f.path, f.originalname, f.mimetype, f.size, req.user.id_user]
      );
    }

    await dbQuery(
      `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content) VALUES (?,?,?,?)`,
      [ticketId, req.user.id_user, "mudanca_etapa", "Ticket criado (interno)"]
    );

    // Notificações automáticas etapa NOVO
    await acionarNotificacoesNovo(ticketId, dbQuery).catch(() => {});

    res.json({ ok: true, id: ticketId, public_code });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/suporte/tickets/:id
router.get("/tickets/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const id = Number(req.params.id);
    const [ticket] = await dbQuery(
      `SELECT t.*,
              u.nome  AS assignee_nome,
              u2.nome AS created_by_nome
       FROM suporte_tickets t
       LEFT JOIN users u  ON u.id_user  = t.assignee_id
       LEFT JOIN users u2 ON u2.id_user = t.created_by
       WHERE t.id = ?`,
      [id]
    );
    if (!ticket) return res.status(404).json({ ok: false, error: "Ticket não encontrado." });

    const [events, attachments, parts, expenses, partnerCosts, activeSession] = await Promise.all([
      dbQuery(
        `SELECT e.*, u.nome AS user_nome FROM suporte_ticket_events e
         LEFT JOIN users u ON u.id_user = e.user_id
         WHERE e.ticket_id = ? ORDER BY e.created_at ASC`,
        [id]
      ),
      dbQuery("SELECT * FROM suporte_ticket_attachments WHERE ticket_id = ?", [id]),
      dbQuery(
        `SELECT tp.*, sp.pn, sp.description AS part_description
         FROM suporte_ticket_parts tp
         JOIN suporte_spare_parts sp ON sp.id = tp.spare_part_id
         WHERE tp.ticket_id = ?`,
        [id]
      ),
      dbQuery(
        `SELECT e.*, u.nome AS approved_by_nome FROM suporte_ticket_expenses e
         LEFT JOIN users u ON u.id_user = e.approved_by
         WHERE e.ticket_id = ? ORDER BY e.created_at DESC`,
        [id]
      ),
      dbQuery(
        `SELECT pc.*, p.name AS partner_name, u.nome AS approved_by_nome
         FROM suporte_ticket_partner_costs pc
         JOIN suporte_partners p ON p.id = pc.partner_id
         LEFT JOIN users u ON u.id_user = pc.approved_by
         WHERE pc.ticket_id = ?`,
        [id]
      ),
      dbQuery(
        "SELECT * FROM suporte_ticket_time_sessions WHERE ticket_id = ? AND ended_at IS NULL LIMIT 1",
        [id]
      ),
    ]);

    res.json({ ok: true, ticket, events, attachments, parts, expenses, partnerCosts, activeSession: activeSession[0] ?? null });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PATCH /api/suporte/tickets/:id
router.patch("/tickets/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const id = Number(req.params.id);
    const {
      stage, assignee_id,
      priority, customer_name, customer_document, customer_email, customer_phone,
      customer_address, install_address, charger_id, product_pn, product_description,
      problem_type, problem_description,
    } = req.body;

    const [ticket] = await dbQuery("SELECT * FROM suporte_tickets WHERE id = ?", [id]);
    if (!ticket) return res.status(404).json({ ok: false, error: "Ticket não encontrado." });

    // TI/admin sempre podem editar; outros precisam de can_edit no módulo suporte
    const isAdminUser = ["ti", "admin"].includes(req.user?.cargo);
    let canEdit = isAdminUser;
    if (!isAdminUser) {
      const [perm] = await dbQuery(
        "SELECT can_edit FROM user_module_permissions WHERE id_user = ? AND module_key = 'suporte'",
        [req.user.id_user]
      );
      canEdit = perm ? Number(perm.can_edit) === 1 : false;
    }

    // Stage — qualquer membro da equipe pode alterar
    if (stage && stage !== ticket.stage) {
      let effectiveAssigneeId = ticket.assignee_id;

      // Ao entrar em pesquisa_satisfacao, atribui automaticamente à Amanda Souza
      if (stage === "pesquisa_satisfacao") {
        const [amanda] = await dbQuery(
          "SELECT id_user FROM users WHERE nome LIKE '%Amanda%' AND nome LIKE '%Souza%' AND ativo = 1 LIMIT 1",
          []
        );
        if (amanda) {
          effectiveAssigneeId = amanda.id_user;
          await dbQuery("UPDATE suporte_tickets SET assignee_id = ? WHERE id = ?", [amanda.id_user, id]);
        }
      }

      if (!effectiveAssigneeId && stage !== "novo") {
        return res.status(400).json({ ok: false, error: "Atribua um responsável antes de mudar a etapa." });
      }
      const closedAt = stage === "fechado" ? new Date() : null;
      await dbQuery("UPDATE suporte_tickets SET stage = ?, closed_at = ? WHERE id = ?", [stage, closedAt, id]);
      await dbQuery(
        `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content) VALUES (?,?,?,?)`,
        [id, req.user.id_user, "mudanca_etapa", `Movido para ${stage}`]
      );
    }

    // Responsável — exige can_edit
    if (assignee_id !== undefined) {
      if (!canEdit) return res.status(403).json({ ok: false, error: "Sem permissão para alterar o responsável." });
      await dbQuery("UPDATE suporte_tickets SET assignee_id = ? WHERE id = ?", [assignee_id || null, id]);
      await dbQuery(
        `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content) VALUES (?,?,?,?)`,
        [id, req.user.id_user, "mudanca_responsavel", "Responsável atualizado"]
      );
    }

    // Dados do ticket — exige can_edit
    const dataMap = {
      priority, customer_name, customer_document, customer_email, customer_phone,
      customer_address, install_address, charger_id, product_pn, product_description,
      problem_type, problem_description,
    };
    const dataUpdates = Object.fromEntries(
      Object.entries(dataMap).filter(([, v]) => v !== undefined)
    );
    if (Object.keys(dataUpdates).length > 0) {
      if (!canEdit) return res.status(403).json({ ok: false, error: "Sem permissão para editar dados do ticket." });
      const sets = Object.keys(dataUpdates).map((k) => `${k} = ?`).join(", ");
      await dbQuery(`UPDATE suporte_tickets SET ${sets} WHERE id = ?`, [...Object.values(dataUpdates), id]);
      await dbQuery(
        `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content) VALUES (?,?,?,?)`,
        [id, req.user.id_user, "edicao_dados", "Dados do ticket editados"]
      );
    }

    // Emit real-time para kanban e quem está no ticket
    const io = getIO();
    if (io) {
      io.to(`ticket-${id}`).emit("ticket:atualizado", { id: Number(id) });
      io.to("suporte-kanban").emit("ticket:atualizado", { id: Number(id) });
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// DELETE /api/suporte/tickets/:id
router.delete("/tickets/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    await dbQuery("DELETE FROM suporte_tickets WHERE id = ?", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── EVENTOS ──────────────────────────────────────────────────────────────────

// POST /api/suporte/tickets/:id/events
router.post("/tickets/:id/events", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const { event_type, content, scheduled_for, metadata } = req.body;
    const tipo = event_type || "comentario";

    let finalMetadata = metadata ?? null;

    if (tipo === "comentario") {
      const nivel = await getNivelSuporte(req.user);
      if (!nivel || nivel === "basico") {
        return res.status(403).json({ ok: false, error: "Sem permissão para comentar." });
      }
      finalMetadata = { ...(finalMetadata ?? {}), nivel };
    }

    const result = await dbQuery(
      `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content, scheduled_for, metadata)
       VALUES (?,?,?,?,?,?)`,
      [Number(req.params.id), req.user.id_user, tipo,
       content || null, scheduled_for || null, finalMetadata ? JSON.stringify(finalMetadata) : null]
    );

    // Emit real-time
    const io = getIO();
    if (io) {
      const novoEvento = {
        id: result.insertId,
        event_type: tipo,
        content: content || null,
        user_id: req.user.id_user,
        user_nome: req.user.nome,
        created_at: new Date().toISOString(),
        metadata: finalMetadata,
      };
      io.to(`ticket-${req.params.id}`).emit("ticket:evento", novoEvento);
      io.to("suporte-kanban").emit("ticket:atualizado", { id: Number(req.params.id) });
    }

    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── TIME SESSIONS ────────────────────────────────────────────────────────────

// POST /api/suporte/tickets/:id/sessions/start
router.post("/tickets/:id/sessions/start", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const ticketId = Number(req.params.id);
    const existing = await dbQuery(
      "SELECT id FROM suporte_ticket_time_sessions WHERE ticket_id = ? AND user_id = ? AND ended_at IS NULL",
      [ticketId, req.user.id_user]
    );
    if (existing.length) return res.status(409).json({ ok: false, error: "Já existe uma sessão ativa." });

    const result = await dbQuery(
      "INSERT INTO suporte_ticket_time_sessions (ticket_id, user_id) VALUES (?,?)",
      [ticketId, req.user.id_user]
    );
    await dbQuery(
      `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content) VALUES (?,?,?,?)`,
      [ticketId, req.user.id_user, "inicio_atendimento", "Atendimento iniciado"]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/tickets/:id/sessions/stop
router.post("/tickets/:id/sessions/stop", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const ticketId = Number(req.params.id);
    const [session] = await dbQuery(
      "SELECT id FROM suporte_ticket_time_sessions WHERE ticket_id = ? AND user_id = ? AND ended_at IS NULL",
      [ticketId, req.user.id_user]
    );
    if (!session) return res.status(404).json({ ok: false, error: "Nenhuma sessão ativa." });

    await dbQuery(
      "UPDATE suporte_ticket_time_sessions SET ended_at = NOW(), notes = ? WHERE id = ?",
      [req.body.notes || null, session.id]
    );
    await dbQuery(
      `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content) VALUES (?,?,?,?)`,
      [ticketId, req.user.id_user, "fim_atendimento", "Atendimento finalizado"]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── PEÇAS ────────────────────────────────────────────────────────────────────

// POST /api/suporte/tickets/:id/parts
router.post("/tickets/:id/parts", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const { spare_part_id, quantity } = req.body;
    const qty = Number(quantity);
    if (!spare_part_id || !qty || qty < 1) return res.status(400).json({ ok: false, error: "Dados inválidos." });

    const [part] = await dbQuery("SELECT * FROM suporte_spare_parts WHERE id = ?", [spare_part_id]);
    if (!part) return res.status(404).json({ ok: false, error: "Peça não encontrada." });
    if (part.stock_qty < qty) return res.status(400).json({ ok: false, error: "Estoque insuficiente." });

    await dbQuery(
      `INSERT INTO suporte_ticket_parts (ticket_id, spare_part_id, quantity, unit_price, used_by)
       VALUES (?,?,?,?,?)`,
      [Number(req.params.id), spare_part_id, qty, part.unit_price, req.user.id_user]
    );
    await dbQuery("UPDATE suporte_spare_parts SET stock_qty = stock_qty - ? WHERE id = ?", [qty, spare_part_id]);

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// DELETE /api/suporte/tickets/:id/parts/:partId
router.delete("/tickets/:id/parts/:partId", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const [tp] = await dbQuery("SELECT * FROM suporte_ticket_parts WHERE id = ?", [Number(req.params.partId)]);
    if (!tp) return res.status(404).json({ ok: false, error: "Lançamento não encontrado." });

    await dbQuery("DELETE FROM suporte_ticket_parts WHERE id = ?", [tp.id]);
    await dbQuery("UPDATE suporte_spare_parts SET stock_qty = stock_qty + ? WHERE id = ?", [tp.quantity, tp.spare_part_id]);

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── DESPESAS ─────────────────────────────────────────────────────────────────

// POST /api/suporte/tickets/:id/expenses
router.post("/tickets/:id/expenses", authenticate, upload.single("receipt"), async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const { category, description, amount, expense_date } = req.body;
    const receiptPath = req.file?.path ?? null;

    const result = await dbQuery(
      `INSERT INTO suporte_ticket_expenses
         (ticket_id, category, description, amount, expense_date, receipt_path, created_by)
       VALUES (?,?,?,?,?,?,?)`,
      [Number(req.params.id), category, description, Number(amount),
       expense_date || new Date().toISOString().slice(0, 10), receiptPath, req.user.id_user]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PATCH /api/suporte/tickets/:id/expenses/:expId  (aprovação)
router.patch("/tickets/:id/expenses/:expId", authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user?.cargo)) return res.status(403).json({ ok: false, error: "Apenas admins podem aprovar." });

    const { status } = req.body;
    if (!["aprovado", "rejeitado", "reembolsado"].includes(status)) {
      return res.status(400).json({ ok: false, error: "Status inválido." });
    }
    await dbQuery(
      "UPDATE suporte_ticket_expenses SET status = ?, approved_by = ?, approved_at = NOW() WHERE id = ?",
      [status, req.user.id_user, Number(req.params.expId)]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── CUSTOS DE PARCEIRO ───────────────────────────────────────────────────────

// POST /api/suporte/tickets/:id/partner-costs
router.post("/tickets/:id/partner-costs", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const { partner_id, description, amount } = req.body;
    const result = await dbQuery(
      `INSERT INTO suporte_ticket_partner_costs (ticket_id, partner_id, description, amount, created_by)
       VALUES (?,?,?,?,?)`,
      [Number(req.params.id), partner_id, description, Number(amount), req.user.id_user]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PATCH /api/suporte/tickets/:id/partner-costs/:costId  (aprovação)
router.patch("/tickets/:id/partner-costs/:costId", authenticate, async (req, res) => {
  try {
    if (!isAdmin(req.user?.cargo)) return res.status(403).json({ ok: false, error: "Apenas admins podem aprovar." });

    const { status } = req.body;
    if (!["aprovado", "rejeitado", "reembolsado"].includes(status)) {
      return res.status(400).json({ ok: false, error: "Status inválido." });
    }
    await dbQuery(
      "UPDATE suporte_ticket_partner_costs SET status = ?, approved_by = ?, approved_at = NOW() WHERE id = ?",
      [status, req.user.id_user, Number(req.params.costId)]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── SPARE PARTS CRUD ────────────────────────────────────────────────────────

router.get("/spare-parts", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const parts = await dbQuery("SELECT * FROM suporte_spare_parts ORDER BY pn ASC", []);
    res.json({ ok: true, parts });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post("/spare-parts", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const { pn, description, stock_qty, unit_price, cost_price } = req.body;
    const result = await dbQuery(
      "INSERT INTO suporte_spare_parts (pn, description, stock_qty, unit_price, cost_price) VALUES (?,?,?,?,?)",
      [pn, description, Number(stock_qty) || 0, Number(unit_price) || 0, Number(cost_price) || 0]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.patch("/spare-parts/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const { description, stock_qty, unit_price, cost_price, sap_item_code } = req.body;
    await dbQuery(
      "UPDATE suporte_spare_parts SET description = ?, stock_qty = ?, unit_price = ?, cost_price = ?, sap_item_code = ? WHERE id = ?",
      [description, Number(stock_qty), Number(unit_price), Number(cost_price) || 0, sap_item_code || null, Number(req.params.id)]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.delete("/spare-parts/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    await dbQuery("DELETE FROM suporte_spare_parts WHERE id = ?", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── SPARE PARTS — SAP ───────────────────────────────────────────────────────

// GET /api/suporte/spare-parts/sap-search?pn=ITEM_CODE
// Busca um item no SAP pelo código e retorna custo + descrição
router.get("/spare-parts/sap-search", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const pn = String(req.query.pn ?? "").trim();
    if (!pn) return res.status(400).json({ ok: false, error: "PN obrigatório." });

    const encoded = encodeURIComponent(pn);
    const data = await sapGet(
      `/Items('${encoded}')?$select=ItemCode,ItemName,AvgStdPrice,MovingAveragePrice`
    );
    const cost = Number(data?.AvgStdPrice) || Number(data?.MovingAveragePrice) || 0;
    res.json({ ok: true, sap_item_code: data?.ItemCode, description: data?.ItemName, cost_price: cost });
  } catch (err) {
    const status = err.statusCode === 404 ? 404 : 500;
    res.status(status).json({ ok: false, error: err.statusCode === 404 ? "Item não encontrado no SAP." : err.message });
  }
});

// POST /api/suporte/spare-parts/sincronizar-sap
router.post("/spare-parts/sincronizar-sap", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const result = await sincronizarCustosSparePartsSap();
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/suporte/spare-parts/ultima-sync
router.get("/spare-parts/ultima-sync", authenticate, async (req, res) => {
  try {
    const [row] = await dbQuery(
      "SELECT valor FROM hub_settings WHERE chave = ?",
      ["spare_parts_ultima_sync_sap"]
    );
    res.json({ ok: true, ultima_sync: row?.valor ?? null });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── PARTNERS CRUD ───────────────────────────────────────────────────────────

router.get("/partners", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const partners = await dbQuery("SELECT * FROM suporte_partners ORDER BY name ASC", []);
    res.json({ ok: true, partners });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post("/partners", authenticate, partnerUpload, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const b = req.body;
    const files = req.files ?? {};
    const cartao_cnpj_path    = files.cartao_cnpj?.[0]    ? `/api/uploads/parceiros/${files.cartao_cnpj[0].filename}`    : null;
    const politica_precos_path = files.politica_precos?.[0] ? `/api/uploads/parceiros/${files.politica_precos[0].filename}` : null;

    const result = await dbQuery(
      `INSERT INTO suporte_partners
         (name, contact_name, email, phone, document, city, state,
          endereco, estados_atuacao, obs_regiao, equipe_disponivel,
          tem_engenheiro, nr10, nr35, ferramentas, veiculo_eletrico,
          tipos_servico, cartao_cnpj_path, politica_precos_path,
          site_url, instagram_url, linkedin_url, notes)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        b.name, b.contact_name || null, b.email || null, b.phone || null,
        b.document || null, b.city || null, b.state || null,
        b.endereco || null, b.estados_atuacao || null, b.obs_regiao || null,
        b.equipe_disponivel || null,
        b.tem_engenheiro !== undefined ? Number(b.tem_engenheiro) : null,
        Number(b.nr10) ? 1 : 0, Number(b.nr35) ? 1 : 0,
        b.ferramentas || null,
        Number(b.veiculo_eletrico) ? 1 : 0,
        b.tipos_servico || null,
        cartao_cnpj_path, politica_precos_path,
        b.site_url || null, b.instagram_url || null, b.linkedin_url || null,
        b.notes || null,
      ]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.patch("/partners/:id", authenticate, partnerUpload, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const b = req.body;
    const files = req.files ?? {};
    const id = Number(req.params.id);

    // Busca caminhos existentes para manter se não houver novo upload
    const [existing] = await dbQuery(
      "SELECT cartao_cnpj_path, politica_precos_path FROM suporte_partners WHERE id = ?", [id]
    );

    const cartao_cnpj_path    = files.cartao_cnpj?.[0]
      ? `/api/uploads/parceiros/${files.cartao_cnpj[0].filename}`
      : (existing?.cartao_cnpj_path ?? null);
    const politica_precos_path = files.politica_precos?.[0]
      ? `/api/uploads/parceiros/${files.politica_precos[0].filename}`
      : (existing?.politica_precos_path ?? null);

    await dbQuery(
      `UPDATE suporte_partners SET
         name=?, contact_name=?, email=?, phone=?, document=?, city=?, state=?,
         endereco=?, estados_atuacao=?, obs_regiao=?, equipe_disponivel=?,
         tem_engenheiro=?, nr10=?, nr35=?, ferramentas=?, veiculo_eletrico=?,
         tipos_servico=?, cartao_cnpj_path=?, politica_precos_path=?,
         site_url=?, instagram_url=?, linkedin_url=?, notes=?, active=?
       WHERE id=?`,
      [
        b.name, b.contact_name || null, b.email || null, b.phone || null,
        b.document || null, b.city || null, b.state || null,
        b.endereco || null, b.estados_atuacao || null, b.obs_regiao || null,
        b.equipe_disponivel || null,
        b.tem_engenheiro !== undefined && b.tem_engenheiro !== "" ? Number(b.tem_engenheiro) : null,
        Number(b.nr10) ? 1 : 0, Number(b.nr35) ? 1 : 0,
        b.ferramentas || null,
        Number(b.veiculo_eletrico) ? 1 : 0,
        b.tipos_servico || null,
        cartao_cnpj_path, politica_precos_path,
        b.site_url || null, b.instagram_url || null, b.linkedin_url || null,
        b.notes || null,
        b.active !== undefined ? Number(b.active) : 1,
        id,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.delete("/partners/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    await dbQuery("DELETE FROM suporte_partners WHERE id = ?", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── RESOURCES CRUD ──────────────────────────────────────────────────────────

router.get("/resources", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const resources = await dbQuery("SELECT * FROM suporte_resources WHERE active = 1 ORDER BY name ASC", []);
    res.json({ ok: true, resources });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post("/resources", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const { name, type, identifier, description } = req.body;
    const result = await dbQuery(
      "INSERT INTO suporte_resources (name, type, identifier, description) VALUES (?,?,?,?)",
      [name, type, identifier || null, description || null]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.patch("/resources/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const { name, type, identifier, description, active } = req.body;
    await dbQuery(
      "UPDATE suporte_resources SET name=?, type=?, identifier=?, description=?, active=? WHERE id=?",
      [name, type, identifier || null, description || null, active !== undefined ? active : 1, Number(req.params.id)]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── RESERVAS ────────────────────────────────────────────────────────────────

router.get("/reservations", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const reservations = await dbQuery(
      `SELECT rr.*, r.name AS resource_name, r.type AS resource_type, r.identifier,
              u.nome AS user_nome, t.public_code
       FROM suporte_resource_reservations rr
       JOIN suporte_resources r ON r.id = rr.resource_id
       JOIN users u ON u.id_user = rr.user_id
       LEFT JOIN suporte_tickets t ON t.id = rr.ticket_id
       ORDER BY rr.starts_at ASC`,
      []
    );
    res.json({ ok: true, reservations });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post("/reservations", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const { resource_id, ticket_id, starts_at, ends_at, notes } = req.body;
    if (new Date(ends_at) <= new Date(starts_at)) {
      return res.status(400).json({ ok: false, error: "ends_at deve ser após starts_at." });
    }
    const result = await dbQuery(
      `INSERT INTO suporte_resource_reservations (resource_id, user_id, ticket_id, starts_at, ends_at, notes)
       VALUES (?,?,?,?,?,?)`,
      [resource_id, req.user.id_user, ticket_id || null, starts_at, ends_at, notes || null]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.delete("/reservations/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    await dbQuery("DELETE FROM suporte_resource_reservations WHERE id = ?", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── ATTACHMENTS ─────────────────────────────────────────────────────────────

// GET /api/suporte/attachments/:id  — serve o arquivo autenticado
router.get("/attachments/:id", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const [att] = await dbQuery(
      "SELECT * FROM suporte_ticket_attachments WHERE id = ?",
      [Number(req.params.id)]
    );
    if (!att) return res.status(404).json({ ok: false, error: "Arquivo não encontrado." });
    if (!fs.existsSync(att.storage_path)) {
      return res.status(404).json({ ok: false, error: "Arquivo não encontrado no disco." });
    }
    res.setHeader("Content-Type", att.mime_type || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(att.file_name)}"`);
    fs.createReadStream(att.storage_path).pipe(res);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── NPS ─────────────────────────────────────────────────────────────────────

// POST /api/suporte/nps  (público — sem auth)
router.post("/nps", async (req, res) => {
  try {
    const { ticket_id, score, comment } = req.body;
    const sc = Number(score);
    if (!ticket_id || isNaN(sc) || sc < 0 || sc > 10) {
      return res.status(400).json({ ok: false, error: "Dados inválidos." });
    }
    const result = await dbQuery(
      "INSERT INTO suporte_nps_responses (ticket_id, score, comment) VALUES (?,?,?)",
      [ticket_id, sc, comment || null]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── STAFF ───────────────────────────────────────────────────────────────────

router.get("/staff", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });
    const staff = await dbQuery(
      "SELECT id_user, nome, email, cargo FROM users WHERE ativo = 1 AND senha IS NOT NULL ORDER BY nome ASC",
      []
    );
    res.json({ ok: true, staff });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── RELATÓRIOS ───────────────────────────────────────────────────────────────

router.get("/reports", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false, error: "Sem permissão." });

    const [
      [{ total_abertos }],
      [{ sem_responsavel }],
      [{ total_fechados }],
      [{ nps_medio }],
      porEtapa,
      custoTotal,
    ] = await Promise.all([
      dbQuery("SELECT COUNT(*) AS total_abertos FROM suporte_tickets WHERE stage != 'fechado'", []),
      dbQuery("SELECT COUNT(*) AS sem_responsavel FROM suporte_tickets WHERE assignee_id IS NULL AND stage != 'fechado'", []),
      dbQuery("SELECT COUNT(*) AS total_fechados FROM suporte_tickets WHERE stage = 'fechado'", []),
      dbQuery("SELECT ROUND(AVG(score), 1) AS nps_medio FROM suporte_nps_responses", []),
      dbQuery("SELECT stage, COUNT(*) AS total FROM suporte_tickets GROUP BY stage", []),
      dbQuery(
        `SELECT
           COALESCE(SUM(tp.quantity * tp.unit_price), 0)  AS custo_pecas,
           COALESCE((SELECT SUM(amount) FROM suporte_ticket_expenses   WHERE status = 'aprovado'), 0) AS custo_despesas,
           COALESCE((SELECT SUM(amount) FROM suporte_ticket_partner_costs WHERE status = 'aprovado'), 0) AS custo_parceiros
         FROM suporte_ticket_parts tp`,
        []
      ),
    ]);

    res.json({
      ok: true,
      kpis: { total_abertos, sem_responsavel, total_fechados, nps_medio },
      por_etapa: porEtapa,
      custo_total: custoTotal[0],
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── HELPERS INTERNOS ─────────────────────────────────────────────────────────

function isPosvAdm(cargo) {
  return ["admin", "ti", "adm_posvendas", "coord_posvendas"].includes(cargo);
}

async function notificarAdmPosvendas(ticketId, mensagem, db2) {
  try {
    const admins = await db2(
      `SELECT id_user FROM users WHERE cargo IN ('admin','ti','adm_posvendas','coord_posvendas') AND ativo = 1`,
      []
    );
    await notificarVarios(admins.map((u) => u.id_user), {
      tipo: "suporte",
      titulo: "Ticket requer atenção",
      mensagem,
      link: `/suporte/tickets/${ticketId}`,
    });
  } catch (e) {
    console.warn("⚠️ notificarAdmPosvendas:", e.message);
  }
}

async function notificarUsuario(userId, titulo, mensagem, link, _db2) {
  try {
    await notificar(userId, { tipo: "suporte", titulo, mensagem, link: link || null });
  } catch (e) {
    console.warn("⚠️ notificarUsuario:", e.message);
  }
}

const CAMPOS_OBRIGATORIOS_NOVO = {
  customer_name: "Nome/Razão Social",
  customer_document: "CPF/CNPJ",
  customer_address: "Endereço do cliente",
  product_pn: "PN do item",
  product_description: "Descrição do item",
  problem_type: "Tipo de problema",
  problem_description: "Descrição do problema",
};

async function acionarNotificacoesNovo(ticketId, db2) {
  const [ticket] = await db2("SELECT * FROM suporte_tickets WHERE id = ?", [ticketId]);
  if (!ticket || ticket.stage !== "novo") return;

  const faltando = Object.entries(CAMPOS_OBRIGATORIOS_NOVO)
    .filter(([k]) => !String(ticket[k] || "").trim())
    .map(([, label]) => label);

  const link = `/suporte/tickets/${ticketId}`;

  if (faltando.length > 0) {
    const msg = `Ticket ${ticket.public_code} com campos em falta: ${faltando.join(", ")}.`;
    await notificarAdmPosvendas(ticketId, msg, db2);
    if (ticket.assignee_id) {
      await notificarUsuario(ticket.assignee_id, "Ticket com campos incompletos", msg, link, db2);
    }
  }

  if (!ticket.assignee_id) {
    await notificarAdmPosvendas(ticketId, `Ticket ${ticket.public_code} sem responsável. Defina o proprietário.`, db2);
  }

  // Auto-completa atividade de campos_obrigatorios se tudo ok
  if (faltando.length === 0) {
    const [ativ] = await db2(
      `SELECT at.id FROM suporte_atividades_template at
       JOIN suporte_etapas e ON e.id = at.etapa_id
       WHERE e.slug = 'novo' AND at.tipo = 'campos_obrigatorios' AND at.ativa = 1 LIMIT 1`,
      []
    );
    if (ativ) {
      await db2(
        `INSERT INTO suporte_atividades_resposta (ticket_id, atividade_id, concluida, resposta, concluido_por, concluido_em)
         VALUES (?, ?, 1, '{"auto":true}', NULL, NOW())
         ON DUPLICATE KEY UPDATE concluida = 1, atualizado_em = NOW()`,
        [ticketId, ativ.id]
      );
    }
  }
}

async function getAtividadesComRespostas(ticketId, etapaSlug, db2) {
  return db2(
    `SELECT at.id, at.ordem, at.label, at.tipo, at.config, at.obrigatoria,
            r.concluida, r.resposta, r.concluido_por, r.concluido_em
     FROM suporte_atividades_template at
     JOIN suporte_etapas e ON e.id = at.etapa_id
     LEFT JOIN suporte_atividades_resposta r ON r.atividade_id = at.id AND r.ticket_id = ?
     WHERE e.slug = ? AND at.ativa = 1
     ORDER BY at.ordem ASC`,
    [ticketId, etapaSlug]
  );
}

// ─── ATIVIDADES DO TICKET ─────────────────────────────────────────────────────

// GET /api/suporte/tickets/:id/atividades
router.get("/tickets/:id/atividades", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const id = Number(req.params.id);
    const [ticket] = await dbQuery("SELECT stage, em_garantia FROM suporte_tickets WHERE id = ?", [id]);
    if (!ticket) return res.status(404).json({ ok: false, error: "Ticket não encontrado." });
    const atividades = await getAtividadesComRespostas(id, ticket.stage, dbQuery);
    res.json({ ok: true, atividades, em_garantia: ticket.em_garantia });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/tickets/:id/atividades/:atividadeId/responder
router.post("/tickets/:id/atividades/:atividadeId/responder", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const ticketId = Number(req.params.id);
    const atividadeId = Number(req.params.atividadeId);
    const { resposta, concluida } = req.body;

    const [ativ] = await dbQuery(
      "SELECT id, label, tipo, config FROM suporte_atividades_template WHERE id = ?",
      [atividadeId]
    );
    if (!ativ) return res.status(404).json({ ok: false, error: "Atividade não encontrada." });

    const config = ativ.config ? (typeof ativ.config === "string" ? JSON.parse(ativ.config) : ativ.config) : {};
    if (config.restrito_adm && !await canEditSuporte(req.user)) {
      return res.status(403).json({ ok: false, error: "Apenas administração de pós-vendas pode completar esta atividade." });
    }

    const concluida_ = concluida === true || concluida === 1 ? 1 : 0;
    await dbQuery(
      `INSERT INTO suporte_atividades_resposta (ticket_id, atividade_id, concluida, resposta, concluido_por, concluido_em)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE concluida = VALUES(concluida), resposta = VALUES(resposta),
         concluido_por = VALUES(concluido_por), concluido_em = VALUES(concluido_em), atualizado_em = NOW()`,
      [ticketId, atividadeId, concluida_, JSON.stringify(resposta ?? null), req.user.id_user]
    );

    if (concluida_) {
      const metadataEvento = { tipo: ativ.tipo, resposta: resposta ?? null };
      await dbQuery(
        `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content, metadata) VALUES (?,?,?,?,?)`,
        [ticketId, req.user.id_user, "atividade_concluida", `Atividade concluída: ${ativ.label}`, JSON.stringify(metadataEvento)]
      );
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/tickets/:id/atividades/upload
router.post("/tickets/:id/atividades/:atividadeId/upload", authenticate, upload.array("files", 5), async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const ticketId = Number(req.params.id);
    const atividadeId = Number(req.params.atividadeId);
    const files = (req.files || []).map((f) => ({
      path: `/uploads/suporte/${f.filename}`,
      name: f.originalname,
      mime: f.mimetype,
      size: f.size,
    }));
    // Merge com resposta existente
    const [existing] = await dbQuery(
      "SELECT resposta FROM suporte_atividades_resposta WHERE ticket_id = ? AND atividade_id = ?",
      [ticketId, atividadeId]
    );
    const prev = existing?.resposta ? (typeof existing.resposta === "string" ? JSON.parse(existing.resposta) : existing.resposta) : {};
    const novosArquivos = [...(prev.arquivos || []), ...files];
    await dbQuery(
      `INSERT INTO suporte_atividades_resposta (ticket_id, atividade_id, concluida, resposta, concluido_por, concluido_em)
       VALUES (?, ?, 0, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE resposta = VALUES(resposta), concluido_por = VALUES(concluido_por), concluido_em = VALUES(concluido_em)`,
      [ticketId, atividadeId, JSON.stringify({ ...prev, arquivos: novosArquivos }), req.user.id_user]
    );
    res.json({ ok: true, arquivos: novosArquivos });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── MODIFICAR PATCH DE STAGE PARA CHECAR ATIVIDADES ─────────────────────────
// POST /api/suporte/tickets/:id/avancar-etapa  (substitui drag no kanban para mudança com validação)
router.post("/tickets/:id/avancar-etapa", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const id = Number(req.params.id);
    const { stage: novaEtapa } = req.body;
    if (!novaEtapa) return res.status(400).json({ ok: false, error: "Stage obrigatório." });

    const [ticket] = await dbQuery("SELECT * FROM suporte_tickets WHERE id = ?", [id]);
    if (!ticket) return res.status(404).json({ ok: false, error: "Ticket não encontrado." });

    // Tickets legados (carga inicial): sem nenhuma resposta de atividade → avança sem validação
    const [{ total_respostas }] = await dbQuery(
      `SELECT COUNT(*) AS total_respostas FROM suporte_atividades_resposta WHERE ticket_id = ?`,
      [id]
    );

    if (Number(total_respostas) > 0) {
      // Verifica atividades obrigatórias pendentes na etapa atual
      const pendentes = await dbQuery(
        `SELECT at.label FROM suporte_atividades_template at
         JOIN suporte_etapas e ON e.id = at.etapa_id
         LEFT JOIN suporte_atividades_resposta r ON r.atividade_id = at.id AND r.ticket_id = ?
         WHERE e.slug = ? AND at.obrigatoria = 1 AND at.ativa = 1
           AND (r.concluida IS NULL OR r.concluida = 0)`,
        [id, ticket.stage]
      );
      if (pendentes.length > 0) {
        return res.status(422).json({
          ok: false,
          error: "Existem atividades obrigatórias pendentes nesta etapa.",
          pendentes: pendentes.map((p) => p.label),
        });
      }
    }

    let effectiveAssigneeId = ticket.assignee_id;

    // Ao entrar em pesquisa_satisfacao, atribui automaticamente à Amanda Souza
    if (novaEtapa === "pesquisa_satisfacao") {
      const [amanda] = await dbQuery(
        "SELECT id_user FROM users WHERE nome LIKE '%Amanda%' AND nome LIKE '%Souza%' AND ativo = 1 LIMIT 1",
        []
      );
      if (amanda) {
        effectiveAssigneeId = amanda.id_user;
        await dbQuery("UPDATE suporte_tickets SET assignee_id = ? WHERE id = ?", [amanda.id_user, id]);
      }
    }

    if (!effectiveAssigneeId && novaEtapa !== "novo") {
      return res.status(400).json({ ok: false, error: "Atribua um responsável antes de mudar a etapa." });
    }

    const closedAt = novaEtapa === "fechado" ? new Date() : null;
    await dbQuery("UPDATE suporte_tickets SET stage = ?, closed_at = ? WHERE id = ?", [novaEtapa, closedAt, id]);
    await dbQuery(
      `INSERT INTO suporte_ticket_events (ticket_id, user_id, event_type, content) VALUES (?,?,?,?)`,
      [id, req.user.id_user, "mudanca_etapa", `Movido para ${novaEtapa}`]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── SPARE PART REQUESTS ──────────────────────────────────────────────────────

// GET /api/suporte/spare-part-requests  (admin vê todas as pendentes)
router.get("/spare-part-requests", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const requests = await dbQuery(
      `SELECT r.*, t.public_code, u.nome AS criado_por_nome
       FROM suporte_spare_part_requests r
       JOIN suporte_tickets t ON t.id = r.ticket_id
       LEFT JOIN users u ON u.id_user = r.criado_por
       WHERE r.status = 'pendente'
       ORDER BY r.criado_em DESC`,
      []
    );
    res.json({ ok: true, requests });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/tickets/:id/spare-part-requests
router.post("/tickets/:id/spare-part-requests", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const ticketId = Number(req.params.id);
    const { atividade_id, descricao } = req.body;
    if (!descricao?.trim()) return res.status(400).json({ ok: false, error: "Descrição obrigatória." });
    const result = await dbQuery(
      `INSERT INTO suporte_spare_part_requests (ticket_id, atividade_id, descricao, criado_por) VALUES (?,?,?,?)`,
      [ticketId, atividade_id || null, descricao.trim(), req.user.id_user]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PATCH /api/suporte/spare-part-requests/:id  (admin aprova/recusa)
router.patch("/spare-part-requests/:id", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const { status } = req.body;
    if (!["aprovado", "recusado"].includes(status)) return res.status(400).json({ ok: false });
    await dbQuery("UPDATE suporte_spare_part_requests SET status = ? WHERE id = ?", [status, Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── ORÇAMENTOS ───────────────────────────────────────────────────────────────

// GET /api/suporte/tickets/:id/orcamento
router.get("/tickets/:id/orcamento", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const ticketId = Number(req.params.id);
    const [orcamento] = await dbQuery(
      `SELECT o.*, u.nome AS criado_por_nome, a.nome AS aprovado_por_nome
       FROM suporte_orcamentos o
       LEFT JOIN users u ON u.id_user = o.criado_por
       LEFT JOIN users a ON a.id_user = o.aprovado_por
       WHERE o.ticket_id = ?
       ORDER BY o.criado_em DESC LIMIT 1`,
      [ticketId]
    );
    if (!orcamento) return res.json({ ok: true, orcamento: null });
    const itens = await dbQuery(
      `SELECT oi.*, sp.pn, sp.description AS sp_description, sp.stock_qty
       FROM suporte_orcamento_itens oi
       LEFT JOIN suporte_spare_parts sp ON sp.id = oi.spare_part_id
       WHERE oi.orcamento_id = ?`,
      [orcamento.id]
    );
    res.json({ ok: true, orcamento: { ...orcamento, itens } });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/tickets/:id/orcamento  (cria ou substitui rascunho)
router.post("/tickets/:id/orcamento", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const ticketId = Number(req.params.id);
    const { itens, frete, observacoes } = req.body;

    const [ticket] = await dbQuery("SELECT em_garantia FROM suporte_tickets WHERE id = ?", [ticketId]);
    if (!ticket) return res.status(404).json({ ok: false, error: "Ticket não encontrado." });

    // Cancela rascunhos anteriores
    await dbQuery(
      "UPDATE suporte_orcamentos SET status = 'recusado' WHERE ticket_id = ? AND status = 'rascunho'",
      [ticketId]
    );

    const result = await dbQuery(
      `INSERT INTO suporte_orcamentos (ticket_id, frete, observacoes, criado_por, status) VALUES (?,?,?,?,'rascunho')`,
      [ticketId, Number(frete) || 0, observacoes || null, req.user.id_user]
    );
    const orcId = result.insertId;

    for (const item of (itens || [])) {
      let costPrice = Number(item.cost_price) || 0;
      if (item.spare_part_id && !item.cost_price) {
        const [sp] = await dbQuery("SELECT cost_price FROM suporte_spare_parts WHERE id = ?", [item.spare_part_id]);
        if (sp) costPrice = Number(sp.cost_price);
      }
      await dbQuery(
        `INSERT INTO suporte_orcamento_itens (orcamento_id, spare_part_id, descricao, quantidade, unit_price, cost_price)
         VALUES (?,?,?,?,?,?)`,
        [orcId, item.spare_part_id || null, item.descricao, Number(item.quantidade) || 1,
         Number(item.unit_price) || 0, costPrice]
      );
    }

    res.json({ ok: true, id: orcId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/tickets/:id/orcamento/submeter  (envia para aprovação)
router.post("/tickets/:id/orcamento/submeter", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const ticketId = Number(req.params.id);
    const [orc] = await dbQuery(
      "SELECT id FROM suporte_orcamentos WHERE ticket_id = ? AND status = 'rascunho' ORDER BY criado_em DESC LIMIT 1",
      [ticketId]
    );
    if (!orc) return res.status(404).json({ ok: false, error: "Nenhum rascunho encontrado." });
    await dbQuery("UPDATE suporte_orcamentos SET status = 'aguardando_aprovacao' WHERE id = ?", [orc.id]);
    // Notifica admins
    await notificarAdmPosvendas(ticketId, `Orçamento do ticket aguarda aprovação.`, dbQuery);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/orcamentos/:id/aprovar
router.post("/orcamentos/:id/aprovar", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    await dbQuery(
      "UPDATE suporte_orcamentos SET status = 'aprovado', aprovado_por = ?, aprovado_em = NOW() WHERE id = ?",
      [req.user.id_user, Number(req.params.id)]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/orcamentos/:id/recusar
router.post("/orcamentos/:id/recusar", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    await dbQuery("UPDATE suporte_orcamentos SET status = 'recusado' WHERE id = ?", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── ETAPAS & ATIVIDADES TEMPLATE (CRUD ADMIN) ───────────────────────────────

// GET /api/suporte/etapas
router.get("/etapas", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const etapas = await dbQuery(
      `SELECT e.*, COUNT(at.id) AS total_atividades
       FROM suporte_etapas e
       LEFT JOIN suporte_atividades_template at ON at.etapa_id = e.id AND at.ativa = 1
       GROUP BY e.id ORDER BY e.ordem ASC`,
      []
    );
    res.json({ ok: true, etapas });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// GET /api/suporte/etapas/:slug/atividades
router.get("/etapas/:slug/atividades", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const atividades = await dbQuery(
      `SELECT at.* FROM suporte_atividades_template at
       JOIN suporte_etapas e ON e.id = at.etapa_id
       WHERE e.slug = ? AND at.ativa = 1 ORDER BY at.ordem ASC`,
      [req.params.slug]
    );
    res.json({ ok: true, atividades });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/etapas
router.post("/etapas", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const { label, cor } = req.body;
    if (!label?.trim()) return res.status(400).json({ ok: false, error: "Label obrigatório." });
    const slug = label.trim().toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
    const [existing] = await dbQuery("SELECT id FROM suporte_etapas WHERE slug = ?", [slug]);
    if (existing) return res.status(409).json({ ok: false, error: "Já existe uma etapa com este slug." });
    const [{ maxOrdem }] = await dbQuery("SELECT COALESCE(MAX(ordem), 0) AS maxOrdem FROM suporte_etapas", []);
    const result = await dbQuery(
      "INSERT INTO suporte_etapas (slug, label, ordem, cor, ativa) VALUES (?, ?, ?, ?, 1)",
      [slug, label.trim(), Number(maxOrdem) + 1, cor || "bg-gray-100 text-gray-700"]
    );
    res.json({ ok: true, id: result.insertId, slug });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PATCH /api/suporte/etapas/:id  (atualiza label e/ou ordem)
router.patch("/etapas/:id", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const { label, ordem } = req.body;
    const fields = [];
    const values = [];
    if (label !== undefined) { fields.push("label = ?"); values.push(label); }
    if (ordem !== undefined) { fields.push("ordem = ?"); values.push(Number(ordem)); }
    if (!fields.length) return res.status(400).json({ ok: false });
    values.push(Number(req.params.id));
    await dbQuery(`UPDATE suporte_etapas SET ${fields.join(", ")} WHERE id = ?`, values);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// POST /api/suporte/etapas/:slug/atividades
router.post("/etapas/:slug/atividades", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const { label, tipo, config, obrigatoria, ordem } = req.body;
    const [etapa] = await dbQuery("SELECT id FROM suporte_etapas WHERE slug = ?", [req.params.slug]);
    if (!etapa) return res.status(404).json({ ok: false });
    const result = await dbQuery(
      `INSERT INTO suporte_atividades_template (etapa_id, label, tipo, config, obrigatoria, ordem)
       VALUES (?,?,?,?,?,?)`,
      [etapa.id, label, tipo, config ? JSON.stringify(config) : null,
       obrigatoria !== false ? 1 : 0, Number(ordem) || 99]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// PATCH /api/suporte/atividades-template/:id
router.patch("/atividades-template/:id", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const { label, tipo, config, obrigatoria, ordem, ativa } = req.body;
    const fields = [];
    const values = [];
    if (label !== undefined)      { fields.push("label = ?");      values.push(label); }
    if (tipo !== undefined)       { fields.push("tipo = ?");       values.push(tipo); }
    if (config !== undefined)     { fields.push("config = ?");     values.push(JSON.stringify(config)); }
    if (obrigatoria !== undefined){ fields.push("obrigatoria = ?");values.push(obrigatoria ? 1 : 0); }
    if (ordem !== undefined)      { fields.push("ordem = ?");      values.push(Number(ordem)); }
    if (ativa !== undefined)      { fields.push("ativa = ?");      values.push(ativa ? 1 : 0); }
    if (!fields.length) return res.status(400).json({ ok: false });
    values.push(Number(req.params.id));
    await dbQuery(`UPDATE suporte_atividades_template SET ${fields.join(", ")} WHERE id = ?`, values);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// DELETE /api/suporte/atividades-template/:id
router.delete("/atividades-template/:id", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    await dbQuery("UPDATE suporte_atividades_template SET ativa = 0 WHERE id = ?", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── TOGGLE GARANTIA ─────────────────────────────────────────────────────────
router.patch("/tickets/:id/garantia", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const { em_garantia } = req.body;
    await dbQuery("UPDATE suporte_tickets SET em_garantia = ? WHERE id = ?",
      [em_garantia ? 1 : 0, Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── SPARE PARTS (override com cost_price) ───────────────────────────────────
// Nota: o PATCH /spare-parts/:id já existe acima — adicionamos cost_price e sap_item_code aqui via endpoint separado
router.patch("/spare-parts/:id/custo", authenticate, async (req, res) => {
  try {
    if (!await canEditSuporte(req.user)) return res.status(403).json({ ok: false });
    const { cost_price, sap_item_code } = req.body;
    await dbQuery(
      "UPDATE suporte_spare_parts SET cost_price = ?, sap_item_code = ? WHERE id = ?",
      [Number(cost_price) || 0, sap_item_code || null, Number(req.params.id)]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── PDF DO ORÇAMENTO ─────────────────────────────────────────────────────────

function montarHtmlOrcamentoSuporte({ ticket, orcamento, itens }) {
  const logoBase64 = (() => {
    try { return "data:image/png;base64," + fs.readFileSync(logoSuportePath).toString("base64"); } catch { return null; }
  })();
  const fmt = (v) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);
  const fmtDate = (d) => d ? new Date(d).toLocaleDateString("pt-BR") : "—";
  const totalItens = itens.reduce((s, i) => s + Number(i.unit_price) * Number(i.quantidade), 0);
  const total = totalItens + Number(orcamento.frete || 0);
  const linhas = itens.map((i) => `
    <tr>
      <td>${i.pn || "—"}</td>
      <td>${i.descricao}</td>
      <td class="center">${i.quantidade}</td>
      <td class="right">${fmt(i.unit_price)}</td>
      <td class="right">${fmt(Number(i.unit_price) * Number(i.quantidade))}</td>
    </tr>`).join("");

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"/>
  <title>Orçamento de Suporte</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 12px; color: #222; padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; border-bottom: 2px solid #e5e7eb; padding-bottom: 16px; }
    .logo img { height: 48px; }
    .title { font-size: 20px; font-weight: bold; color: #1a1a2e; }
    .subtitle { color: #6b7280; font-size: 11px; margin-top: 2px; }
    .section { margin-bottom: 20px; }
    .section-title { font-size: 11px; font-weight: bold; text-transform: uppercase; color: #6b7280; letter-spacing: 0.05em; margin-bottom: 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .field label { font-size: 10px; color: #9ca3af; display: block; }
    .field span { font-size: 12px; font-weight: 500; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f3f4f6; text-align: left; padding: 8px; font-size: 11px; color: #374151; }
    td { padding: 7px 8px; border-bottom: 1px solid #f3f4f6; }
    .center { text-align: center; }
    .right { text-align: right; }
    .totals { margin-top: 8px; text-align: right; }
    .totals table { width: 280px; margin-left: auto; }
    .totals td { border: none; padding: 4px 8px; }
    .total-final { font-weight: bold; font-size: 14px; color: #1a1a2e; }
    .obs { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px; color: #374151; }
    .garantia-badge { display: inline-block; padding: 2px 8px; border-radius: 12px; font-size: 10px; font-weight: bold;
      background: ${orcamento.em_garantia ? "#dcfce7" : "#fef9c3"}; color: ${orcamento.em_garantia ? "#166534" : "#92400e"}; }
  </style></head><body>
  <div class="header">
    <div class="logo">${logoBase64 ? `<img src="${logoBase64}" alt="Teison Brasil"/>` : "<strong>TEISON BRASIL</strong>"}</div>
    <div style="text-align:right">
      <div class="title">Orçamento de Suporte Técnico</div>
      <div class="subtitle">Ticket ${ticket.public_code} · Emitido em ${fmtDate(orcamento.criado_em)}</div>
      <div style="margin-top:4px"><span class="garantia-badge">${ticket.em_garantia ? "Em Garantia" : "Fora de Garantia"}</span></div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Dados do Cliente</div>
    <div class="grid2">
      <div class="field"><label>Nome / Razão Social</label><span>${ticket.customer_name}</span></div>
      <div class="field"><label>CPF / CNPJ</label><span>${ticket.customer_document}</span></div>
      <div class="field"><label>E-mail</label><span>${ticket.customer_email || "—"}</span></div>
      <div class="field"><label>Telefone</label><span>${ticket.customer_phone || "—"}</span></div>
      <div class="field" style="grid-column:span 2"><label>Endereço</label><span>${ticket.customer_address}</span></div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Produto</div>
    <div class="grid2">
      <div class="field"><label>PN</label><span>${ticket.product_pn}</span></div>
      <div class="field"><label>Descrição</label><span>${ticket.product_description}</span></div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Itens do Orçamento</div>
    <table>
      <thead><tr><th>PN</th><th>Descrição</th><th class="center">Qtd</th><th class="right">Unit.</th><th class="right">Total</th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>
    <div class="totals">
      <table>
        <tr><td>Subtotal</td><td class="right">${fmt(totalItens)}</td></tr>
        <tr><td>Frete</td><td class="right">${fmt(orcamento.frete)}</td></tr>
        <tr class="total-final"><td><strong>Total</strong></td><td class="right"><strong>${fmt(total)}</strong></td></tr>
      </table>
    </div>
  </div>

  ${orcamento.observacoes ? `<div class="section"><div class="section-title">Observações</div><div class="obs">${orcamento.observacoes}</div></div>` : ""}
  </body></html>`;
}

// GET /api/suporte/orcamentos/:id/pdf
router.get("/orcamentos/:id/pdf", authenticate, async (req, res) => {
  try {
    if (!await isStaff(req.user)) return res.status(403).json({ ok: false });
    const orcId = Number(req.params.id);
    const [orc] = await dbQuery(
      `SELECT o.*, t.public_code, t.customer_name, t.customer_document, t.customer_email,
              t.customer_phone, t.customer_address, t.product_pn, t.product_description, t.em_garantia
       FROM suporte_orcamentos o
       JOIN suporte_tickets t ON t.id = o.ticket_id
       WHERE o.id = ?`,
      [orcId]
    );
    if (!orc) return res.status(404).json({ ok: false });
    if (orc.status !== "aprovado" && !await canEditSuporte(req.user)) {
      return res.status(403).json({ ok: false, error: "Orçamento ainda não aprovado." });
    }
    const itens = await dbQuery(
      `SELECT oi.*, sp.pn FROM suporte_orcamento_itens oi LEFT JOIN suporte_spare_parts sp ON sp.id = oi.spare_part_id WHERE oi.orcamento_id = ?`,
      [orcId]
    );
    const html = montarHtmlOrcamentoSuporte({ ticket: orc, orcamento: orc, itens });
    const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    const pdf = await page.pdf({ format: "A4", printBackground: true, margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" } });
    await browser.close();
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="orcamento-${orc.public_code}.pdf"` });
    res.send(Buffer.from(pdf));
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── Configurações do painel (compartilhadas entre todos os usuários) ──────────

router.get("/config/:chave", authenticate, async (req, res) => {
  try {
    const [[row]] = await db.promise().query(
      "SELECT valor FROM configuracoes WHERE chave = ?",
      [req.params.chave]
    );
    res.json({ ok: true, valor: row?.valor ?? null });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.put("/config/:chave", authenticate, async (req, res) => {
  const { valor } = req.body;
  if (valor === undefined) return res.status(400).json({ ok: false, error: "valor obrigatório" });
  try {
    await db.promise().query(
      `INSERT INTO configuracoes (chave, valor, atualizado_por)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE valor = VALUES(valor), atualizado_por = VALUES(atualizado_por)`,
      [req.params.chave, String(valor), req.user.id_user]
    );
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

export default router;
