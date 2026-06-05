/**
 * routes/propostas.js
 * ------------------------------------------------------------
 * Objetivo:
 * - CRUD e fluxo de propostas
 * - Geração de número de proposta
 * - Listagens (todas, minhas por status)
 * - Geração de PDF (puppeteer)
 * - Upload de PDF (salva pdf_path)
 *
 * ✅ NOVO FLUXO (2026):
 * - Reintroduzido fluxo de aprovação comercial
 * - Se houver edição manual de item/total na revisão:
 *   - proposta nasce como em_aprovacao
 *   - cria snapshot em proposta_aprovacoes
 *   - cria linhas em proposta_aprovacao_itens
 *
 * ✅ REGRA:
 * - Estoque só entra em negociação quando o PDF é salvo (upload-pdf),
 *   pois é nesse momento que a proposta vira status = 'em_negociacao'.
 *
 * ✅ OBS:
 * - Este arquivo pressupõe a existência das tabelas:
 *   - proposta_aprovacoes
 *   - proposta_aprovacao_itens
 *   - clientes
 *
 * ✅ NOVO:
 * - Persistência de frete_status ('definido' | 'sob_cotacao')
 * - Criação/reaproveitamento de cliente por CPF/CNPJ ao salvar proposta
 */

import express from "express";
import db from "../db.js";
import puppeteer from "puppeteer";
import path from "path";
import fs from "fs";
import multer from "multer";
import { authenticate } from "../middleware/authenticate.js";
import { verifyToken } from "./auth.js";
import { checkModulePermission } from "../middleware/checkModulePermission.js";
import { comprimirPdfBuffer } from "../utils/comprimirPdf.js";
import { getIO } from "../socket.js";

const router = express.Router();

// middleware aplicado a todas as rotas deste router
router.use((req, res, next) => {
  next();
});

// middleware de autenticação (aplicado a todas as rotas)
router.use(authenticate);

const STATUS = {
  ATIVA: "ativa",
  EM_APROVACAO: "em_aprovacao",
  EM_NEGOCIACAO: "em_negociacao",
  REJEITADA_GESTOR: "rejeitada_gestor",
  APROVADA_CLIENTE: "aprovada_cliente",
  REJEITADA_CLIENTE: "rejeitada_cliente",
  PARA_FATURAR: "para_faturar",
  EXPIRADA: "expirada",
};

const uploadDir = path.resolve("uploads/propostas");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const nomeSeguro =
      file.originalname && file.originalname !== "undefined"
        ? file.originalname
        : `proposta-${Date.now()}.pdf`;

    cb(null, nomeSeguro);
  },
});

const upload = multer({ storage });

/* ======================================================
   🔤 NORMALIZADOR DE TEXTO (prazo etc.)
   ====================================================== */
