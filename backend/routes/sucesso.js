import express from "express";
import db from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import crypto from "crypto";

const router = express.Router();

function q(sql, params = []) {
  return new Promise((resolve, reject) =>
    db.query(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)))
  );
}

function isStaff(cargo) {
  return ["admin", "ti", "suporte", "gestor", "vendedor", "backoffice", "operacoes", "adm_empreendimentos", "analista"].includes(cargo);
}

function slug() {
  return crypto.randomBytes(16).toString("hex");
}

// ─── TEMPLATES ────────────────────────────────────────────────────────────────

router.get("/templates", authenticate, async (req, res) => {
  try {
    const rows = await q(
      `SELECT t.*, u.nome AS criado_por_nome,
              (SELECT COUNT(*) FROM sucesso_nps_campos WHERE template_id = t.id) AS total_campos
       FROM sucesso_nps_templates t
       LEFT JOIN users u ON u.id_user = t.criado_por
       WHERE t.ativo = 1
       ORDER BY t.criado_em DESC`
    );
    res.json({ ok: true, templates: rows });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.post("/templates", authenticate, async (req, res) => {
  try {
    const { nome, descricao } = req.body;
    if (!nome) return res.status(400).json({ ok: false, error: "Nome obrigatório." });
    const r = await q(
      "INSERT INTO sucesso_nps_templates (nome, descricao, criado_por) VALUES (?,?,?)",
      [nome, descricao || null, req.user.id_user]
    );
    res.json({ ok: true, id: r.insertId });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.patch("/templates/:id", authenticate, async (req, res) => {
  try {
    const { nome, descricao } = req.body;
    await q("UPDATE sucesso_nps_templates SET nome=?, descricao=? WHERE id=?",
      [nome, descricao || null, Number(req.params.id)]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.delete("/templates/:id", authenticate, async (req, res) => {
  try {
    await q("UPDATE sucesso_nps_templates SET ativo=0 WHERE id=?", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ─── CAMPOS ───────────────────────────────────────────────────────────────────

router.get("/templates/:id/campos", authenticate, async (req, res) => {
  try {
    const campos = await q(
      "SELECT * FROM sucesso_nps_campos WHERE template_id=? ORDER BY ordem ASC",
      [Number(req.params.id)]
    );
    res.json({ ok: true, campos });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.post("/templates/:id/campos", authenticate, async (req, res) => {
  try {
    const { tipo, label, obrigatorio, config, placeholder } = req.body;
    if (!tipo || !label) return res.status(400).json({ ok: false, error: "tipo e label obrigatórios." });
    const [{ max_ordem }] = await q(
      "SELECT COALESCE(MAX(ordem),0) AS max_ordem FROM sucesso_nps_campos WHERE template_id=?",
      [Number(req.params.id)]
    );
    const r = await q(
      `INSERT INTO sucesso_nps_campos (template_id, ordem, tipo, label, obrigatorio, config, placeholder)
       VALUES (?,?,?,?,?,?,?)`,
      [Number(req.params.id), max_ordem + 1, tipo, label,
       obrigatorio !== false ? 1 : 0,
       config ? JSON.stringify(config) : null,
       placeholder || null]
    );
    res.json({ ok: true, id: r.insertId });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.patch("/campos/:id", authenticate, async (req, res) => {
  try {
    const { label, obrigatorio, config, placeholder, ordem } = req.body;
    await q(
      `UPDATE sucesso_nps_campos SET label=?, obrigatorio=?, config=?, placeholder=?, ordem=? WHERE id=?`,
      [label, obrigatorio ? 1 : 0,
       config ? JSON.stringify(config) : null,
       placeholder || null,
       ordem ?? 0,
       Number(req.params.id)]
    );
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.delete("/campos/:id", authenticate, async (req, res) => {
  try {
    await q("DELETE FROM sucesso_nps_campos WHERE id=?", [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// reordenar campos: body = { ids: [3,1,2] }
router.post("/templates/:id/campos/reordenar", authenticate, async (req, res) => {
  try {
    const { ids } = req.body;
    for (let i = 0; i < ids.length; i++) {
      await q("UPDATE sucesso_nps_campos SET ordem=? WHERE id=?", [i, ids[i]]);
    }
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ─── CLIENTES ─────────────────────────────────────────────────────────────────

router.post("/clientes", authenticate, async (req, res) => {
  try {
    const { nome, cpf_cnpj, telefone, email } = req.body;
    if (!nome || !cpf_cnpj)
      return res.status(400).json({ ok: false, error: "Nome e CPF/CNPJ são obrigatórios." });
    const cpf_cnpj_normalizado = String(cpf_cnpj).replace(/\D/g, "");
    const r = await q(
      "INSERT INTO clientes (nome, cpf_cnpj, cpf_cnpj_normalizado, telefone, email) VALUES (?,?,?,?,?)",
      [nome.trim(), cpf_cnpj.trim(), cpf_cnpj_normalizado, telefone || null, email || null]
    );
    res.json({ ok: true, id: r.insertId });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY")
      return res.status(409).json({ ok: false, error: "CPF/CNPJ já cadastrado." });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get("/clientes", authenticate, async (req, res) => {
  try {
    const { q: busca, page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const where = busca
      ? "WHERE nome LIKE ? OR cpf_cnpj LIKE ? OR email LIKE ?"
      : "";
    const params = busca
      ? [`%${busca}%`, `%${busca}%`, `%${busca}%`]
      : [];
    const [{ total }] = await q(
      `SELECT COUNT(*) AS total FROM clientes ${where}`, params
    );
    const clientes = await q(
      `SELECT id_cliente, nome, cpf_cnpj, telefone, email FROM clientes ${where}
       ORDER BY nome ASC LIMIT ? OFFSET ?`,
      [...params, Number(limit), offset]
    );
    res.json({ ok: true, clientes, total });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ─── ENVIOS ───────────────────────────────────────────────────────────────────

router.post("/envios", authenticate, async (req, res) => {
  try {
    const { template_id, cliente_id } = req.body;
    if (!template_id || !cliente_id)
      return res.status(400).json({ ok: false, error: "template_id e cliente_id obrigatórios." });

    const linkSlug = slug();
    const r = await q(
      `INSERT INTO sucesso_nps_envios (template_id, cliente_id, slug, enviado_por)
       VALUES (?,?,?,?)`,
      [template_id, cliente_id, linkSlug, req.user.id_user]
    );
    res.json({ ok: true, id: r.insertId, slug: linkSlug });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.get("/envios", authenticate, async (req, res) => {
  try {
    const { template_id, status, cliente_id, de, ate } = req.query;
    const wheres = [];
    const params = [];
    if (template_id) { wheres.push("e.template_id=?"); params.push(Number(template_id)); }
    if (status)      { wheres.push("e.status=?");      params.push(status); }
    if (cliente_id)  { wheres.push("e.cliente_id=?");  params.push(Number(cliente_id)); }
    if (de)          { wheres.push("DATE(e.criado_em)>=?"); params.push(de); }
    if (ate)         { wheres.push("DATE(e.criado_em)<=?"); params.push(ate); }
    const where = wheres.length ? `WHERE ${wheres.join(" AND ")}` : "";
    const rows = await q(
      `SELECT e.*, c.nome AS cliente_nome, c.cpf_cnpj, c.email AS cliente_email,
              t.nome AS template_nome, u.nome AS enviado_por_nome
       FROM sucesso_nps_envios e
       JOIN clientes c ON c.id_cliente = e.cliente_id
       JOIN sucesso_nps_templates t ON t.id = e.template_id
       LEFT JOIN users u ON u.id_user = e.enviado_por
       ${where}
       ORDER BY e.criado_em DESC`,
      params
    );
    res.json({ ok: true, envios: rows });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.get("/envios/:id/resposta", authenticate, async (req, res) => {
  try {
    const [resp] = await q(
      "SELECT * FROM sucesso_nps_respostas WHERE envio_id=?", [Number(req.params.id)]
    );
    if (!resp) return res.json({ ok: true, resposta: null, respostas_campos: [] });
    const campos = await q(
      `SELECT rc.valor, c.label, c.tipo, c.ordem
       FROM sucesso_nps_respostas_campos rc
       JOIN sucesso_nps_campos c ON c.id = rc.campo_id
       WHERE rc.resposta_id=?
       ORDER BY c.ordem ASC`,
      [resp.id]
    );
    res.json({ ok: true, resposta: resp, respostas_campos: campos });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ─── DADOS / RELATÓRIOS ───────────────────────────────────────────────────────

router.get("/dados", authenticate, async (req, res) => {
  try {
    const templates = await q(
      `SELECT t.id, t.nome, t.descricao, t.criado_em,
              COUNT(e.id)                                          AS total_enviado,
              SUM(e.status='respondido')                           AS total_respondido,
              SUM(e.status='visualizado')                          AS total_visualizado,
              ROUND(SUM(e.status='respondido')*100/NULLIF(COUNT(e.id),0),1) AS taxa_resposta
       FROM sucesso_nps_templates t
       LEFT JOIN sucesso_nps_envios e ON e.template_id = t.id
       WHERE t.ativo = 1
       GROUP BY t.id
       ORDER BY t.criado_em DESC`
    );
    res.json({ ok: true, templates });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.get("/dados/:id", authenticate, async (req, res) => {
  try {
    const tid = Number(req.params.id);
    const { de, ate, cliente_id } = req.query;

    const [template] = await q("SELECT * FROM sucesso_nps_templates WHERE id=?", [tid]);
    if (!template) return res.status(404).json({ ok: false, error: "Template não encontrado." });

    const campos = await q(
      "SELECT * FROM sucesso_nps_campos WHERE template_id=? ORDER BY ordem ASC", [tid]
    );

    // KPIs
    const wheres = ["e.template_id=?"];
    const kParams = [tid];
    if (de)         { wheres.push("DATE(e.criado_em)>=?"); kParams.push(de); }
    if (ate)        { wheres.push("DATE(e.criado_em)<=?"); kParams.push(ate); }
    if (cliente_id) { wheres.push("e.cliente_id=?");       kParams.push(Number(cliente_id)); }
    const where = `WHERE ${wheres.join(" AND ")}`;

    const [kpis] = await q(
      `SELECT COUNT(*)                                                    AS total_enviado,
              SUM(e.status='respondido')                                  AS total_respondido,
              SUM(e.status='visualizado')                                  AS total_visualizado,
              SUM(e.status='pendente')                                    AS total_pendente,
              ROUND(SUM(e.status='respondido')*100/NULLIF(COUNT(*),0),1)  AS taxa_resposta
       FROM sucesso_nps_envios e ${where}`,
      kParams
    );

    // Média NPS (campo tipo='nps')
    const campoNps = campos.find((c) => c.tipo === "nps");
    let media_nps = null;
    if (campoNps) {
      const [{ media }] = await q(
        `SELECT ROUND(AVG(CAST(rc.valor AS DECIMAL(5,2))),1) AS media
         FROM sucesso_nps_respostas_campos rc
         JOIN sucesso_nps_respostas r ON r.id = rc.resposta_id
         JOIN sucesso_nps_envios e ON e.id = r.envio_id
         WHERE rc.campo_id=? AND e.template_id=?`,
        [campoNps.id, tid]
      );
      media_nps = media;
    }

    // Avaliação média + % satisfação (campo tipo='rating')
    const campoRating = campos.find((c) => c.tipo === "rating");
    let media_avaliacao = null;
    let pct_satisfacao = null;
    if (campoRating) {
      const [row] = await q(
        `SELECT
           ROUND(AVG(CAST(rc.valor AS DECIMAL(5,2))), 1) AS media,
           ROUND(SUM(CASE WHEN CAST(rc.valor AS DECIMAL) >= 4 THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS pct
         FROM sucesso_nps_respostas_campos rc
         JOIN sucesso_nps_respostas r ON r.id = rc.resposta_id
         JOIN sucesso_nps_envios e ON e.id = r.envio_id
         WHERE rc.campo_id=? AND e.template_id=?`,
        [campoRating.id, tid]
      );
      media_avaliacao = row.media;
      pct_satisfacao  = row.pct;
    }

    // Tabela de envios
    const envios = await q(
      `SELECT e.id, e.slug, e.status, e.criado_em, e.visualizado_em, e.respondido_em,
              c.nome AS cliente_nome, c.cpf_cnpj, c.email AS cliente_email
       FROM sucesso_nps_envios e
       JOIN clientes c ON c.id_cliente = e.cliente_id
       ${where}
       ORDER BY e.criado_em DESC`,
      kParams
    );

    res.json({ ok: true, template, campos, kpis: { ...kpis, media_nps, media_avaliacao, pct_satisfacao }, envios });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ─── ANALYTICS ────────────────────────────────────────────────────────────────

router.get("/dados/:id/analytics", authenticate, async (req, res) => {
  try {
    const tid = Number(req.params.id);

    // Funil
    const [funil] = await q(
      `SELECT
         COUNT(*)                                                      AS enviados,
         SUM(status IN ('visualizado','respondido'))                   AS visitas,
         SUM(status = 'respondido')                                    AS respondidos,
         ROUND(SUM(status='respondido')*100/NULLIF(SUM(status IN ('visualizado','respondido')),0),2)
                                                                       AS taxa_conclusao,
         (SELECT ROUND(AVG(r.tempo_segundos))
          FROM sucesso_nps_respostas r
          JOIN sucesso_nps_envios e2 ON e2.id = r.envio_id
          WHERE e2.template_id = ? AND r.tempo_segundos IS NOT NULL)   AS avg_tempo
       FROM sucesso_nps_envios WHERE template_id = ?`,
      [tid, tid]
    );

    // Distribuição por campo (somente respostas com valor preenchido)
    const dist = await q(
      `SELECT rc.campo_id, rc.valor, COUNT(*) AS count
       FROM sucesso_nps_respostas_campos rc
       JOIN sucesso_nps_respostas r  ON r.id  = rc.resposta_id
       JOIN sucesso_nps_envios     e  ON e.id  = r.envio_id
       WHERE e.template_id = ? AND rc.valor IS NOT NULL AND rc.valor != ''
       GROUP BY rc.campo_id, rc.valor
       ORDER BY rc.campo_id, count DESC`,
      [tid]
    );

    // Campos do template
    const campos = await q(
      "SELECT id, label, tipo, obrigatorio FROM sucesso_nps_campos WHERE template_id=? ORDER BY ordem ASC",
      [tid]
    );

    // Total de respostas submetidas
    const [{ total_resp }] = await q(
      `SELECT COUNT(*) AS total_resp
       FROM sucesso_nps_respostas r
       JOIN sucesso_nps_envios e ON e.id = r.envio_id
       WHERE e.template_id = ?`,
      [tid]
    );

    // Campos mais pulados (respostas que existem mas o campo não foi respondido)
    const pulados = await q(
      `SELECT c.id AS campo_id, c.label, c.tipo,
              ? AS total_respostas,
              COUNT(rc.id) AS total_respondido,
              (? - COUNT(rc.id)) AS pulados
       FROM sucesso_nps_campos c
       LEFT JOIN sucesso_nps_respostas_campos rc
         ON rc.campo_id = c.id
         AND rc.valor IS NOT NULL AND rc.valor != ''
         AND rc.resposta_id IN (
           SELECT r.id FROM sucesso_nps_respostas r
           JOIN sucesso_nps_envios e ON e.id = r.envio_id
           WHERE e.template_id = ?
         )
       WHERE c.template_id = ?
       GROUP BY c.id
       HAVING pulados > 0
       ORDER BY pulados DESC`,
      [total_resp, total_resp, tid, tid]
    );

    // Montar distribuição indexada por campo_id
    const distMap = {};
    for (const row of dist) {
      if (!distMap[row.campo_id]) distMap[row.campo_id] = [];
      distMap[row.campo_id].push({ valor: row.valor, count: Number(row.count) });
    }

    const por_campo = campos.map((c) => ({
      campo_id: c.id,
      label: c.label,
      tipo: c.tipo,
      obrigatorio: !!c.obrigatorio,
      distribuicao: distMap[c.id] ?? [],
    }));

    res.json({ ok: true, funil, por_campo, campos_pulados: pulados });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// ─── FORMULÁRIO PÚBLICO ───────────────────────────────────────────────────────

router.get("/formulario/:slug", async (req, res) => {
  try {
    const [envio] = await q(
      `SELECT e.*, t.nome AS template_nome, t.descricao AS template_descricao,
              c.nome AS cliente_nome
       FROM sucesso_nps_envios e
       JOIN sucesso_nps_templates t ON t.id = e.template_id
       JOIN clientes c ON c.id_cliente = e.cliente_id
       WHERE e.slug=?`,
      [req.params.slug]
    );
    if (!envio) return res.status(404).json({ ok: false, error: "Link inválido." });

    const expiraEm = new Date(envio.criado_em);
    expiraEm.setDate(expiraEm.getDate() + 15);
    if (new Date() > expiraEm)
      return res.status(410).json({ ok: false, error: "Este link de pesquisa expirou." });

    if (envio.status === "respondido")
      return res.json({ ok: true, ja_respondido: true });

    const campos = await q(
      "SELECT * FROM sucesso_nps_campos WHERE template_id=? ORDER BY ordem ASC",
      [envio.template_id]
    );

    // Marca como visualizado na primeira vez
    if (envio.status === "pendente") {
      await q(
        "UPDATE sucesso_nps_envios SET status='visualizado', visualizado_em=NOW() WHERE slug=?",
        [req.params.slug]
      );
    }

    res.json({
      ok: true,
      ja_respondido: false,
      envio_id: envio.id,
      template_nome: envio.template_nome,
      template_descricao: envio.template_descricao,
      cliente_nome: envio.cliente_nome,
      campos,
    });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.post("/formulario/:slug/responder", async (req, res) => {
  try {
    const [envio] = await q(
      "SELECT * FROM sucesso_nps_envios WHERE slug=?", [req.params.slug]
    );
    if (!envio) return res.status(404).json({ ok: false, error: "Link inválido." });
    if (envio.status === "respondido")
      return res.status(409).json({ ok: false, error: "Já respondido." });

    const { respostas } = req.body; // { campo_id: valor, ... }

    const r = await q(
      "INSERT INTO sucesso_nps_respostas (envio_id) VALUES (?)", [envio.id]
    );
    const resposta_id = r.insertId;

    for (const [campo_id, valor] of Object.entries(respostas ?? {})) {
      await q(
        "INSERT INTO sucesso_nps_respostas_campos (resposta_id, campo_id, valor) VALUES (?,?,?)",
        [resposta_id, Number(campo_id), String(valor ?? "")]
      );
    }

    const { tempo_segundos } = req.body;
    if (tempo_segundos && Number.isFinite(Number(tempo_segundos))) {
      await q(
        "UPDATE sucesso_nps_respostas SET tempo_segundos=? WHERE id=?",
        [Number(tempo_segundos), resposta_id]
      );
    }

    await q(
      "UPDATE sucesso_nps_envios SET status='respondido', respondido_em=NOW() WHERE id=?",
      [envio.id]
    );

    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// Endpoint usado pelo painel de suporte para listar pesquisas disponíveis
router.get("/nps", authenticate, async (req, res) => {
  try {
    const rows = await q(
      `SELECT id, nome AS titulo FROM sucesso_nps_templates WHERE ativo = 1 ORDER BY criado_em DESC`
    );
    res.json({ ok: true, nps: rows });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

export default router;
