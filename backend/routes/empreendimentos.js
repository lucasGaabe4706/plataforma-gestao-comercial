import express from "express";
import multer from "multer";
import XLSX from "xlsx";
import db from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import {
  listarProjetosSAP,
  debugProjetosSAP,
  normalizarProjeto,
} from "../services/sapEmpreendimentosService.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ─── helpers de import ────────────────────────────────────────────────────────

function normKey(s) {
  return String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

// Mapeia cabeçalho normalizado → campo do banco
const HEADER_MAP = {
  "empreendimento": "empreendimento", "rede": "empreendimento",
  "codigo sap": "codigo_sap", "codigo": "codigo_sap", "subprojeto": "codigo_sap",
  "uf": "uf",
  "cidade": "cidade",
  "endereco": "endereco", "endereço": "endereco",
  "status do ponto": "status_ponto", "status ponto": "status_ponto", "status": "status_ponto",
  "concessionaria": "concessionaria_energia", "concessionaria de energia": "concessionaria_energia",
  "descricao": "descricao_equipamento", "equipamento": "descricao_equipamento", "descricao equipamento": "descricao_equipamento",
  "cpo": "cpo_nome",
  "codigo cpo": "cpo_card_code", "cpo card code": "cpo_card_code",
  "responsavel": "responsavel",
  "vendedor": "vendedor",
  "assinatura": "assinatura_contrato", "assinatura do contrato": "assinatura_contrato",
  "inicio da operacao": "inicio_operacao", "inicio operacao": "inicio_operacao",
  "fim da operacao": "fim_operacao", "fim operacao": "fim_operacao",
  "aluguel": "valor_aluguel", "valor de aluguel": "valor_aluguel", "valor aluguel": "valor_aluguel",
  "status do carregador": "status_carregador", "status carregador": "status_carregador",
  "quantidade": "quantidade_carregadores", "qtd": "quantidade_carregadores",
  "valor do carregador": "valor_venda_carregador", "valor de venda do carregador": "valor_venda_carregador", "valor venda carregador": "valor_venda_carregador",
  "pv": "pv", "pedido de venda": "pv",
  "data de faturamento": "data_faturamento", "faturamento": "data_faturamento",
  "observacao": "observacao", "obs": "observacao",
};

const STATUS_PONTO_MAP = {
  "disponivel para venda": "disponivel_para_venda",
  "disponivel": "disponivel_para_venda",
  "em operacao": "em_operacao",
  "em elaboracao de projeto": "em_elaboracao_projeto",
  "em elaboracao": "em_elaboracao_projeto",
  "negociacao comercial": "negociacao_comercial",
  "negociacao": "negociacao_comercial",
  "inviabilizado": "inviabilizado",
  "aguardando liberacao de uc": "aguardando_liberacao_uc",
  "aguardando uc": "aguardando_liberacao_uc",
  "aguardando aprovacao de projeto": "aguardando_aprovacao_projeto",
  "aguardando aprovacao": "aguardando_aprovacao_projeto",
  "devolucao madero": "devolucao_madero",
  "devolução madero": "devolucao_madero",
  "devolucao": "devolucao_madero",
};

const STATUS_CARREGADOR_MAP = {
  "faturado": "faturado",
  "pendente de compra": "pendente_compra",
  "pendente compra": "pendente_compra",
  "pendente de pv": "pendente_pv",
  "pendente pv": "pendente_pv",
  "estoque teison": "estoque_teison",
  "estoque": "estoque_teison",
};

function parseBRL(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

function parseDate(v) {
  if (!v) return null;
  // Excel serial number
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  // DD/MM/YYYY
  const dmY = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmY) return `${dmY[3]}-${dmY[2].padStart(2, "0")}-${dmY[1].padStart(2, "0")}`;
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return null;
}

function dbQuery(sql, params) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => {
      if (err) reject(err); else resolve(rows);
    });
  });
}