function normText(v) {
  return (v ?? "")
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function isProntaEntrega(prazo) {
  return normText(prazo) === "pronta entrega";
}

/* ======================================================
   🔢 FUNÇÃO AUXILIAR – GERAR NÚMERO DA PROPOSTA
   ====================================================== */
function gerarNumeroProposta(id_vendedor) {
  return new Promise((resolve, reject) => {
    const sqlUsuario = "SELECT nome FROM users WHERE id_user = ?";
    db.query(sqlUsuario, [id_vendedor], (err, userResult) => {
      if (err) return reject(err);
      if (userResult.length === 0) {
        return reject(new Error("Usuário não encontrado"));
      }

      const nome = userResult[0].nome.trim();
      const partes = nome.split(" ");

      const iniciais = (
        partes[0][0] + (partes[partes.length - 1][0] || "")
      ).toUpperCase();

      const ano = new Date().getFullYear().toString().slice(-2);

      const sqlUltima = `
        SELECT numero_proposta
        FROM propostas
        WHERE id_vendedor = ?
        ORDER BY id_proposta DESC
        LIMIT 1
      `;

      db.query(sqlUltima, [id_vendedor], (err, propResult) => {
        if (err) return reject(err);

        let sequencia = 1;

        if (propResult.length && propResult[0].numero_proposta) {
          const ultimoCodigo = propResult[0].numero_proposta;
          const anoUltimo = ultimoCodigo.slice(2, 4);

          if (anoUltimo === ano) {
            sequencia = parseInt(ultimoCodigo.slice(-3), 10) + 1;
          }
        }

        const numero = `${iniciais}${ano}${String(sequencia).padStart(3, "0")}`;
        resolve(numero);
      });
    });
  });
}

function parseBRLNumber(value) {
  if (value === undefined || value === null || value === "") return 0;
  if (typeof value === "number") return value;

  const cleaned = String(value)
    .replace(/[R$\s]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");

  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function boolFromAny(value) {
  return value === true || value === 1 || value === "1" || value === "true";
}

function pickItemOriginalPrice(item) {
  return toNumber(
    item.precoOriginal ??
      item.preco_original ??
      item.valorUnitarioOriginal ??
      item.valor_unitario_original ??
      item.precoBase ??
      item.preco_base ??
      item.valorUnitario
  );
}

function pickItemRequestedPrice(item) {
  return toNumber(
    item.precoSolicitado ??
      item.preco_solicitado ??
      item.valorUnitarioEditado ??
      item.valor_unitario_editado ??
      item.valorUnitario ??
      item.preco_aplicado
  );
}

function pickItemOriginalTotal(item) {
  const explicit = item.totalOriginal ?? item.total_original;
  if (explicit !== undefined && explicit !== null) return toNumber(explicit);

  const preco = pickItemOriginalPrice(item);
  const qtd = toNumber(item.quantidade);
  return preco * qtd;
}

function pickItemRequestedTotal(item) {
  const explicit = item.totalSolicitado ?? item.total_solicitado ?? item.total;
  if (explicit !== undefined && explicit !== null) return toNumber(explicit);

  const preco = pickItemRequestedPrice(item);
  const qtd = toNumber(item.quantidade);
  return preco * qtd;
}

function itemFoiAlterado(item) {
  if (
    item.alterado !== undefined ||
    item.editado !== undefined ||
    item.foiEditado !== undefined
  ) {
    return (
      boolFromAny(item.alterado) ||
      boolFromAny(item.editado) ||
      boolFromAny(item.foiEditado)
    );
  }

  return pickItemOriginalPrice(item) !== pickItemRequestedPrice(item);
}

function itemReduziuPreco(item) {
  const precoOriginal = pickItemOriginalPrice(item);
  const precoSolicitado = pickItemRequestedPrice(item);

  if (precoOriginal <= 0) return false;

  return precoSolicitado < precoOriginal;
}


function queryAsync(connectionOrDb, sql, params = []) {
  return new Promise((resolve, reject) => {
    connectionOrDb.query(sql, params, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
  });
}

/* ======================================================
   👤 HELPERS DE CLIENTE
   ====================================================== */
function normalizeDocumento(value) {
  return String(value || "").replace(/\D/g, "");
}

function pickClienteField(cliente, keys = [], fallback = "") {
  for (const key of keys) {
    const value = cliente?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return value;
    }
  }
  return fallback;
}

async function buscarClientePorDocumento(connection, cpfCnpj) {
  const documentoNormalizado = normalizeDocumento(cpfCnpj);

  if (!documentoNormalizado) return null;

  const rows = await queryAsync(
    connection,
    `
    SELECT
      id_cliente,
      cpf_cnpj,
      cpf_cnpj_normalizado,
      nome,
      email,
      telefone,
      cep,
      logradouro,
      numero,
      complemento,
      bairro,
      cidade,
      uf
    FROM clientes
    WHERE cpf_cnpj_normalizado = ?
    LIMIT 1
    `,
    [documentoNormalizado]
  );

  return rows[0] || null;
}

async function criarCliente(connection, cliente) {
  const cpfCnpj = pickClienteField(cliente, ["cpfCnpj", "cpf_cnpj"], "");
  const cpfCnpjNormalizado = normalizeDocumento(cpfCnpj);

  if (!cpfCnpjNormalizado) {
    throw new Error("CPF/CNPJ do cliente não informado para cadastro.");
  }

  const payload = {
    cpf_cnpj: cpfCnpj,
    cpf_cnpj_normalizado: cpfCnpjNormalizado,
    nome: pickClienteField(cliente, ["nome", "nomeRazaoSocial", "razaoSocial"]),
    email: pickClienteField(cliente, ["email", "email_cliente"]),
    telefone: pickClienteField(cliente, ["telefone", "telefone_cliente"]),
    cep: pickClienteField(cliente, ["cep"]),
    logradouro: pickClienteField(cliente, ["endereco", "logradouro"]),
    numero: pickClienteField(cliente, ["numero"]),
    complemento: pickClienteField(cliente, ["complemento"]),
    bairro: pickClienteField(cliente, ["bairro"]),
    cidade: pickClienteField(cliente, ["cidade"]),
    uf: pickClienteField(cliente, ["uf"]),
  };

  try {
    const result = await queryAsync(
      connection,
      `
      INSERT INTO clientes (
        cpf_cnpj,
        cpf_cnpj_normalizado,
        nome,
        email,
        telefone,
        cep,
        logradouro,
        numero,
        complemento,
        bairro,
        cidade,
        uf
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        payload.cpf_cnpj,
        payload.cpf_cnpj_normalizado,
        payload.nome,
        payload.email,
        payload.telefone,
        payload.cep,
        payload.logradouro,
        payload.numero,
        payload.complemento,
        payload.bairro,
        payload.cidade,
        payload.uf,
      ]
    );

    return result.insertId;
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      const clienteExistente = await buscarClientePorDocumento(
        connection,
        payload.cpf_cnpj
      );

      if (clienteExistente?.id_cliente) {
        return clienteExistente.id_cliente;
      }
    }

    throw error;
  }
}

async function resolverOuCriarCliente(connection, payloadCliente) {
  const documentoNormalizado = normalizeDocumento(
    pickClienteField(payloadCliente, ["cpfCnpj", "cpf_cnpj"], "")
  );

  if (!documentoNormalizado) {
    return null;
  }

  const clienteExistente = await buscarClientePorDocumento(
    connection,
    documentoNormalizado
  );

  if (clienteExistente?.id_cliente) {
    return clienteExistente.id_cliente;
  }

  return await criarCliente(connection, payloadCliente);
}

async function buscarAprovadores(connection) {
  const rows = await queryAsync(
    connection,
    `
    SELECT id_user, nome, cargo
    FROM users
    WHERE ativo = 1
      AND cargo IN ('admin', 'gestor', 'ti')
    ORDER BY nome ASC
    `
  );

  return rows || [];
}

async function criarNotificacao(connection, data) {
  const { id_usuario, titulo, mensagem, link = null } = data;

  await queryAsync(
    connection,
    `
    INSERT INTO notificacoes (
      id_usuario,
      titulo,
      mensagem,
      link,
      lida,
      criada_em
    ) VALUES (?, ?, ?, ?, 0, NOW())
    `,
    [id_usuario, titulo, mensagem, link]
  );
  getIO()?.to(`user-${id_usuario}`).emit("notificacao:nova", { titulo, mensagem, link });
}

/* ======================================================
   📌 LISTAR PROPOSTAS
   ====================================================== */
router.get("/", (req, res) => {
  const sql = `
    SELECT 
      p.id_proposta,
      p.numero_proposta,
      p.nome_cliente,
      DATE_FORMAT(p.criada_em, '%Y-%m-%dT%H:%i:%sZ') AS criada_em,
      p.status,
      p.valor_total,
      u.nome AS nome_vendedor
    FROM propostas p
    JOIN users u ON p.id_vendedor = u.id_user
    ORDER BY p.criada_em DESC
  `;

  db.query(sql, (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

/* ======================================================
   🟡 LISTAR PROPOSTAS AGUARDANDO APROVAÇÃO
   ✅ Agora consulta fluxo real de aprovação
   ====================================================== */
router.get("/aguardando-aprovacao", (req, res) => {
  const sql = `
    SELECT
      pa.id AS id_aprovacao,
      pa.id_proposta,
      pa.status AS status_aprovacao,
      pa.valor_total_original,
      pa.valor_total_solicitado,
      pa.valor_total_aprovado,
      pa.criado_em,
      p.numero_proposta,
      p.nome_cliente,
      p.status AS status_proposta,
      p.valor_total,
      u.nome AS nome_vendedor
    FROM proposta_aprovacoes pa
    INNER JOIN propostas p ON p.id_proposta = pa.id_proposta
    INNER JOIN users u ON u.id_user = p.id_vendedor
    WHERE pa.status = 'pendente'
      AND p.status = 'em_aprovacao'
    ORDER BY pa.criado_em DESC
  `;

  db.query(sql, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

/* ======================================================
   📊 PROPOSTAS DO VENDEDOR POR STATUS (DASHBOARD)
   ====================================================== */
router.get("/minhas/:id_vendedor/status/:status", (req, res) => {
  const { id_vendedor, status } = req.params;

  const statusMap = {
    ativas: "em_negociacao",
    aguardando: "em_aprovacao",
    novo_valor: "novo_valor",
    faturar: "para_faturar",
    todas: null,
  };

  let sqlPropostas = `
    SELECT 
      p.id_proposta,
      p.nome_cliente,
      DATE_FORMAT(p.criada_em, '%Y-%m-%dT%H:%i:%sZ') AS criada_em,
      p.status,
      p.valor_total,
      p.numero_proposta,
      p.pdf_path,
      DATE_FORMAT(p.negociacao_expira_em, '%Y-%m-%dT%H:%i:%s') AS negociacao_expira_em,
      pa.status AS status_aprovacao,
      pa.observacao_aprovador AS motivo_rejeicao,
      DATE_FORMAT(pa.decidido_em, '%Y-%m-%dT%H:%i:%sZ') AS aprovado_em
    FROM propostas p
    LEFT JOIN proposta_aprovacoes pa
      ON pa.id = (
        SELECT pa2.id
        FROM proposta_aprovacoes pa2
        WHERE pa2.id_proposta = p.id_proposta
        ORDER BY pa2.id DESC
        LIMIT 1
      )
    WHERE p.id_vendedor = ? AND p.excluido_em IS NULL
  `;

  const params = [id_vendedor];

  if (status === "rejeitadas") {
    sqlPropostas += " AND p.status IN (?, ?, ?)";
    params.push("rejeitada_cliente", "rejeitada_gestor", "expirada");
  } else if (statusMap[status]) {
    sqlPropostas += " AND p.status = ?";
    params.push(statusMap[status]);
  }

  sqlPropostas += " ORDER BY p.criada_em DESC";

  db.query(sqlPropostas, params, (err, propostas) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!propostas.length) return res.json([]);

    const ids = propostas.map((p) => p.id_proposta);

    const sqlItens = `
  SELECT 
    ip.id_proposta,
    ip.id_produto,
    ip.nome_produto,
    ip.quantidade,
    ip.preco_aplicado,
    ip.total_item,
    p.imagem
  FROM itens_proposta ip
  LEFT JOIN produtos p
    ON p.id_produto = ip.id_produto
  WHERE ip.id_proposta IN (?)
`;

    db.query(sqlItens, [ids], (err, itens) => {
      if (err) return res.status(500).json({ error: err.message });

      const itensPorProposta = {};
      itens.forEach((item) => {
        if (!itensPorProposta[item.id_proposta]) {
          itensPorProposta[item.id_proposta] = [];
        }

       itensPorProposta[item.id_proposta].push({
  id: item.id_produto,
  Nome: item.nome_produto,
  quantidade: item.quantidade,
  valorUnitario: item.preco_aplicado,
  total: item.total_item,
  imagem: item.imagem ?? null,
});
      });

      const payload = propostas.map((p) => ({
        id: String(p.id_proposta),
        clienteNome: p.nome_cliente,
        dataCriacao: p.criada_em,
        status: p.status,
        totalProposta: p.valor_total,
        numero_proposta: p.numero_proposta,
        negociacao_expira_em: p.negociacao_expira_em ?? null,
        pdf_path: p.pdf_path ?? null,
        pdf_salvo: Boolean(p.pdf_path),
        motivo_rejeicao: p.motivo_rejeicao ?? null,
        status_aprovacao: p.status_aprovacao ?? null,
        aprovado_em: p.aprovado_em ?? null,
        produtos: itensPorProposta[p.id_proposta] || [],
      }));

      res.json(payload);
    });
  });
});

/* ======================================================
   🔢 PREVIEW DO PRÓXIMO NÚMERO
   ====================================================== */
router.get("/gerar-numero/:id_user", async (req, res) => {
  try {
    const numero = await gerarNumeroProposta(req.params.id_user);
    res.json({ numeroProposta: numero });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ======================================================
   🤝 EM NEGOCIAÇÃO POR PRODUTO
   ====================================================== */
router.get("/negociacao/produto/:id_produto", (req, res) => {
  const { id_produto } = req.params;

  const sql = `
    SELECT 
      p.numero_proposta,
      p.nome_cliente AS cliente,
      SUM(ip.quantidade) AS quantidade,
      DATE_FORMAT(p.negociacao_expira_em, '%Y-%m-%dT%H:%i:%s') AS expira_em
    FROM itens_proposta ip
    JOIN propostas p ON p.id_proposta = ip.id_proposta
    WHERE ip.id_produto = ?
      AND p.status = 'em_negociacao'
      AND p.negociacao_expira_em IS NOT NULL
      AND p.negociacao_expira_em > NOW()
    GROUP BY p.id_proposta, p.numero_proposta, p.nome_cliente, p.negociacao_expira_em
    ORDER BY p.negociacao_expira_em ASC
  `;

  db.query(sql, [id_produto], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows || []);
  });
});

/* ======================================================
   📌 DETALHE DA APROVAÇÃO
   ✅ Corrigido para buscar do fluxo real:
   - cabeçalho em proposta_aprovacoes + propostas + users
   - itens em proposta_aprovacao_itens
   - payload alinhado com AprovacaoDetalhes.tsx
   ====================================================== */
router.get("/aprovacoes/:id_proposta", async (req, res) => {
  try {
    const { id_proposta } = req.params;

    const aprovacaoRows = await queryAsync(
      db,
      `
      SELECT
        pa.id,
        pa.id_proposta,
        pa.id_solicitante,
        pa.id_aprovador,
        pa.status AS status_aprovacao,
        pa.valor_total_original,
        pa.valor_total_solicitado,
        pa.valor_total_aprovado,
        pa.observacao_aprovador,
        DATE_FORMAT(pa.criado_em, '%Y-%m-%dT%H:%i:%sZ') AS criado_em,
        DATE_FORMAT(pa.decidido_em, '%Y-%m-%dT%H:%i:%sZ') AS decidido_em,

        p.numero_proposta,
        p.nome_cliente,
        p.cpf_cnpj,
        p.email_cliente,
        p.telefone_cliente,
        p.cep,
        p.logradouro,
        p.numero,
        p.complemento,
        p.bairro,
        p.cidade,
        p.uf,
        p.endereco,
        p.pagamento,
        p.modalidade,
        p.frete,
        p.frete_status,
        p.frete_valor,
        p.condicao,
        p.observacoes,
        p.valor_total,
        p.status AS status_proposta,
        p.pdf_path,
        DATE_FORMAT(p.criada_em, '%Y-%m-%dT%H:%i:%sZ') AS proposta_criada_em,
        DATE_FORMAT(p.atualizada_em, '%Y-%m-%dT%H:%i:%sZ') AS proposta_atualizada_em,

        u.id_user AS id_vendedor,
        u.nome AS nome_vendedor

      FROM proposta_aprovacoes pa
      INNER JOIN propostas p
        ON p.id_proposta = pa.id_proposta
      INNER JOIN users u
        ON u.id_user = p.id_vendedor
      WHERE pa.id_proposta = ?
      ORDER BY pa.id DESC
      LIMIT 1
      `,
      [id_proposta]
    );

    if (!aprovacaoRows.length) {
      return res.status(404).json({ error: "Aprovação não encontrada" });
    }

    const aprovacao = aprovacaoRows[0];

    let clienteSummary = {
      card_code: null,
      card_name: aprovacao.nome_cliente || null,
      cpf_cnpj: aprovacao.cpf_cnpj || null,
      email: aprovacao.email_cliente || null,
      phone1: aprovacao.telefone_cliente || null,
      loyalty_percentage: null,
      override_percentage: null,
      effective_loyalty_percentage: null,
    };

    if (aprovacao.cpf_cnpj) {
      const clienteRows = await queryAsync(
        db,
        `
        SELECT
          scc.card_code,
          scc.card_name,
          scc.cpf_cnpj,
          scc.email,
          scc.phone1,
          cl.loyalty_percentage,
          cl.override_percentage
        FROM sap_clientes_cache scc
        LEFT JOIN client_loyalty cl
          ON cl.card_code = scc.card_code
        WHERE scc.cpf_cnpj = ?
        LIMIT 1
        `,
        [aprovacao.cpf_cnpj]
      );

      if (clienteRows.length) {
        const c = clienteRows[0];

        clienteSummary = {
          card_code: c.card_code ?? null,
          card_name: c.card_name ?? aprovacao.nome_cliente ?? null,
          cpf_cnpj: c.cpf_cnpj ?? aprovacao.cpf_cnpj ?? null,
          email: c.email ?? aprovacao.email_cliente ?? null,
          phone1: c.phone1 ?? aprovacao.telefone_cliente ?? null,
          loyalty_percentage:
            c.loyalty_percentage !== null && c.loyalty_percentage !== undefined
              ? toNumber(c.loyalty_percentage)
              : null,
          override_percentage:
            c.override_percentage !== null && c.override_percentage !== undefined
              ? toNumber(c.override_percentage)
              : null,
          effective_loyalty_percentage:
            c.override_percentage !== null && c.override_percentage !== undefined
              ? toNumber(c.override_percentage)
              : c.loyalty_percentage !== null && c.loyalty_percentage !== undefined
              ? toNumber(c.loyalty_percentage)
              : null,
        };
      }
    }

    const settings = await buscarConfiguracoesMaxAllowed(db);
    const maiorFaixa = await buscarMaiorFaixaAtiva(db);
    const maiorPagamento = await buscarMaiorDescontoPagamentoAtivo(db);

    const itensRows = await queryAsync(
      db,
      `
      SELECT
        pai.id,
        pai.id_aprovacao,
        pai.id_item_proposta,
        pai.id_produto,
        ip.nome_produto,
        pai.descricao,
        pr.part_number,
        pr.imagem,
        pai.quantidade,
        pai.preco_original,
        pai.preco_solicitado,
        pai.preco_aprovado,
        pai.total_original,
        pai.total_solicitado,
        pai.total_aprovado,
        pai.alterado,
        ip.prazo
      FROM proposta_aprovacao_itens pai
      LEFT JOIN itens_proposta ip
        ON ip.id_item = pai.id_item_proposta
      LEFT JOIN produtos pr
        ON pr.id_produto = pai.id_produto
      WHERE pai.id_aprovacao = ?
      ORDER BY pai.id ASC
      `,
      [aprovacao.id]
    );

    const enrichedItems = await Promise.all(
      itensRows.map(async (item) => {
        const precoOriginal = toNumber(item.preco_original);
        const precoSolicitado = toNumber(item.preco_solicitado);
        const precoAprovado =
          item.preco_aprovado !== null && item.preco_aprovado !== undefined
            ? toNumber(item.preco_aprovado)
            : null;

        const totalOriginal = toNumber(item.total_original);
        const totalSolicitado = toNumber(item.total_solicitado);
        const totalAprovado =
          item.total_aprovado !== null && item.total_aprovado !== undefined
            ? toNumber(item.total_aprovado)
            : null;

        const quantidade = toNumber(item.quantidade);
        const idProduto = toNumber(item.id_produto);

        const descontoAplicadoValor = round2(totalOriginal - totalSolicitado);
        const descontoAplicadoPercentual =
          totalOriginal > 0
            ? round2(((totalOriginal - totalSolicitado) / totalOriginal) * 100)
            : 0;

        const promocao = settings.allow_campaign_discount
          ? await buscarPromocaoAtivaDoProduto(db, idProduto)
          : 0;

        const fidelidade = settings.allow_loyalty_discount
          ? settings.max_loyalty_discount_percentage
          : 0;

        const ie = settings.allow_ie_discount
          ? settings.ie_discount_percentage
          : 0;

        const cenario = calcularCenarioMaximoPermitido({
          precoBaseUnitario: precoOriginal,
          quantidade,
          faixaPercentual: maiorFaixa,
          fidelidadePercentual: fidelidade,
          promocaoPercentual: promocao,
          pagamentoPercentual: maiorPagamento,
          iePercentual: ie,
          maxTotalDiscountPercentual: settings.max_total_discount_percentage,
        });

        const excede =
          descontoAplicadoPercentual > cenario.desconto_maximo_percentual;

        return {
          id: item.id,
          id_aprovacao: item.id_aprovacao,
          id_item_proposta: item.id_item_proposta,
          id_produto: item.id_produto,
          nome_produto: item.nome_produto,
          descricao: item.descricao,
          part_number: item.part_number,
          imagem: item.imagem ?? null,
          quantidade,
          prazo: item.prazo ?? null,


          preco_original: precoOriginal,
          preco_solicitado: precoSolicitado,
          preco_aprovado: precoAprovado,

          total_original: totalOriginal,
          total_solicitado: totalSolicitado,
          total_aprovado: totalAprovado,

          alterado: Number(item.alterado) === 1,

          desconto_aplicado_percentual: descontoAplicadoPercentual,
          desconto_aplicado_valor: descontoAplicadoValor,

          desconto_maximo_percentual: cenario.desconto_maximo_percentual,
          desconto_maximo_valor: cenario.desconto_maximo_valor,
          menor_preco_aplicavel: cenario.menor_preco_aplicavel,
          excede_limite: excede,

          pricing_decision_table: [
            {
              etapa: "Faixa",
              percentual: maiorFaixa * 100,
              valor: cenario.desconto_faixa_valor,
            },
            {
              etapa: "Fidelidade",
              percentual: fidelidade * 100,
              valor: cenario.desconto_fidelidade_valor,
            },
            {
              etapa: "Promoção",
              percentual: promocao * 100,
              valor: cenario.desconto_promocao_valor,
            },
            {
              etapa: "Pagamento",
              percentual: maiorPagamento * 100,
              valor: cenario.desconto_pagamento_valor,
            },
            {
              etapa: "IE",
              percentual: ie * 100,
              valor: cenario.desconto_ie_valor,
            },
            {
              etapa: "Preço mínimo",
              valor: cenario.menor_preco_aplicavel,
            },
          ],
        };
      })
    );

    const totalOriginal = toNumber(aprovacao.valor_total_original);
    const totalSolicitado = toNumber(aprovacao.valor_total_solicitado);
    const totalAprovado =
      aprovacao.valor_total_aprovado !== null &&
      aprovacao.valor_total_aprovado !== undefined
        ? toNumber(aprovacao.valor_total_aprovado)
        : null;

    const descontoAplicadoValor = round2(totalOriginal - totalSolicitado);
    const descontoAplicadoPercentual =
      totalOriginal > 0
        ? round2(((totalOriginal - totalSolicitado) / totalOriginal) * 100)
        : 0;

    const menorPrecoAplicavel = round2(
      enrichedItems.reduce(
        (acc, item) => acc + toNumber(item.menor_preco_aplicavel),
        0
      )
    );

    const descontoMaximoValor = round2(totalOriginal - menorPrecoAplicavel);
    const descontoMaximoPercentual =
      totalOriginal > 0
        ? round2((descontoMaximoValor / totalOriginal) * 100)
        : 0;

    const excedeLimite = descontoAplicadoPercentual > descontoMaximoPercentual;

    const pricing_summary = {
      forma_pagamento: aprovacao.pagamento ?? null,
      desconto_aplicado_percentual: descontoAplicadoPercentual,
      desconto_aplicado_valor: descontoAplicadoValor,
      desconto_maximo_percentual: descontoMaximoPercentual,
      desconto_maximo_valor: descontoMaximoValor,
      menor_preco_aplicavel: menorPrecoAplicavel,
      excede_limite: excedeLimite,
    };

    return res.json({
      id: aprovacao.id,
      id_proposta: aprovacao.id_proposta,
      id_solicitante: aprovacao.id_solicitante,
      id_aprovador: aprovacao.id_aprovador,

      status_aprovacao: aprovacao.status_aprovacao,
      status_proposta: aprovacao.status_proposta,

      numero_proposta: aprovacao.numero_proposta,
      nome_cliente: aprovacao.nome_cliente,
      nome_vendedor: aprovacao.nome_vendedor,
      id_vendedor: aprovacao.id_vendedor,

      cpf_cnpj: aprovacao.cpf_cnpj,
      email_cliente: aprovacao.email_cliente,
      telefone_cliente: aprovacao.telefone_cliente,

      cep: aprovacao.cep,
      logradouro: aprovacao.logradouro,
      numero: aprovacao.numero,
      complemento: aprovacao.complemento,
      bairro: aprovacao.bairro,
      cidade: aprovacao.cidade,
      uf: aprovacao.uf,
      endereco: aprovacao.endereco,

      pagamento: aprovacao.pagamento,
      modalidade: aprovacao.modalidade,
      frete: aprovacao.frete,
      frete_status: aprovacao.frete_status || "definido",
      frete_valor: aprovacao.frete_valor ?? 0,
      condicao: aprovacao.condicao,
      observacoes: aprovacao.observacoes,

      valor_total: toNumber(aprovacao.valor_total),
      valor_total_original: totalOriginal,
      valor_total_solicitado: totalSolicitado,
      valor_total_aprovado: totalAprovado,

      pdf_path: aprovacao.pdf_path ?? null,

      observacao_aprovador: aprovacao.observacao_aprovador ?? null,
      criado_em: aprovacao.criado_em,
      decidido_em: aprovacao.decidido_em,
      proposta_criada_em: aprovacao.proposta_criada_em,
      proposta_atualizada_em: aprovacao.proposta_atualizada_em,

      cliente_summary: clienteSummary,
      pricing_summary,
      itens: enrichedItems,
    });
  } catch (err) {
    console.error("Erro ao buscar detalhe da aprovação:", err);

    return res.status(500).json({
      error: "Erro ao buscar análise da proposta",
      details: err.message,
      stack: err.stack,
    });
  }
});

/* ============================================================
   GET /expiradas — propostas expiradas (admin/gestor only)
   ============================================================ */
router.get("/expiradas", verifyToken, async (req, res) => {
  const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);
  if (!isAdmin) return res.status(403).json({ ok: false, error: "Sem permissão." });

  const { de, ate } = req.query;
  const dataInicio = de || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dataFim = ate || new Date().toISOString().slice(0, 10);

  const rows = await new Promise((resolve, reject) => {
    db.query(
      `SELECT p.id_proposta AS id, p.numero_proposta, p.nome_cliente, p.valor_total,
              p.atualizada_em AS expirada_em, v.nome AS nome_vendedor,
              (
                SELECT GROUP_CONCAT(ip.nome_produto SEPARATOR ', ')
                FROM itens_proposta ip WHERE ip.id_proposta = p.id_proposta LIMIT 1
              ) AS resumo_itens
         FROM propostas p
         LEFT JOIN users v ON v.id_user = p.id_vendedor
        WHERE p.status = 'expirada'
          AND p.excluido_em IS NULL
          AND DATE(p.atualizada_em) BETWEEN ? AND ?
        ORDER BY p.atualizada_em DESC
        LIMIT 500`,
      [dataInicio, dataFim],
      (err, r) => (err ? reject(err) : resolve(r))
    );
  });

  res.json({ ok: true, propostas: rows });
});

/* ============================================================
   GET /lixeira — propostas soft-deletadas (admin/gestor only)
   ============================================================ */
router.get("/lixeira", verifyToken, async (req, res) => {
  const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);
  if (!isAdmin) return res.status(403).json({ ok: false, error: "Sem permissão." });

  const { de, ate } = req.query;
  const dataInicio = de || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dataFim = ate || new Date().toISOString().slice(0, 10);

  const rows = await new Promise((resolve, reject) => {
    db.query(
      `SELECT p.id_proposta AS id, p.numero_proposta, p.nome_cliente, p.valor_total,
              p.status, p.excluido_em, p.excluido_por,
              v.nome AS nome_vendedor,
              ex.nome AS excluido_por_nome
         FROM propostas p
         LEFT JOIN users v  ON v.id_user = p.id_vendedor
         LEFT JOIN users ex ON ex.id_user = p.excluido_por
        WHERE p.excluido_em IS NOT NULL
          AND DATE(p.excluido_em) BETWEEN ? AND ?
        ORDER BY p.excluido_em DESC
        LIMIT 500`,
      [dataInicio, dataFim],
      (err, r) => (err ? reject(err) : resolve(r))
    );
  });

  res.json({ ok: true, propostas: rows });
});

/* ======================================================
   📌 DETALHE DA PROPOSTA
   ====================================================== */
router.get("/:id", (req, res) => {
  const { id } = req.params;

  const sqlProposta = `
    SELECT 
      p.id_proposta,
      p.id_cliente,
      p.numero_proposta,
      p.nome_cliente,
      p.cpf_cnpj,
      p.email_cliente,
      p.telefone_cliente,
      p.cep,
      p.logradouro,
      p.numero,
      p.complemento,
      p.bairro,
      p.cidade,
      p.uf,
      p.endereco,
      p.pagamento,
      p.modalidade,
      p.frete,
      p.frete_status,
      p.frete_valor,
      p.condicao,
      p.observacoes,
      p.valor_total,
      p.status,
      u.nome AS nome_vendedor
    FROM propostas p
    JOIN users u ON p.id_vendedor = u.id_user
    WHERE p.id_proposta = ?
  `;

  db.query(sqlProposta, [id], (err, propostaResult) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!propostaResult.length) {
      return res.status(404).json({ error: "Proposta não encontrada" });
    }

    const proposta = propostaResult[0];
    proposta.frete_status = proposta.frete_status || "definido";
    proposta.frete_valor = proposta.frete_valor ?? 0;

    const sqlItens = `
  SELECT 
    ip.id_item,
    ip.id_produto,
    ip.nome_produto,
    ip.descricao,
    ip.part_number,
    ip.quantidade,
    ip.preco_base,
    ip.preco_aplicado,
    ip.total_item,
    ip.prazo,
    p.imagem
  FROM itens_proposta ip
  LEFT JOIN produtos p
    ON p.id_produto = ip.id_produto
  WHERE ip.id_proposta = ?
`;

    db.query(sqlItens, [id], (err, itens) => {
      if (err) return res.status(500).json({ error: err.message });

      proposta.itens = itens.map((item) => ({
        id_item: item.id_item,
        id: item.id_produto,
        Nome: item.nome_produto,
        Descricao: item.descricao,
        PartNumber: item.part_number,
        quantidade: item.quantidade,
        precoBase: item.preco_base,
        valorUnitario: item.preco_aplicado,
        total: item.total_item,
        prazo: item.prazo,
        imagem: item.imagem ?? null,
      }));

      res.json(proposta);
    });
  });
});

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

async function buscarConfiguracoesMaxAllowed(dbConn) {
  const settingsRows = await queryAsync(
    dbConn,
    `
    SELECT
      ie_discount_percentage,
      max_total_discount_percentage,
      max_loyalty_discount_percentage,
      allow_loyalty_discount,
      allow_campaign_discount,
      allow_ie_discount
    FROM pricing_settings
    ORDER BY id DESC
    LIMIT 1
    `
  );

  const settings = settingsRows[0] || {};

  return {
    ie_discount_percentage: toNumber(settings.ie_discount_percentage, 0),
    max_total_discount_percentage:
      settings.max_total_discount_percentage !== null &&
      settings.max_total_discount_percentage !== undefined
        ? toNumber(settings.max_total_discount_percentage, 0)
        : null,
    max_loyalty_discount_percentage: toNumber(
      settings.max_loyalty_discount_percentage,
      0
    ),
    allow_loyalty_discount: Number(settings.allow_loyalty_discount) === 1,
    allow_campaign_discount: Number(settings.allow_campaign_discount) === 1,
    allow_ie_discount: Number(settings.allow_ie_discount) === 1,
  };
}

async function buscarMaiorFaixaAtiva(dbConn) {
  const rows = await queryAsync(
    dbConn,
    `
    SELECT discount_percentage
    FROM billing_ranges
    WHERE is_active = 1
    ORDER BY discount_percentage DESC, id DESC
    LIMIT 1
    `
  );

  return rows[0]?.discount_percentage !== null &&
    rows[0]?.discount_percentage !== undefined
    ? toNumber(rows[0].discount_percentage, 0)
    : 0;
}

async function buscarMaiorDescontoPagamentoAtivo(dbConn) {
  const rows = await queryAsync(
    dbConn,
    `
    SELECT MAX(pmr.adjustment_percentage) AS maior_desconto_pagamento
    FROM payment_method_ranges pmr
    INNER JOIN payment_methods pm
      ON pm.id = pmr.payment_method_id
    WHERE pm.is_active = 1
      AND pmr.is_active = 1
      AND pmr.adjustment_type = 'discount'
    `
  );

  return rows[0]?.maior_desconto_pagamento !== null &&
    rows[0]?.maior_desconto_pagamento !== undefined
    ? toNumber(rows[0].maior_desconto_pagamento, 0)
    : 0;
}

async function buscarPromocaoAtivaDoProduto(dbConn, idProduto) {
  if (!idProduto) return 0;

  const rows = await queryAsync(
    dbConn,
    `
    SELECT desconto_promocional
    FROM promocoes_produto
    WHERE id_produto = ?
      AND ativo = 1
      AND CURDATE() BETWEEN valida_de AND valida_ate
    ORDER BY desconto_promocional DESC, id_promocao DESC
    LIMIT 1
    `,
    [idProduto]
  );

  return rows[0]?.desconto_promocional !== null &&
    rows[0]?.desconto_promocional !== undefined
    ? toNumber(rows[0].desconto_promocional, 0)
    : 0;
}

function calcularCenarioMaximoPermitido({
  precoBaseUnitario,
  quantidade,
  faixaPercentual,
  fidelidadePercentual,
  promocaoPercentual,
  pagamentoPercentual,
  iePercentual,
  maxTotalDiscountPercentual,
}) {
  const qtd = toNumber(quantidade, 0);
  const precoBase = toNumber(precoBaseUnitario, 0);
  const totalBase = round2(precoBase * qtd);

  const descontoFaixaValor = round2(totalBase * toNumber(faixaPercentual, 0));
  const baseAposFaixa = round2(totalBase - descontoFaixaValor);

  const descontoFidelidadeValor = round2(
    baseAposFaixa * toNumber(fidelidadePercentual, 0)
  );
  const baseAposFidelidade = round2(baseAposFaixa - descontoFidelidadeValor);

  const descontoPromocaoValor = round2(
    baseAposFidelidade * toNumber(promocaoPercentual, 0)
  );
  const baseAposPromocao = round2(baseAposFidelidade - descontoPromocaoValor);

  const descontoPagamentoValor = round2(
    baseAposPromocao * toNumber(pagamentoPercentual, 0)
  );
  const baseAposPagamento = round2(baseAposPromocao - descontoPagamentoValor);

  const descontoIeValor = round2(baseAposPagamento * toNumber(iePercentual, 0));
  const baseFinalCalculada = round2(baseAposPagamento - descontoIeValor);

  let descontoTotalValor = round2(totalBase - baseFinalCalculada);
  let descontoTotalPercentual =
    totalBase > 0 ? descontoTotalValor / totalBase : 0;
  let menorPrecoAplicavel = baseFinalCalculada;
  let observacaoLimite = "Composição máxima permitida";

  if (
    maxTotalDiscountPercentual !== null &&
    maxTotalDiscountPercentual !== undefined &&
    descontoTotalPercentual > maxTotalDiscountPercentual
  ) {
    descontoTotalPercentual = toNumber(maxTotalDiscountPercentual, 0);
    descontoTotalValor = round2(totalBase * descontoTotalPercentual);
    menorPrecoAplicavel = round2(totalBase - descontoTotalValor);
    observacaoLimite = "Limitado pelo desconto máximo total configurado";
  }

  return {
    total_base: totalBase,

    desconto_faixa_valor: descontoFaixaValor,
    desconto_fidelidade_valor: descontoFidelidadeValor,
    desconto_promocao_valor: descontoPromocaoValor,
    desconto_pagamento_valor: descontoPagamentoValor,
    desconto_ie_valor: descontoIeValor,

    desconto_maximo_percentual: round2(descontoTotalPercentual * 100),
    desconto_maximo_valor: descontoTotalValor,
    menor_preco_aplicavel: menorPrecoAplicavel,
    observacao_limite: observacaoLimite,
  };
}

/* ======================================================
   🟩 CRIAR PROPOSTA (COM ITENS + TRANSAÇÃO)
   ✅ Se houver edição manual, cria fluxo de aprovação
   ✅ Agora resolve/cria cliente e salva id_cliente
   ====================================================== */
router.post("/", async (req, res) => {
  const id_vendedor = req.user.id_user;

  const { id_produto_principal, cliente, condicoes, valores, produtos, id_orcamento_origem } =
    req.body;
  const idOrcamentoOrigem = id_orcamento_origem ? Number(id_orcamento_origem) : null;

  const frete_status_raw =
    condicoes?.frete_status ?? valores?.frete_status ?? req.body?.frete_status;

  const frete_status =
    String(frete_status_raw || "definido").trim().toLowerCase() ===
    "sob_cotacao"
      ? "sob_cotacao"
      : "definido";

  const frete_valor_raw =
    condicoes?.frete_valor ?? valores?.frete_valor ?? req.body?.frete_valor;

  const frete_valor = parseBRLNumber(frete_valor_raw);
  const observacoes = (condicoes?.observacoes ?? "").toString().trim();

  if (frete_valor < 0) {
    return res
      .status(400)
      .json({ error: "Frete inválido (não pode ser negativo)." });
  }

  if (!Array.isArray(produtos) || produtos.length === 0) {
    return res
      .status(400)
      .json({ error: "Nenhum produto enviado na proposta." });
  }

  const possuiReducaoPreco = produtos.some((item) => itemReduziuPreco(item));

  const valorTotalOriginal = toNumber(
    req.body?.valorTotalOriginal ??
      req.body?.valor_total_original ??
      valores?.original ??
      valores?.totalOriginal ??
      valores?.subtotalOriginal ??
      valores?.finalOriginal ??
      valores?.calculado ??
      valores?.base ??
      valores?.final
  );

  const valorTotalSolicitado = toNumber(
    req.body?.valorTotalEditado ??
      req.body?.valor_total_editado ??
      req.body?.valorTotalSolicitado ??
      req.body?.valor_total_solicitado ??
      valores?.final
  );

  const statusProposta = possuiReducaoPreco ? STATUS.EM_APROVACAO : STATUS.ATIVA;
  const autorizacaoNecessaria = possuiReducaoPreco ? 1 : 0;
  const autorizada = possuiReducaoPreco ? 0 : 1;

  try {
    const numero_proposta = await gerarNumeroProposta(id_vendedor);

    db.getConnection((err, connection) => {
      if (err) return res.status(500).json({ error: err.message });

      connection.beginTransaction(async (err) => {
        if (err) {
          connection.release();
          return res.status(500).json({ error: err.message });
        }

        try {
          const idClienteFinal = await resolverOuCriarCliente(connection, cliente);

          const sqlProposta = `
            INSERT INTO propostas (
              id_vendedor,
              id_cliente,
              id_orcamento_origem,
              numero_proposta,
              id_produto_principal,
              nome_cliente,
              cpf_cnpj,
              email_cliente,
              telefone_cliente,
              cep,
              logradouro,
              numero,
              complemento,
              bairro,
              cidade,
              uf,
              endereco,
              pagamento,
              modalidade,
              frete,
              frete_status,
              frete_valor,
              condicao,
              observacoes,
              valor_total,
              autorizacao_necessaria,
              autorizada,
              status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `;

          const nomeCliente = pickClienteField(
            cliente,
            ["nome", "nomeRazaoSocial", "razaoSocial"],
            ""
          );

          const cpfCnpjCliente = pickClienteField(
            cliente,
            ["cpfCnpj", "cpf_cnpj"],
            ""
          );

          const emailCliente = pickClienteField(
            cliente,
            ["email", "email_cliente"],
            ""
          );

          const telefoneCliente = pickClienteField(
            cliente,
            ["telefone", "telefone_cliente"],
            ""
          );

          const cepCliente = pickClienteField(cliente, ["cep"], "");
          const logradouroCliente = pickClienteField(
            cliente,
            ["endereco", "logradouro"],
            ""
          );
          const numeroCliente = pickClienteField(cliente, ["numero"], "");
          const complementoCliente = pickClienteField(
            cliente,
            ["complemento"],
            ""
          );
          const bairroCliente = pickClienteField(cliente, ["bairro"], "");
          const cidadeCliente = pickClienteField(cliente, ["cidade"], "");
          const ufCliente = pickClienteField(cliente, ["uf"], "");

          const enderecoCompleto = `${logradouroCliente}, ${numeroCliente}${
            complementoCliente ? " - " + complementoCliente : ""
          }`;

          const valuesProposta = [
            id_vendedor,
            idClienteFinal,
            idOrcamentoOrigem,
            numero_proposta,
            id_produto_principal,
            nomeCliente,
            cpfCnpjCliente,
            emailCliente,
            telefoneCliente,
            cepCliente,
            logradouroCliente,
            numeroCliente,
            complementoCliente,
            bairroCliente,
            cidadeCliente,
            ufCliente,
            enderecoCompleto,
            condicoes.pagamento,
            condicoes.modalidade,
            condicoes.frete,
            frete_status,
            frete_valor,
            condicoes.condicao,
            observacoes,
            valorTotalSolicitado,
            autorizacaoNecessaria,
            autorizada,
            statusProposta,
          ];

          const resultProposta = await queryAsync(
            connection,
            sqlProposta,
            valuesProposta
          );
          const idProposta = resultProposta.insertId;

          // Marca o orçamento de origem como convertido
          if (idOrcamentoOrigem) {
            await queryAsync(
              connection,
              `UPDATE orcamentos SET status = 'convertido', atualizado_em = NOW() WHERE id_orcamento = ? AND status = 'gerado'`,
              [idOrcamentoOrigem]
            );
          }

          const sqlItem = `
            INSERT INTO itens_proposta (
              id_proposta,
              id_produto,
              nome_produto,
              descricao,
              part_number,
              quantidade,
              preco_base,
              preco_aplicado,
              prazo,
              total_item
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `;

          for (const item of produtos) {
            const rowsDescricao = await queryAsync(
              connection,
              `
              SELECT descricao
              FROM produtos
              WHERE id_produto = ?
              `,
              [item.id]
            );

            if (!rowsDescricao.length || !rowsDescricao[0].descricao) {
              throw new Error(`Produto ${item.id} sem descrição cadastrada`);
            }

            await queryAsync(connection, sqlItem, [
              idProposta,
              item.id,
              item.Nome,
              rowsDescricao[0].descricao,
              item.PartNumber,
              item.quantidade,
              item.precoBase ?? pickItemOriginalPrice(item),
              item.valorUnitario ?? pickItemRequestedPrice(item),
              item.prazo,
              item.total ?? pickItemRequestedTotal(item),
            ]);
          }

          let idAprovacao = null;

          if (possuiReducaoPreco) {
            const resultAprovacao = await queryAsync(
              connection,
              `
              INSERT INTO proposta_aprovacoes (
                id_proposta,
                id_solicitante,
                status,
                valor_total_original,
                valor_total_solicitado,
                valor_total_aprovado
              ) VALUES (?, ?, 'pendente', ?, ?, NULL)
              `,
              [
                idProposta,
                id_vendedor,
                valorTotalOriginal,
                valorTotalSolicitado,
              ]
            );

            idAprovacao = resultAprovacao.insertId;

            const itensCriados = await queryAsync(
              connection,
              `
              SELECT
                id_item,
                id_produto,
                nome_produto,
                descricao,
                quantidade,
                preco_base,
                preco_aplicado,
                total_item
              FROM itens_proposta
              WHERE id_proposta = ?
              ORDER BY id_item ASC
              `,
              [idProposta]
            );

            for (const itemDb of itensCriados) {
              const itemFront =
                produtos.find((p) => Number(p.id) === Number(itemDb.id_produto)) ||
                {};

              const precoOriginal =
                pickItemOriginalPrice(itemFront) || toNumber(itemDb.preco_base);
              const precoSolicitado =
                pickItemRequestedPrice(itemFront) ||
                toNumber(itemDb.preco_aplicado);

              const totalOriginal =
                pickItemOriginalTotal(itemFront) ||
                precoOriginal * toNumber(itemDb.quantidade);

              const totalSolicitado =
                pickItemRequestedTotal(itemFront) ||
                precoSolicitado * toNumber(itemDb.quantidade);

              await queryAsync(
                connection,
                `
                INSERT INTO proposta_aprovacao_itens (
                  id_aprovacao,
                  id_item_proposta,
                  id_produto,
                  descricao,
                  quantidade,
                  preco_original,
                  preco_solicitado,
                  preco_aprovado,
                  total_original,
                  total_solicitado,
                  total_aprovado,
                  alterado
                ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, NULL, ?)
                `,
                [
                  idAprovacao,
                  itemDb.id_item,
                  itemDb.id_produto,
                  itemDb.descricao,
                  itemDb.quantidade,
                  precoOriginal,
                  precoSolicitado,
                  totalOriginal,
                  totalSolicitado,
                  itemReduziuPreco(itemFront) ? 1 : 0,
                ]
              );
            }

            const aprovadores = await buscarAprovadores(connection);

            for (const aprovador of aprovadores) {
              await criarNotificacao(connection, {
                id_usuario: aprovador.id_user,
                titulo: "Proposta aguardando aprovação",
                mensagem: `A proposta ${numero_proposta} do vendedor ${
                  req.user?.nome || "vendedor"
                } necessita de aprovação.`,
                link: `/admin/aprovacoes/${idProposta}`,
              });
            }
          }

          connection.commit((err) => {
            if (err) {
              return connection.rollback(() => {
                connection.release();
                res.status(500).json({ error: err.message });
              });
            }

            connection.release();

            res.json({
              success: true,
              id_proposta: idProposta,
              id_aprovacao: idAprovacao,
              id_cliente: idClienteFinal,
              numero_proposta,
              autorizacao_necessaria: Boolean(autorizacaoNecessaria),
              status: statusProposta,
              message: possuiReducaoPreco
                ? "Proposta criada e enviada para aprovação."
                : "Proposta criada com sucesso.",
            });
          });
        } catch (err) {
          connection.rollback(() => {
            connection.release();
            res.status(500).json({ error: err.message });
          });
        }
      });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ======================================================
   🔄 ATUALIZAR STATUS
   ✅ Se sair de "em_negociacao" para rejeitada/expirada:
      devolve itens "pronta entrega" de em_negociacao -> disponivel
   ====================================================== */
router.put("/status/:id", (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!status) {
    return res.status(400).json({ error: "Status não enviado" });
  }

  const STATUS_DEVOLVE_ESTOQUE = new Set([
    STATUS.REJEITADA_CLIENTE,
    STATUS.REJEITADA_GESTOR,
    STATUS.EXPIRADA,
  ]);

  db.getConnection((err, connection) => {
    if (err) return res.status(500).json({ error: err.message });

    connection.beginTransaction(async (err) => {
      if (err) {
        connection.release();
        return res.status(500).json({ error: err.message });
      }

      try {
        const propostaRows = await new Promise((resolve, reject) => {
          connection.query(
            `
            SELECT id_proposta, status
            FROM propostas
            WHERE id_proposta = ?
            LIMIT 1
            `,
            [id],
            (err, rows) => (err ? reject(err) : resolve(rows || []))
          );
        });

        const proposta = propostaRows[0];
        if (!proposta) throw new Error("Proposta não encontrada");

        const statusAtual = proposta.status;

        const precisaDevolver =
          statusAtual === STATUS.EM_NEGOCIACAO && STATUS_DEVOLVE_ESTOQUE.has(status);

        if (precisaDevolver) {
          const itens = await new Promise((resolve, reject) => {
            connection.query(
              `
              SELECT id_produto, quantidade, prazo
              FROM itens_proposta
              WHERE id_proposta = ?
              `,
              [id],
              (err, rows) => (err ? reject(err) : resolve(rows || []))
            );
          });

          const itensProntaEntrega = (itens || []).filter((it) =>
            isProntaEntrega(it.prazo)
          );

          for (const it of itensProntaEntrega) {
            const idProduto = Number(it.id_produto);
            const qtd = Number(it.quantidade);

            if (!idProduto || qtd <= 0) continue;

            const result = await new Promise((resolve, reject) => {
              connection.query(
                `
                UPDATE estoque_produtos
                SET 
                  disponivel = disponivel + ?,
                  em_negociacao = em_negociacao - ?
                WHERE id_produto = ?
                  AND em_negociacao >= ?
                `,
                [qtd, qtd, idProduto, qtd],
                (err, r) => (err ? reject(err) : resolve(r))
              );
            });

            if (!result.affectedRows) {
              throw new Error(
                `Falha ao devolver estoque do produto ${idProduto}. em_negociacao insuficiente (qtd=${qtd}).`
              );
            }
          }
        }

        await new Promise((resolve, reject) => {
          connection.query(
            `
            UPDATE propostas 
            SET status = ?, atualizada_em = NOW()
            WHERE id_proposta = ?
            `,
            [status, id],
            (err) => (err ? reject(err) : resolve())
          );
        });

        connection.commit(() => {
          connection.release();
          return res.json({
            success: true,
            devolveu_estoque: precisaDevolver,
            status_anterior: statusAtual,
            status_novo: status,
          });
        });
      } catch (e) {
        connection.rollback(() => {
          connection.release();
          return res.status(500).json({ error: e.message || String(e) });
        });
      }
    });
  });
});

/* ======================================================
   🟢 ACEITAR APROVAÇÃO
   ====================================================== */
router.put(
  "/aprovacoes/:id_proposta/aceitar",
  verifyToken,
  checkModulePermission("gestao_comercial"),
  async (req, res) => {
    const { id_proposta } = req.params;

    db.getConnection((err, connection) => {
      if (err) return res.status(500).json({ error: err.message });

      connection.beginTransaction(async (err) => {
        if (err) {
          connection.release();
          return res.status(500).json({ error: err.message });
        }

        try {
          const rowsProposta = await queryAsync(
            connection,
            `
            SELECT id_proposta, id_vendedor, numero_proposta, pdf_path, status
            FROM propostas
            WHERE id_proposta = ?
            LIMIT 1
            `,
            [id_proposta]
          );

          if (!rowsProposta.length) {
            throw new Error("Proposta não encontrada.");
          }

          const proposta = rowsProposta[0];

          const rowsAprovacao = await queryAsync(
            connection,
            `
            SELECT *
            FROM proposta_aprovacoes
            WHERE id_proposta = ?
            ORDER BY id DESC
            LIMIT 1
            `,
            [id_proposta]
          );

          if (!rowsAprovacao.length) {
            throw new Error("Aprovação não encontrada.");
          }

          const aprovacao = rowsAprovacao[0];

          if (aprovacao.status !== "pendente") {
            throw new Error("Esta aprovação já foi decidida.");
          }

          const itens = await queryAsync(
            connection,
            `
            SELECT *
            FROM proposta_aprovacao_itens
            WHERE id_aprovacao = ?
            `,
            [aprovacao.id]
          );

          for (const item of itens) {
            const precoFinal = toNumber(item.preco_solicitado);
            const totalFinal = toNumber(item.total_solicitado);

            await queryAsync(
              connection,
              `
              UPDATE itens_proposta
              SET preco_aplicado = ?, total_item = ?
              WHERE id_item = ?
              `,
              [precoFinal, totalFinal, item.id_item_proposta]
            );

            await queryAsync(
              connection,
              `
              UPDATE proposta_aprovacao_itens
              SET preco_aprovado = ?, total_aprovado = ?
              WHERE id = ?
              `,
              [precoFinal, totalFinal, item.id]
            );
          }

          await queryAsync(
            connection,
            `
            UPDATE proposta_aprovacoes
            SET
              id_aprovador = ?,
              status = 'aprovada',
              valor_total_aprovado = ?,
              decidido_em = NOW()
            WHERE id = ?
            `,
            [req.user.id_user, aprovacao.valor_total_solicitado, aprovacao.id]
          );

          await queryAsync(
            connection,
            `
            UPDATE propostas
            SET
              valor_total = ?,
              autorizada = 1,
              status = 'para_faturar',
              atualizada_em = NOW()
            WHERE id_proposta = ?
            `,
            [aprovacao.valor_total_solicitado, id_proposta]
          );

          try {
            await criarNotificacao(connection, {
              id_usuario: proposta.id_vendedor,
              titulo: "Proposta aprovada",
              mensagem: `Sua proposta ${proposta.numero_proposta} foi aprovada pelo gestor e está pronta para faturamento.`,
              link: `/propostas?tab=para_faturar`,
            });
          } catch (notifErr) {
            console.error("[aceitar] Falha ao criar notificação:", notifErr);
          }

          connection.commit(() => {
            connection.release();
            res.json({
              success: true,
              status: "aprovada",
              proposta_status: "para_faturar",
            });
          });
        } catch (err) {
          connection.rollback(() => {
            connection.release();
            res.status(500).json({ error: err.message });
          });
        }
      });
    });
  }
);

/* ======================================================
   🔴 REJEITAR APROVAÇÃO
   ====================================================== */
router.put(
  "/aprovacoes/:id_proposta/rejeitar",
  verifyToken,
  checkModulePermission("gestao_comercial"),
  async (req, res) => {
  const { id_proposta } = req.params;
  const observacao = (req.body?.observacao ?? "").toString().trim();

  db.getConnection((err, connection) => {
    if (err) return res.status(500).json({ error: err.message });

    connection.beginTransaction(async (err) => {
      if (err) {
        connection.release();
        return res.status(500).json({ error: err.message });
      }

      try {
        const rowsAprovacao = await queryAsync(
          connection,
          `
          SELECT *
          FROM proposta_aprovacoes
          WHERE id_proposta = ?
          ORDER BY id DESC
          LIMIT 1
          `,
          [id_proposta]
        );

        if (!rowsAprovacao.length) {
          throw new Error("Aprovação não encontrada.");
        }

        const aprovacao = rowsAprovacao[0];
        if (aprovacao.status !== "pendente") {
          throw new Error("Esta aprovação já foi decidida.");
        }

        const rowsPropostaRejeitar = await queryAsync(
          connection,
          `SELECT id_vendedor, numero_proposta FROM propostas WHERE id_proposta = ? LIMIT 1`,
          [id_proposta]
        );
        const propostaRejeitar = rowsPropostaRejeitar[0] ?? {};

        await queryAsync(
          connection,
          `
          UPDATE proposta_aprovacoes
          SET
            id_aprovador = ?,
            status = 'rejeitada',
            observacao_aprovador = ?,
            decidido_em = NOW()
          WHERE id = ?
          `,
          [req.user.id_user, observacao, aprovacao.id]
        );

        await queryAsync(
          connection,
          `
          UPDATE propostas
          SET
            autorizada = -1,
            status = 'rejeitada_gestor',
            atualizada_em = NOW()
          WHERE id_proposta = ?
          `,
          [id_proposta]
        );

        try {
          if (propostaRejeitar.id_vendedor) {
            const motivoTexto = observacao ? ` Motivo: ${observacao}` : "";
            await criarNotificacao(connection, {
              id_usuario: propostaRejeitar.id_vendedor,
              titulo: "Proposta recusada",
              mensagem: `Sua proposta ${propostaRejeitar.numero_proposta} foi recusada pelo gestor.${motivoTexto}`,
              link: `/propostas?tab=recusada`,
            });
          }
        } catch (notifErr) {
          console.error("[rejeitar] Falha ao criar notificação:", notifErr);
        }

        connection.commit(() => {
          connection.release();
          res.json({
            success: true,
            status: "rejeitada",
            proposta_status: "rejeitada_gestor",
          });
        });
      } catch (err) {
        connection.rollback(() => {
          connection.release();
          res.status(500).json({ error: err.message });
        });
      }
    });
  });
});

/* ======================================================
   🟠 EDITAR APROVAÇÃO (DIRETOR AJUSTA VALORES)
   ====================================================== */
router.put(
  "/aprovacoes/:id_proposta/editar",
  verifyToken,
  checkModulePermission("gestao_comercial"),
  async (req, res) => {

  const { id_proposta } = req.params;
  const itensEditados = Array.isArray(req.body?.itens) ? req.body.itens : [];
  const valorTotalAprovado = toNumber(
    req.body?.valorTotalAprovado ??
      req.body?.valor_total_aprovado ??
      req.body?.valorTotalEditado
  );

  if (!itensEditados.length) {
    return res.status(400).json({ error: "Nenhum item editado enviado." });
  }

  db.getConnection((err, connection) => {
    if (err) return res.status(500).json({ error: err.message });

    connection.beginTransaction(async (err) => {
      if (err) {
        connection.release();
        return res.status(500).json({ error: err.message });
      }

      try {
        const rowsAprovacao = await queryAsync(
          connection,
          `
          SELECT *
          FROM proposta_aprovacoes
          WHERE id_proposta = ?
          ORDER BY id DESC
          LIMIT 1
          `,
          [id_proposta]
        );

        if (!rowsAprovacao.length) {
          throw new Error("Aprovação não encontrada.");
        }

        const aprovacao = rowsAprovacao[0];
        if (aprovacao.status !== "pendente") {
          throw new Error("Esta aprovação já foi decidida.");
        }

        const rowsPropostaEditar = await queryAsync(
          connection,
          `SELECT id_vendedor, numero_proposta FROM propostas WHERE id_proposta = ? LIMIT 1`,
          [id_proposta]
        );
        const propostaEditar = rowsPropostaEditar[0] ?? {};

        for (const item of itensEditados) {
          const idItemAprovacao = Number(item.id ?? item.id_item_aprovacao);
          const precoAprovado = toNumber(
            item.precoAprovado ??
              item.preco_aprovado ??
              item.valorUnitario ??
              item.valor_unitario
          );
          const totalAprovado = toNumber(
            item.totalAprovado ?? item.total_aprovado ?? item.total
          );

          const rowsItemAprovacao = await queryAsync(
            connection,
            `
            SELECT *
            FROM proposta_aprovacao_itens
            WHERE id = ? AND id_aprovacao = ?
            LIMIT 1
            `,
            [idItemAprovacao, aprovacao.id]
          );

          if (!rowsItemAprovacao.length) {
            throw new Error(
              `Item de aprovação ${idItemAprovacao} não encontrado.`
            );
          }

          const itemAprovacao = rowsItemAprovacao[0];

          await queryAsync(
            connection,
            `
            UPDATE proposta_aprovacao_itens
            SET preco_aprovado = ?, total_aprovado = ?
            WHERE id = ?
            `,
            [precoAprovado, totalAprovado, idItemAprovacao]
          );

          await queryAsync(
            connection,
            `
            UPDATE itens_proposta
            SET preco_aplicado = ?, total_item = ?
            WHERE id_item = ?
            `,
            [precoAprovado, totalAprovado, itemAprovacao.id_item_proposta]
          );
        }

        await queryAsync(
          connection,
          `
          UPDATE proposta_aprovacoes
          SET
            id_aprovador = ?,
            status = 'ajustada',
            valor_total_aprovado = ?,
            decidido_em = NOW()
          WHERE id = ?
          `,
          [req.user.id_user, valorTotalAprovado, aprovacao.id]
        );

        await queryAsync(
          connection,
          `
          UPDATE propostas
          SET
            valor_total = ?,
            autorizada = 1,
            status = 'em_negociacao',
            pdf_path = NULL,
            negociacao_expira_em = DATE_ADD(NOW(), INTERVAL 15 DAY),
            atualizada_em = NOW()
          WHERE id_proposta = ?
          `,
          [valorTotalAprovado, id_proposta]
        );

        try {
          if (propostaEditar.id_vendedor) {
            await criarNotificacao(connection, {
              id_usuario: propostaEditar.id_vendedor,
              titulo: "Proposta com preço ajustado",
              mensagem: `O gestor ajustou os valores da proposta ${propostaEditar.numero_proposta}. Verifique os novos preços e prossiga com a negociação.`,
              link: `/propostas?tab=em_negociacao`,
            });
          }
        } catch (notifErr) {
          console.error("[editar] Falha ao criar notificação:", notifErr);
        }

        connection.commit(() => {
          connection.release();
          res.json({
            success: true,
            status: "ajustada",
            proposta_status: "em_negociacao",
          });
        });
      } catch (err) {
        connection.rollback(() => {
          connection.release();
          res.status(500).json({ error: err.message });
        });
      }
    });
  });
});

/* ======================================================
   🟢 (LEGADO) APROVAR OU REPROVAR PROPOSTA PELO GESTOR
   ✅ Mantido por compatibilidade com chamadas antigas
   ====================================================== */
router.put("/aprovar/:id", async (req, res) => {
  const { id } = req.params;
  const { aprovada } = req.body;

  if (aprovada) {
    req.params.id_proposta = id;
    return router.handle(
      {
        ...req,
        method: "PUT",
        url: `/aprovacoes/${id}/aceitar`,
        params: { id_proposta: id },
      },
      res
    );
  }

  req.params.id_proposta = id;
  return router.handle(
    {
      ...req,
      method: "PUT",
      url: `/aprovacoes/${id}/rejeitar`,
      params: { id_proposta: id },
      body: { observacao: req.body?.observacao ?? "" },
    },
    res
  );
});

/* ======================================================
   📄 GERAR PDF COM PUPPETEER
   ====================================================== */
router.post("/pdf", async (req, res) => {
  let browser;

  try {
    const { html } = req.body;

    if (!html || typeof html !== "string") {
      return res.status(400).json({ error: "HTML não enviado" });
    }

    browser = await puppeteer.launch({
      headless: "new",
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
    });

    const page = await browser.newPage();

    await page.setViewport({ width: 1280, height: 1800 });

    await page.setContent(html, {
      waitUntil: ["load", "domcontentloaded", "networkidle0"],
      timeout: 120000,
    });

    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "10mm", bottom: "10mm", left: "10mm", right: "10mm" },
      timeout: 120000,
    });

    const pdfFinal = await comprimirPdfBuffer(pdf);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=proposta.pdf");
    return res.send(pdfFinal);
  } catch (error) {
    console.error("❌ Erro ao gerar PDF (detalhado):", error);

    return res.status(500).json({
      error: "Erro ao gerar PDF",
      details: error?.message || String(error),
    });
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch {}
    }
  }
});

/* ======================================================
   📥 SALVAR PDF DA PROPOSTA
   ✅ Comporta-se diferente conforme o status atual
   - ativa        -> salva PDF, entra em negociação, seta expiração e move estoque
   - em_aprovacao -> salva PDF e mantém em aprovação
   ====================================================== */
router.post("/upload-pdf", upload.single("pdf"), (req, res) => {
  const { numero_proposta } = req.body;

  if (!req.file || !numero_proposta) {
    return res.status(400).json({ error: "Dados incompletos" });
  }

  const pdfPath = `/uploads/propostas/${req.file.filename}`;

  db.getConnection((err, connection) => {
    if (err) return res.status(500).json({ error: err.message });

    connection.beginTransaction(async (err) => {
      if (err) {
        connection.release();
        return res.status(500).json({ error: err.message });
      }

      try {
        const rowsProposta = await queryAsync(
          connection,
          `
          SELECT id_proposta, pdf_path, status
          FROM propostas
          WHERE numero_proposta = ?
          LIMIT 1
          `,
          [numero_proposta]
        );

        const proposta = rowsProposta[0];

        if (!proposta) throw new Error("Proposta não encontrada");
        if (proposta.pdf_path) {
          throw new Error("PDF já foi salvo anteriormente para esta proposta");
        }

        if (proposta.status === STATUS.EM_APROVACAO) {
          await queryAsync(
            connection,
            `
            UPDATE propostas
            SET 
              pdf_path = ?,
              atualizada_em = NOW()
            WHERE id_proposta = ?
            `,
            [pdfPath, proposta.id_proposta]
          );

          connection.commit(() => {
            connection.release();
            res.json({
              success: true,
              pdf_path: pdfPath,
              status: STATUS.EM_APROVACAO,
              message: "PDF salvo com sucesso para proposta em aprovação.",
            });
          });

          return;
        }

        const itens = await queryAsync(
          connection,
          `
          SELECT id_produto, quantidade, prazo
          FROM itens_proposta
          WHERE id_proposta = ?
          `,
          [proposta.id_proposta]
        );

        const itensProntaEntrega = itens.filter((it) =>
          isProntaEntrega(it.prazo)
        );

        for (const it of itensProntaEntrega) {
          const idProduto = Number(it.id_produto);
          const qtd = Number(it.quantidade);

          if (!idProduto || qtd <= 0) continue;

          const result = await queryAsync(
            connection,
            `
            UPDATE estoque_produtos
            SET 
              disponivel = disponivel - ?,
              em_negociacao = em_negociacao + ?
            WHERE id_produto = ?
              AND disponivel >= ?
            `,
            [qtd, qtd, idProduto, qtd]
          );

          if (!result.affectedRows) {
            throw new Error(
              `Estoque insuficiente para produto ${idProduto}. Necessário: ${qtd}`
            );
          }
        }

        await queryAsync(
          connection,
          `
          UPDATE propostas
          SET 
            pdf_path = ?,
            status = 'em_negociacao',
            negociacao_expira_em = DATE_ADD(NOW(), INTERVAL 15 DAY),
            atualizada_em = NOW()
          WHERE id_proposta = ?
          `,
          [pdfPath, proposta.id_proposta]
        );

        connection.commit(() => {
          connection.release();
          res.json({
            success: true,
            pdf_path: pdfPath,
            status: STATUS.EM_NEGOCIACAO,
            negociacao_expira_em_em_dias: 3,
            message: "PDF salvo e proposta enviada para negociação.",
          });
        });
      } catch (err) {
        connection.rollback(() => {
          connection.release();
          res.status(500).json({ error: err.message });
        });
      }
    });
  });
});

/* ======================================================
   🔁 REENVIAR PARA APROVAÇÃO
   ====================================================== */
router.put("/:id_proposta/reenviar-aprovacao", async (req, res) => {
  const { id_proposta } = req.params;

  db.getConnection((err, connection) => {
    if (err) return res.status(500).json({ error: err.message });

    connection.beginTransaction(async (err) => {
      if (err) {
        connection.release();
        return res.status(500).json({ error: err.message });
      }

      try {
        const rowsProposta = await queryAsync(
          connection,
          `
          SELECT *
          FROM propostas
          WHERE id_proposta = ?
          LIMIT 1
          `,
          [id_proposta]
        );

        if (!rowsProposta.length) {
          throw new Error("Proposta não encontrada.");
        }

        const proposta = rowsProposta[0];

        const itens = await queryAsync(
          connection,
          `
          SELECT *
          FROM itens_proposta
          WHERE id_proposta = ?
          `,
          [id_proposta]
        );

        const novaAprovacao = await queryAsync(
          connection,
          `
          INSERT INTO proposta_aprovacoes (
            id_proposta,
            valor_total_original,
            valor_total_solicitado,
            status,
            criado_em
          )
          VALUES (?, ?, ?, 'pendente', NOW())
          `,
          [id_proposta, proposta.valor_total, proposta.valor_total]
        );

        const idAprovacao = novaAprovacao.insertId;

        for (const item of itens) {
          await queryAsync(
            connection,
            `
            INSERT INTO proposta_aprovacao_itens (
              id_aprovacao,
              id_item_proposta,
              id_produto,
              descricao,
              quantidade,
              preco_original,
              preco_solicitado,
              total_original,
              total_solicitado
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
              idAprovacao,
              item.id_item,
              item.id_produto,
              item.descricao,
              item.quantidade,
              item.preco_aplicado,
              item.preco_aplicado,
              item.total_item,
              item.total_item,
            ]
          );
        }

        await queryAsync(
          connection,
          `
          UPDATE propostas
          SET
            autorizada = 0,
            status = 'em_aprovacao',
            atualizada_em = NOW()
          WHERE id_proposta = ?
          `,
          [id_proposta]
        );

        connection.commit(() => {
          connection.release();
          res.json({
            success: true,
            proposta_status: "em_aprovacao",
          });
        });
      } catch (err) {
        connection.rollback(() => {
          connection.release();
          res.status(500).json({ error: err.message });
        });
      }
    });
  });
});

/* ======================================================
   🔁 SUBSTITUIR PDF DA PROPOSTA
   ✅ Usado quando o gestor edita preço e gera novo PDF
   - substitui pdf_path antigo
   - não altera status
   - não mexe em estoque
   ====================================================== */
router.post("/replace-pdf", upload.single("pdf"), (req, res) => {
  const { numero_proposta } = req.body;

  if (!req.file || !numero_proposta) {
    return res.status(400).json({
      error: "Dados incompletos",
      debug: {
        numero_proposta,
        fileRecebido: !!req.file,
      },
    });
  }

  const novoPdfPath = `/uploads/propostas/${req.file.filename}`;
  const novoArquivoFisico = path.resolve(
    novoPdfPath.startsWith("/") ? `.${novoPdfPath}` : novoPdfPath
  );

  db.getConnection((err, connection) => {
    if (err) return res.status(500).json({ error: err.message });

    connection.beginTransaction(async (err) => {
      if (err) {
        connection.release();
        return res.status(500).json({ error: err.message });
      }

      try {
        const rowsProposta = await queryAsync(
          connection,
          `
          SELECT id_proposta, pdf_path, status
          FROM propostas
          WHERE numero_proposta = ?
          LIMIT 1
          `,
          [numero_proposta]
        );

        const proposta = rowsProposta[0];

        if (!proposta) {
          throw new Error("Proposta não encontrada");
        }

        const pdfAntigoPath = proposta.pdf_path
          ? path.resolve(
              proposta.pdf_path.startsWith("/")
                ? `.${proposta.pdf_path}`
                : proposta.pdf_path
            )
          : null;

        await queryAsync(
          connection,
          `
          UPDATE propostas
          SET
            pdf_path = ?,
            atualizada_em = NOW()
          WHERE id_proposta = ?
          `,
          [novoPdfPath, proposta.id_proposta]
        );

        connection.commit(() => {
          connection.release();

          if (pdfAntigoPath && fs.existsSync(pdfAntigoPath)) {
            try {
              fs.unlinkSync(pdfAntigoPath);
            } catch (unlinkError) {
              console.warn(
                "Não foi possível remover o PDF antigo:",
                unlinkError
              );
            }
          }

          return res.json({
            success: true,
            pdf_path: novoPdfPath,
            status: proposta.status,
            message: "PDF substituído com sucesso.",
          });
        });
      } catch (err) {
        console.error("ERRO NO REPLACE PDF:", err);

        connection.rollback(() => {
          connection.release();

          if (fs.existsSync(novoArquivoFisico)) {
            try {
              fs.unlinkSync(novoArquivoFisico);
            } catch (unlinkError) {
              console.warn(
                "Não foi possível remover o novo PDF após erro:",
                unlinkError
              );
            }
          }

          return res.status(500).json({ error: err.message });
        });
      }
    });
  });
});