// ─── GET /api/empreendimentos ─────────────────────────────────────────────────
// Lista todos os empreendimentos com contagem de pontos por status
router.get("/", authenticate, async (req, res) => {
  try {
    const rows = await dbQuery(
      `SELECT
         e.id, e.nome, e.card_code, e.card_name, e.sap_abs_entry, e.ativo,
         COUNT(p.id)                                                 AS total_pontos,
         SUM(p.status_ponto = 'em_operacao')                        AS em_operacao,
         SUM(p.status_ponto = 'disponivel_para_venda')              AS disponiveis
       FROM empreendimentos e
       LEFT JOIN empreendimento_pontos p ON p.id_empreendimento = e.id
       WHERE e.ativo = 1
       GROUP BY e.id
       ORDER BY e.nome`,
      []
    );
    res.json({ ok: true, empreendimentos: rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── GET /api/empreendimentos/pontos ─────────────────────────────────────────
// Lista todos os pontos com filtros opcionais
router.get("/pontos", authenticate, async (req, res) => {
  const { id_empreendimento, status_ponto, uf, id_vendedor, status_carregador } = req.query;

  const conditions = [];
  const params = [];

  if (id_empreendimento) { conditions.push("p.id_empreendimento = ?"); params.push(id_empreendimento); }
  if (status_ponto)      { conditions.push("p.status_ponto = ?");      params.push(status_ponto); }
  if (uf)                { conditions.push("p.uf = ?");                 params.push(uf); }
  if (id_vendedor)       { conditions.push("p.id_vendedor = ?");        params.push(id_vendedor); }
  if (status_carregador) { conditions.push("p.status_carregador = ?");  params.push(status_carregador); }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const rows = await dbQuery(
      `SELECT
         p.*,
         e.nome          AS empreendimento_nome,
         u.nome          AS vendedor_nome,
         COUNT(r.id)     AS total_reservas
       FROM empreendimento_pontos p
       JOIN empreendimentos e  ON e.id = p.id_empreendimento
       LEFT JOIN users u       ON u.id_user = p.id_vendedor
       LEFT JOIN ponto_reservas r ON r.id_ponto = p.id AND r.status = 'ativa'
       ${where}
       GROUP BY p.id
       ORDER BY e.nome, p.nome`,
      params
    );
    res.json({ ok: true, pontos: rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── GET /api/empreendimentos/:id/pontos ──────────────────────────────────────
router.get("/:id/pontos", authenticate, async (req, res) => {
  try {
    const rows = await dbQuery(
      `SELECT p.*, u.nome AS vendedor_nome
       FROM empreendimento_pontos p
       LEFT JOIN users u ON u.id_user = p.id_vendedor
       WHERE p.id_empreendimento = ?
       ORDER BY p.nome`,
      [req.params.id]
    );
    res.json({ ok: true, pontos: rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── POST /api/empreendimentos/pontos ─────────────────────────────────────────
router.post("/pontos", authenticate, async (req, res) => {
  const {
    id_empreendimento, codigo_sap, nome, uf, cidade, endereco,
    status_ponto, concessionaria_energia, descricao_equipamento,
    cpo_card_code, cpo_nome, responsavel, id_vendedor,
    assinatura_contrato, inicio_operacao, fim_operacao, valor_aluguel,
    status_carregador, quantidade_carregadores, valor_venda_carregador,
    pv, data_faturamento, observacao,
  } = req.body;

  if (!id_empreendimento) {
    return res.status(400).json({ ok: false, error: "id_empreendimento é obrigatório." });
  }

  try {
    const result = await dbQuery(
      `INSERT INTO empreendimento_pontos
         (id_empreendimento, codigo_sap, nome, uf, cidade, endereco,
          status_ponto, concessionaria_energia, descricao_equipamento,
          cpo_card_code, cpo_nome, responsavel, id_vendedor,
          assinatura_contrato, inicio_operacao, fim_operacao, valor_aluguel,
          status_carregador, quantidade_carregadores, valor_venda_carregador,
          pv, data_faturamento, observacao)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id_empreendimento, codigo_sap ?? null, nome ?? null, uf ?? null, cidade ?? null, endereco ?? null,
        status_ponto ?? "disponivel_para_venda", concessionaria_energia ?? null, descricao_equipamento ?? null,
        cpo_card_code ?? null, cpo_nome ?? null, responsavel ?? null, id_vendedor ?? null,
        assinatura_contrato ?? null, inicio_operacao ?? null, fim_operacao ?? null, valor_aluguel ?? null,
        status_carregador ?? null, quantidade_carregadores ?? null, valor_venda_carregador ?? null,
        pv ?? null, data_faturamento ?? null, observacao ?? null,
      ]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── PUT /api/empreendimentos/pontos/:id ─────────────────────────────────────
router.put("/pontos/:id", authenticate, async (req, res) => {
  const {
    codigo_sap, nome, uf, cidade, endereco, status_ponto,
    concessionaria_energia, descricao_equipamento,
    cpo_card_code, cpo_nome, responsavel, id_vendedor,
    assinatura_contrato, inicio_operacao, fim_operacao, valor_aluguel,
    status_carregador, quantidade_carregadores, valor_venda_carregador,
    pv, data_faturamento, observacao,
  } = req.body;

  try {
    await dbQuery(
      `UPDATE empreendimento_pontos SET
         codigo_sap=?, nome=?, uf=?, cidade=?, endereco=?, status_ponto=?,
         concessionaria_energia=?, descricao_equipamento=?,
         cpo_card_code=?, cpo_nome=?, responsavel=?, id_vendedor=?,
         assinatura_contrato=?, inicio_operacao=?, fim_operacao=?, valor_aluguel=?,
         status_carregador=?, quantidade_carregadores=?, valor_venda_carregador=?,
         pv=?, data_faturamento=?, observacao=?
       WHERE id = ?`,
      [
        codigo_sap ?? null, nome ?? null, uf ?? null, cidade ?? null, endereco ?? null,
        status_ponto ?? "disponivel_para_venda",
        concessionaria_energia ?? null, descricao_equipamento ?? null,
        cpo_card_code ?? null, cpo_nome ?? null, responsavel ?? null, id_vendedor ?? null,
        assinatura_contrato ?? null, inicio_operacao ?? null, fim_operacao ?? null, valor_aluguel ?? null,
        status_carregador ?? null, quantidade_carregadores ?? null, valor_venda_carregador ?? null,
        pv ?? null, data_faturamento ?? null, observacao ?? null,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── PATCH /api/empreendimentos/pontos/:id ───────────────────────────────────
router.patch("/pontos/:id", authenticate, async (req, res) => {
  const ALLOWED = [
    "status_ponto", "cpo_nome", "cpo_card_code", "status_carregador",
    "valor_aluguel", "id_vendedor",
  ];
  const sets = [];
  const vals = [];
  for (const key of ALLOWED) {
    if (key in req.body) {
      sets.push(`\`${key}\`=?`);
      vals.push(req.body[key] ?? null);
    }
  }
  if (!sets.length) return res.status(400).json({ ok: false, error: "Nenhum campo para atualizar." });
  vals.push(req.params.id);
  try {
    await dbQuery(`UPDATE empreendimento_pontos SET ${sets.join(", ")} WHERE id=?`, vals);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── DELETE /api/empreendimentos/pontos/bulk ─────────────────────────────────
router.delete("/pontos/bulk", authenticate, async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || !ids.length) {
    return res.status(400).json({ ok: false, error: "Nenhum ID informado." });
  }
  try {
    const placeholders = ids.map(() => "?").join(",");
    await dbQuery(`DELETE FROM empreendimento_pontos WHERE id IN (${placeholders})`, ids);
    res.json({ ok: true, deleted: ids.length });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── DELETE /api/empreendimentos/pontos/:id ───────────────────────────────────
router.delete("/pontos/:id", authenticate, async (req, res) => {
  try {
    await dbQuery("DELETE FROM empreendimento_pontos WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── POST /api/empreendimentos/sync-sap ──────────────────────────────────────
// Importa projetos e sub-projetos do SAP. Cria empreendimentos novos e
// insere pontos que ainda não existem (por codigo_sap). Não sobrescreve
// campos de negócio de pontos já existentes.
router.post("/sync-sap", authenticate, async (req, res) => {
  try {
    const projetos = await listarProjetosSAP();

    let empInserted = 0;
    let empUpdated  = 0;
    let pontosInserted = 0;

    for (const proj of projetos) {
      const emp = normalizarProjeto(proj);

      // Upsert empreendimento por sap_abs_entry
      const existing = await dbQuery(
        "SELECT id FROM empreendimentos WHERE sap_abs_entry = ?",
        [emp.sap_abs_entry]
      );

      if (existing.length) {
        await dbQuery(
          "UPDATE empreendimentos SET nome=?, card_code=?, card_name=? WHERE id=?",
          [emp.nome, emp.card_code, emp.card_name, existing[0].id]
        );
        empUpdated++;
      } else {
        await dbQuery(
          "INSERT INTO empreendimentos (sap_abs_entry, nome, card_code, card_name) VALUES (?,?,?,?)",
          [emp.sap_abs_entry, emp.nome, emp.card_code, emp.card_name]
        );
        empInserted++;
      }
    }

    // Pontos são criados manualmente — sub-projetos do SAP não expõem nomes de localização
    // via Service Layer (PM_StagesCollection não tem campo Description preenchido).
    res.json({ ok: true, empInserted, empUpdated, pontosInserted: 0 });
  } catch (err) {
    console.error("❌ sync-sap empreendimentos:", err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── GET /api/empreendimentos/sap-debug ───────────────────────────────────────
// Retorna resposta bruta do SAP para inspecionar nomes de campos.
// Remover após confirmar campos corretos.
router.get("/sap-debug", authenticate, async (req, res) => {
  try {
    const raw = await debugProjetosSAP();
    res.json({ ok: true, raw });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── POST /api/empreendimentos (manual) ───────────────────────────────────────
router.post("/", authenticate, async (req, res) => {
  const { nome, card_code, card_name } = req.body;
  if (!nome) return res.status(400).json({ ok: false, error: "nome é obrigatório." });

  try {
    const result = await dbQuery(
      "INSERT INTO empreendimentos (nome, card_code, card_name) VALUES (?,?,?)",
      [nome, card_code ?? null, card_name ?? null]
    );
    res.json({ ok: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── PUT /api/empreendimentos/:id ────────────────────────────────────────────
router.put("/:id", authenticate, async (req, res) => {
  const { nome, card_code, card_name, ativo } = req.body;
  try {
    await dbQuery(
      "UPDATE empreendimentos SET nome=?, card_code=?, card_name=?, ativo=? WHERE id=?",
      [nome, card_code ?? null, card_name ?? null, ativo ?? 1, req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── POST /api/empreendimentos/import ────────────────────────────────────────
// Importa pontos a partir de um arquivo CSV ou XLSX.
// Faz upsert: se já existe ponto com mesmo id_empreendimento + codigo_sap, atualiza.
router.post("/import", authenticate, upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ ok: false, error: "Nenhum arquivo enviado." });

  try {
    const workbook = XLSX.read(req.file.buffer, { type: "buffer", cellDates: false });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

    if (!rows.length) return res.status(400).json({ ok: false, error: "Planilha vazia." });

    // Mapeia cabeçalhos da planilha → campos do banco
    const rawHeaders = Object.keys(rows[0]);
    const colMap = {}; // rawHeader → campo
    for (const h of rawHeaders) {
      const mapped = HEADER_MAP[normKey(h)];
      if (mapped) colMap[h] = mapped;
    }

    // Pré-carrega empreendimentos e usuários para lookup por nome
    const emps  = await dbQuery("SELECT id, nome FROM empreendimentos WHERE ativo = 1", []);
    const users = await dbQuery("SELECT id_user, nome FROM users WHERE ativo = 1", []);

    const empMap  = Object.fromEntries(emps.map((e) => [normKey(e.nome), e.id]));
    const userMap = Object.fromEntries(users.map((u) => [normKey(u.nome), u.id_user]));

    let inserted = 0, updated = 0, skipped = 0;
    const errors = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2; // linha na planilha (1 = header)

      // Extrai campos da linha
      const get = (field) => {
        const key = rawHeaders.find((h) => colMap[h] === field);
        return key ? row[key] : undefined;
      };

      // Empreendimento (obrigatório)
      const empNome = normKey(get("empreendimento"));
      const idEmpreendimento = empMap[empNome];
      if (!idEmpreendimento) {
        errors.push(`Linha ${rowNum}: empreendimento "${get("empreendimento")}" não encontrado.`);
        skipped++;
        continue;
      }

      // Vendedor (opcional, lookup por nome)
      const vendedorNome = normKey(get("vendedor"));
      const idVendedor = vendedorNome ? (userMap[vendedorNome] ?? null) : null;

      // Status do ponto
      const statusPontoRaw = normKey(get("status_ponto"));
      const statusPonto = STATUS_PONTO_MAP[statusPontoRaw] ?? "disponivel_para_venda";

      // Status do carregador
      const statusCarrRaw = normKey(get("status_carregador"));
      const statusCarregador = statusCarrRaw ? (STATUS_CARREGADOR_MAP[statusCarrRaw] ?? null) : null;

      const ponto = {
        id_empreendimento:       idEmpreendimento,
        codigo_sap:              get("codigo_sap") || null,
        nome:                    get("nome") || get("codigo_sap") || null,
        uf:                      get("uf") || null,
        cidade:                  get("cidade") || null,
        endereco:                get("endereco") || null,
        status_ponto:            statusPonto,
        concessionaria_energia:  get("concessionaria_energia") || null,
        descricao_equipamento:   get("descricao_equipamento") || null,
        cpo_card_code:           get("cpo_card_code") || null,
        cpo_nome:                get("cpo_nome") || null,
        responsavel:             get("responsavel") || null,
        id_vendedor:             idVendedor,
        assinatura_contrato:     parseDate(get("assinatura_contrato")),
        inicio_operacao:         parseDate(get("inicio_operacao")),
        fim_operacao:            parseDate(get("fim_operacao")),
        valor_aluguel:           parseBRL(get("valor_aluguel")),
        status_carregador:       statusCarregador,
        quantidade_carregadores: get("quantidade_carregadores") ? Number(get("quantidade_carregadores")) : null,
        valor_venda_carregador:  parseBRL(get("valor_venda_carregador")),
        pv:                      get("pv") || null,
        data_faturamento:        parseDate(get("data_faturamento")),
        observacao:              get("observacao") || null,
      };

      // Upsert: codigo_sap é único globalmente (vem do SAP), basta matchear por ele.
      // Fallback por nome+empreendimento quando não há código SAP.
      const existingRows = ponto.codigo_sap
        ? await dbQuery(
            "SELECT id FROM empreendimento_pontos WHERE codigo_sap = ?",
            [ponto.codigo_sap]
          )
        : await dbQuery(
            "SELECT id FROM empreendimento_pontos WHERE id_empreendimento = ? AND nome = ?",
            [idEmpreendimento, ponto.nome]
          );

      if (existingRows.length) {
        const { id_empreendimento, ...updateFields } = ponto;
        const sets = Object.keys(updateFields).map((k) => `${k}=?`).join(", ");
        await dbQuery(
          `UPDATE empreendimento_pontos SET ${sets} WHERE id = ?`,
          [...Object.values(updateFields), existingRows[0].id]
        );
        updated++;
        continue;
      }

      await dbQuery(
        `INSERT INTO empreendimento_pontos
           (id_empreendimento, codigo_sap, nome, uf, cidade, endereco, status_ponto,
            concessionaria_energia, descricao_equipamento, cpo_card_code, cpo_nome,
            responsavel, id_vendedor, assinatura_contrato, inicio_operacao, fim_operacao,
            valor_aluguel, status_carregador, quantidade_carregadores, valor_venda_carregador,
            pv, data_faturamento, observacao)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          ponto.id_empreendimento, ponto.codigo_sap, ponto.nome, ponto.uf, ponto.cidade,
          ponto.endereco, ponto.status_ponto, ponto.concessionaria_energia,
          ponto.descricao_equipamento, ponto.cpo_card_code, ponto.cpo_nome,
          ponto.responsavel, ponto.id_vendedor, ponto.assinatura_contrato,
          ponto.inicio_operacao, ponto.fim_operacao, ponto.valor_aluguel,
          ponto.status_carregador, ponto.quantidade_carregadores, ponto.valor_venda_carregador,
          ponto.pv, ponto.data_faturamento, ponto.observacao,
        ]
      );
      inserted++;
    }

    res.json({ ok: true, inserted, updated, skipped, errors });
  } catch (err) {
    console.error("❌ import empreendimentos:", err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── POST /api/empreendimentos/pontos/:id/reservar ────────────────────────────
router.post("/pontos/:id/reservar", authenticate, async (req, res) => {
  const idPonto    = Number(req.params.id);
  const idVendedor = req.user?.id_user;

  if (!idVendedor) return res.status(401).json({ ok: false, error: "Usuário não autenticado." });

  const {
    razao_social, cpf_cnpj, endereco_responsavel, email_responsavel,
    testemunha, cpf_testemunha, email_testemunha, carregador_comprado, nome_ponto_reserva,
  } = req.body;

  try {
    const dupla = await dbQuery(
      "SELECT id FROM ponto_reservas WHERE id_ponto = ? AND id_vendedor = ? AND status = 'ativa'",
      [idPonto, idVendedor]
    );
    if (dupla.length) {
      return res.status(409).json({ ok: false, error: "Você já tem uma reserva ativa neste ponto." });
    }

    const [{ total }] = await dbQuery(
      "SELECT COUNT(*) AS total FROM ponto_reservas WHERE id_ponto = ? AND status = 'ativa'",
      [idPonto]
    );
    const posicao   = total + 1;
    const expiraSql = posicao === 1 ? "DATE_ADD(NOW(), INTERVAL 3 DAY)" : "NULL";

    const result = await dbQuery(
      `INSERT INTO ponto_reservas
         (id_ponto, id_vendedor, razao_social, cpf_cnpj, endereco_responsavel,
          email_responsavel, testemunha, cpf_testemunha, email_testemunha,
          carregador_comprado, nome_ponto_reserva, posicao_fila, status, expira_em)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'ativa',${expiraSql})`,
      [idPonto, idVendedor, razao_social ?? null, cpf_cnpj ?? null,
       endereco_responsavel ?? null, email_responsavel ?? null,
       testemunha ?? null, cpf_testemunha ?? null, email_testemunha ?? null,
       carregador_comprado ?? null, nome_ponto_reserva ?? null, posicao]
    );

    if (posicao === 1) {
      await dbQuery(
        "UPDATE empreendimento_pontos SET status_ponto = 'negociacao_comercial' WHERE id = ?",
        [idPonto]
      );
    }

    const [reserva] = await dbQuery(
      "SELECT expira_em FROM ponto_reservas WHERE id = ?",
      [result.insertId]
    );

    res.json({ ok: true, posicao_fila: posicao, expira_em: reserva?.expira_em ?? null });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── GET /api/empreendimentos/reservas ───────────────────────────────────────
// Todas as reservas ativas — visão ADM Empreendimentos
router.get("/reservas", authenticate, async (req, res) => {
  const cargo = req.user?.cargo;
  if (!["admin", "gestor", "adm_empreendimentos"].includes(cargo)) {
    return res.status(403).json({ ok: false, error: "Sem permissão." });
  }
  try {
    const rows = await dbQuery(
      `SELECT
         r.*,
         u.nome          AS vendedor_nome,
         p.nome          AS ponto_nome,
         p.cidade, p.uf, p.codigo_sap,
         e.nome          AS empreendimento_nome,
         p.id            AS id_ponto
       FROM ponto_reservas r
       JOIN users u                ON u.id_user = r.id_vendedor
       JOIN empreendimento_pontos p ON p.id = r.id_ponto
       JOIN empreendimentos e      ON e.id = p.id_empreendimento
       WHERE r.status = 'ativa'
       ORDER BY r.posicao_fila ASC, r.expira_em ASC, r.criado_em ASC`,
      []
    );
    res.json({ ok: true, reservas: rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── GET /api/empreendimentos/pontos/:id/reservas ─────────────────────────────
router.get("/pontos/:id/reservas", authenticate, async (req, res) => {
  try {
    const rows = await dbQuery(
      `SELECT r.*, u.nome AS vendedor_nome
       FROM ponto_reservas r
       JOIN users u ON u.id_user = r.id_vendedor
       WHERE r.id_ponto = ? AND r.status = 'ativa'
       ORDER BY r.posicao_fila`,
      [req.params.id]
    );
    res.json({ ok: true, reservas: rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ─── DELETE /api/empreendimentos/pontos/:id/reservas/:reservaId ──────────────
router.delete("/pontos/:id/reservas/:reservaId", authenticate, async (req, res) => {
  const idPonto   = Number(req.params.id);
  const idReserva = Number(req.params.reservaId);

  try {
    const [reserva] = await dbQuery(
      "SELECT * FROM ponto_reservas WHERE id = ? AND id_ponto = ?",
      [idReserva, idPonto]
    );
    if (!reserva) return res.status(404).json({ ok: false, error: "Reserva não encontrada." });

    const eraPrimeiro = reserva.posicao_fila === 1;

    await dbQuery("UPDATE ponto_reservas SET status = 'cancelada' WHERE id = ?", [idReserva]);

    await dbQuery(
      "UPDATE ponto_reservas SET posicao_fila = posicao_fila - 1 WHERE id_ponto = ? AND status = 'ativa' AND posicao_fila > ?",
      [idPonto, reserva.posicao_fila]
    );

    const [proximo] = await dbQuery(
      "SELECT id FROM ponto_reservas WHERE id_ponto = ? AND status = 'ativa' AND posicao_fila = 1",
      [idPonto]
    );

    if (proximo) {
      if (eraPrimeiro) {
        await dbQuery(
          "UPDATE ponto_reservas SET expira_em = DATE_ADD(NOW(), INTERVAL 3 DAY) WHERE id = ?",
          [proximo.id]
        );
      }
    } else {
      await dbQuery(
        "UPDATE empreendimento_pontos SET status_ponto = 'disponivel_para_venda' WHERE id = ?",
        [idPonto]
      );
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