/* ======================================================
   DELETE /api/propostas/:id  — exclui proposta e tudo associado
   ====================================================== */
/* ============================================================
   PATCH /:id/restaurar — remove soft delete (admin/gestor)
   ============================================================ */
router.patch("/:id/restaurar", verifyToken, async (req, res) => {
  const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);
  if (!isAdmin) return res.status(403).json({ ok: false, error: "Sem permissão." });

  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false, error: "ID inválido." });

  await new Promise((resolve, reject) => {
    db.query(
      "UPDATE propostas SET excluido_em = NULL, excluido_por = NULL WHERE id_proposta = ?",
      [id],
      (err) => (err ? reject(err) : resolve())
    );
  });

  res.json({ ok: true });
});

/* ============================================================
   PATCH /:id/reativar — reativa proposta expirada (admin/gestor)
   Verifica estoque de itens pronta entrega, reserva e reabre.
   ============================================================ */
router.patch("/:id/reativar", verifyToken, async (req, res) => {
  const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);
  if (!isAdmin) return res.status(403).json({ ok: false, error: "Sem permissão." });

  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false, error: "ID inválido." });

  const rows = await new Promise((resolve, reject) => {
    db.query(
      "SELECT id_proposta, status FROM propostas WHERE id_proposta = ? LIMIT 1",
      [id],
      (err, r) => (err ? reject(err) : resolve(r))
    );
  });
  if (!rows.length) return res.status(404).json({ ok: false, error: "Proposta não encontrada." });
  if (rows[0].status !== "expirada") {
    return res.status(409).json({ ok: false, error: "Só é possível reativar propostas expiradas." });
  }

  const itens = await new Promise((resolve, reject) => {
    db.query(
      "SELECT id_produto, nome_produto, quantidade, prazo FROM itens_proposta WHERE id_proposta = ?",
      [id],
      (err, r) => (err ? reject(err) : resolve(r))
    );
  });

  const itensPE = itens.filter((i) => isProntaEntrega(i.prazo));

  // Verificar disponibilidade de cada item pronta entrega
  const semEstoque = [];
  for (const it of itensPE) {
    const [est] = await new Promise((resolve, reject) => {
      db.query(
        "SELECT disponivel FROM estoque_produtos WHERE id_produto = ? LIMIT 1",
        [it.id_produto],
        (err, r) => (err ? reject(err) : resolve(r))
      );
    });
    if (!est || Number(est.disponivel) < Number(it.quantidade)) {
      semEstoque.push({
        nome_produto: it.nome_produto,
        necessario: Number(it.quantidade),
        disponivel: Number(est?.disponivel ?? 0),
      });
    }
  }

  if (semEstoque.length > 0) {
    return res.status(409).json({
      ok: false,
      error: "Estoque insuficiente para reativar esta proposta.",
      itens: semEstoque,
    });
  }

  // Reservar estoque
  for (const it of itensPE) {
    await new Promise((resolve, reject) => {
      db.query(
        `UPDATE estoque_produtos
            SET disponivel = disponivel - ?, em_negociacao = em_negociacao + ?
          WHERE id_produto = ? AND disponivel >= ?`,
        [it.quantidade, it.quantidade, it.id_produto, it.quantidade],
        (err) => (err ? reject(err) : resolve())
      );
    });
  }

  // Reativar proposta com novo prazo de 15 dias
  await new Promise((resolve, reject) => {
    db.query(
      `UPDATE propostas
          SET status = 'em_negociacao',
              negociacao_expira_em = DATE_ADD(NOW(), INTERVAL 15 DAY),
              atualizada_em = NOW()
        WHERE id_proposta = ?`,
      [id],
      (err) => (err ? reject(err) : resolve())
    );
  });

  res.json({ ok: true });
});

/* ============================================================
   Funções puras exportadas para testes
   ============================================================ */
export function calcularTotalProposta(itens, frete_valor = 0) {
  const subtotal = itens.reduce(
    (acc, i) => acc + toNumber(i.quantidade) * toNumber(i.preco_aplicado),
    0
  );
  return subtotal + toNumber(frete_valor);
}

export function detectarReducaoPreco(itens) {
  return itens.some(
    (i) => toNumber(i.preco_aplicado) < toNumber(i.preco_base)
  );
}

export function validarStatusEditavel(status) {
  return status === "ativa" || status === "em_negociacao";
}

/* ============================================================
   PUT /:id — editar proposta (sem tocar estoque)
   ============================================================ */
router.put("/:id", verifyToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false, error: "ID inválido." });

  const { cliente = {}, condicoes = {}, itens = [] } = req.body;

  if (!itens.length) {
    return res.status(400).json({ ok: false, error: "A proposta deve ter pelo menos 1 item." });
  }

  db.getConnection(async (connErr, connection) => {
    if (connErr) return res.status(500).json({ ok: false, error: connErr.message });

    try {
      const rows = await queryAsync(
        connection,
        "SELECT id_proposta, id_vendedor, status, numero_proposta FROM propostas WHERE id_proposta = ? AND excluido_em IS NULL LIMIT 1",
        [id]
      );

      if (!rows.length) {
        connection.release();
        return res.status(404).json({ ok: false, error: "Proposta não encontrada." });
      }

      const proposta = rows[0];
      const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);

      if (!isAdmin && proposta.id_vendedor !== req.user.id_user) {
        connection.release();
        return res.status(403).json({ ok: false, error: "Sem permissão para editar esta proposta." });
      }

      if (!validarStatusEditavel(proposta.status)) {
        connection.release();
        return res.status(409).json({
          ok: false,
          error: `Não é possível editar uma proposta com status "${proposta.status}".`,
        });
      }

      const temReducao = detectarReducaoPreco(itens);
      const freteValor = toNumber(condicoes.frete_valor ?? 0);
      const valorTotal = calcularTotalProposta(itens, freteValor);
      const novoStatus = temReducao ? "em_aprovacao" : proposta.status;
      const autorizacaoNecessaria = temReducao ? 1 : 0;
      const autorizada = temReducao ? 0 : null;

      await new Promise((resolve, reject) => connection.beginTransaction((e) => (e ? reject(e) : resolve())));

      await queryAsync(connection, `
        UPDATE propostas SET
          nome_cliente          = ?,
          cpf_cnpj              = ?,
          email_cliente         = ?,
          telefone_cliente      = ?,
          cep                   = ?,
          logradouro            = ?,
          numero                = ?,
          complemento           = ?,
          bairro                = ?,
          cidade                = ?,
          uf                    = ?,
          pagamento             = ?,
          modalidade            = ?,
          frete                 = ?,
          frete_status          = ?,
          frete_valor           = ?,
          condicao              = ?,
          observacoes           = ?,
          valor_total           = ?,
          status                = ?,
          autorizacao_necessaria = ?,
          autorizada            = ?,
          atualizada_em         = NOW()
        WHERE id_proposta = ?
      `, [
        cliente.nomeRazaoSocial ?? null,
        cliente.cpfCnpj ?? null,
        cliente.email ?? null,
        cliente.telefone ?? null,
        cliente.cep ?? null,
        cliente.endereco ?? null,
        cliente.numero ?? null,
        cliente.complemento ?? null,
        cliente.bairro ?? null,
        cliente.cidade ?? null,
        cliente.uf ?? null,
        condicoes.pagamento ?? null,
        condicoes.modalidade ?? null,
        condicoes.frete ?? null,
        condicoes.frete_status ?? "definido",
        freteValor,
        condicoes.condicao ?? null,
        condicoes.observacoes ?? null,
        valorTotal,
        novoStatus,
        autorizacaoNecessaria,
        autorizada,
        id,
      ]);

      await queryAsync(connection, "DELETE FROM proposta_aprovacao_itens WHERE id_item_proposta IN (SELECT id_item FROM itens_proposta WHERE id_proposta = ?)", [id]);
      await queryAsync(connection, "DELETE FROM itens_proposta WHERE id_proposta = ?", [id]);

      for (const item of itens) {
        await queryAsync(connection, `
          INSERT INTO itens_proposta
            (id_proposta, id_produto, nome_produto, descricao, part_number, quantidade, preco_base, preco_aplicado, total_item, prazo)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          id,
          item.id_produto ?? null,
          item.nome_produto ?? item.Nome ?? null,
          item.descricao ?? item.Descricao ?? null,
          item.part_number ?? item.PartNumber ?? null,
          toNumber(item.quantidade),
          toNumber(item.preco_base),
          toNumber(item.preco_aplicado),
          toNumber(item.quantidade) * toNumber(item.preco_aplicado),
          item.prazo ?? null,
        ]);
      }

      let idAprovacao = null;

      if (temReducao) {
        const valorOriginal = itens.reduce(
          (acc, i) => acc + toNumber(i.quantidade) * toNumber(i.preco_base),
          0
        ) + freteValor;

        const resAprovacao = await queryAsync(connection, `
          INSERT INTO proposta_aprovacoes
            (id_proposta, id_solicitante, status, valor_total_original, valor_total_solicitado, valor_total_aprovado)
          VALUES (?, ?, 'pendente', ?, ?, NULL)
        `, [id, req.user.id_user, valorOriginal, valorTotal]);

        idAprovacao = resAprovacao.insertId;

        const itensSalvos = await queryAsync(
          connection,
          "SELECT id_item, id_produto, nome_produto, descricao, quantidade, preco_base, preco_aplicado, total_item FROM itens_proposta WHERE id_proposta = ? ORDER BY id_item ASC",
          [id]
        );

        for (const itemDb of itensSalvos) {
          const precoOriginal  = toNumber(itemDb.preco_base);
          const precoSolicitado = toNumber(itemDb.preco_aplicado);
          const totalOriginal   = precoOriginal   * toNumber(itemDb.quantidade);
          const totalSolicitado = precoSolicitado * toNumber(itemDb.quantidade);
          const reduziu         = precoSolicitado < precoOriginal ? 1 : 0;

          await queryAsync(connection, `
            INSERT INTO proposta_aprovacao_itens
              (id_aprovacao, id_item_proposta, id_produto, descricao, quantidade,
               preco_original, preco_solicitado, preco_aprovado,
               total_original, total_solicitado, total_aprovado, alterado)
            VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, NULL, ?)
          `, [
            idAprovacao,
            itemDb.id_item,
            itemDb.id_produto,
            itemDb.descricao,
            itemDb.quantidade,
            precoOriginal,
            precoSolicitado,
            totalOriginal,
            totalSolicitado,
            reduziu,
          ]);
        }

        const aprovadores = await buscarAprovadores(connection);
        for (const aprovador of aprovadores) {
          await criarNotificacao(connection, {
            id_usuario: aprovador.id_user,
            titulo: "Proposta aguardando aprovação",
            mensagem: `A proposta ${proposta.numero_proposta} do vendedor ${req.user?.nome || "vendedor"} foi editada e necessita de aprovação.`,
            link: `/comercial/gestao/aprovacoes/${id}`,
          });
        }
      }

      await new Promise((resolve, reject) => connection.commit((e) => (e ? reject(e) : resolve())));
      connection.release();

      res.json({
        ok: true,
        id_proposta: id,
        status: novoStatus,
        autorizacao_necessaria: Boolean(autorizacaoNecessaria),
        id_aprovacao: idAprovacao,
      });
    } catch (err) {
      connection.rollback(() => connection.release());
      res.status(500).json({ ok: false, error: err.message });
    }
  });
});

/* ============================================================
   DELETE /:id — soft delete de proposta
   ============================================================ */
router.delete("/:id", verifyToken, async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false, error: "ID inválido." });

  const isAdmin = ["admin", "gestor", "ti"].includes(req.user?.cargo);

  const rows = await new Promise((resolve, reject) => {
    db.query(
      "SELECT id_proposta, id_vendedor, status, pdf_path FROM propostas WHERE id_proposta = ? LIMIT 1",
      [id],
      (err, r) => (err ? reject(err) : resolve(r))
    );
  });

  if (!rows.length) return res.status(404).json({ ok: false, error: "Proposta não encontrada." });
  const proposta = rows[0];

  if (!isAdmin && proposta.id_vendedor !== req.user.id_user) {
    return res.status(403).json({ ok: false, error: "Sem permissão para excluir esta proposta." });
  }
  if (proposta.status === "para_faturar") {
    return res.status(409).json({ ok: false, error: "Não é possível excluir uma proposta em faturamento." });
  }

  // Devolver estoque se estava em negociação
  if (proposta.status === "em_negociacao") {
    const itens = await new Promise((resolve, reject) => {
      db.query(
        "SELECT id_produto, quantidade, prazo FROM itens_proposta WHERE id_proposta = ?",
        [id],
        (err, r) => (err ? reject(err) : resolve(r))
      );
    });
    for (const it of itens.filter((i) => isProntaEntrega(i.prazo))) {
      await new Promise((resolve, reject) => {
        db.query(
          `UPDATE estoque_produtos
             SET disponivel = disponivel + ?, em_negociacao = GREATEST(em_negociacao - ?, 0)
           WHERE id_produto = ?`,
          [it.quantidade, it.quantidade, it.id_produto],
          (err, r) => (err ? reject(err) : resolve(r))
        );
      });
    }
  }

  // Soft delete
  await new Promise((resolve, reject) => {
    db.query(
      "UPDATE propostas SET excluido_em = NOW(), excluido_por = ? WHERE id_proposta = ?",
      [req.user.id_user, id],
      (err) => (err ? reject(err) : resolve())
    );
  });

  res.json({ ok: true });
});

export default router;