
// backend/services/estoqueGovernancaService.js
import db from "../db.js";
import { sapRequest } from "../routes/sapClient.js";

const dbp = db.promise();

// Depósitos SAP que representam cada pool
const DEPOSITOS_EADI   = ["02_EADI"];
const DEPOSITOS_FISICO = ["01", "02", "02_EXPED", "02_SPARE", "02_SHOWR",
                          "03", "04", "04_EXPED", "04_VENDA", "04_DEMON","04_ASSIS", "04_SEMIN"];

// ─── Visão geral de estoque por produto ────────────────────────────────────────
// Combina: SAP (executive_estoque) + supply_inventory_sources (trânsito)
// + supply_inventory_allocations (alocado)
export async function visaoGeralEstoque({ partNumber } = {}) {
  const paramFiltro = partNumber ? [partNumber] : [];
  const whereFiltro = partNumber ? "AND p.part_number = ?" : "";

  // Físico: estoque_produtos (sync SAP via cron horário)
  // EADI:   executive_estoque WHERE deposito = '02_EADI' (sync executivo diário)
  const [estoqueSAP] = await dbp.query(`
    SELECT
      p.part_number,
      p.nome,
      COALESCE(ep.disponivel, 0)   AS fisico,
      COALESCE(SUM(CASE WHEN ee.deposito COLLATE utf8mb4_unicode_ci IN (${DEPOSITOS_EADI.map(() => "?").join(",")})
               THEN ee.quantidade ELSE 0 END), 0) AS eadi
    FROM produtos p
    LEFT JOIN estoque_produtos ep ON ep.id_produto = p.id_produto
    LEFT JOIN executive_estoque ee
      ON ee.item_code COLLATE utf8mb4_unicode_ci = p.part_number AND ee.ambiente = 'PRD'
    WHERE p.ativo = 1 ${whereFiltro}
    GROUP BY p.part_number, p.nome, ep.disponivel
    HAVING fisico > 0 OR eadi > 0
    ORDER BY p.nome
  `, [...DEPOSITOS_EADI, ...paramFiltro]);

  const [transito] = await dbp.query(`
    SELECT
      sis.part_number,
      SUM(sis.quantidade_disponivel) AS quantidade,
      MIN(sis.data_prevista_disponibilidade) AS eta_mais_proxima
    FROM supply_inventory_sources sis
    WHERE sis.status_fisico = 'em_transito'
      AND sis.quantidade_disponivel > 0
      ${partNumber ? "AND sis.part_number = ?" : ""}
    GROUP BY sis.part_number
  `, paramFiltro);

  const [alocado] = await dbp.query(`
    SELECT
      sia.part_number,
      SUM(sia.quantidade_alocada) AS quantidade
    FROM supply_inventory_allocations sia
    WHERE sia.status = 'ativo'
      ${partNumber ? "AND sia.part_number = ?" : ""}
    GROUP BY sia.part_number
  `, paramFiltro);

  const transitoMap = Object.fromEntries(transito.map((t) => [t.part_number, t]));
  const alocadoMap  = Object.fromEntries(alocado.map((a) => [a.part_number, a]));

  return estoqueSAP.map((produto) => {
    const pn           = produto.part_number;
    const qtdFisico    = Number(produto.fisico ?? 0);
    const qtdEADI      = Number(produto.eadi ?? 0);
    const qtdTransito  = Number(transitoMap[pn]?.quantidade ?? 0);
    const qtdAlocado   = Number(alocadoMap[pn]?.quantidade ?? 0);
    const total        = qtdFisico + qtdEADI + qtdTransito;

    return {
      part_number:  pn,
      nome:         produto.nome,
      fisico:       qtdFisico,
      eadi:         qtdEADI,
      transito:     qtdTransito,
      eta_transito: transitoMap[pn]?.eta_mais_proxima ?? null,
      total,
      alocado:      qtdAlocado,
      saldo_livre:  Math.max(0, total - qtdAlocado),
    };
  });
}

// ─── Propostas pendentes de alocação ──────────────────────────────────────────
export async function propostasPendentesAlocacao() {
  const [propostas] = await dbp.query(`
    SELECT
      p.id_proposta,
      p.numero_proposta,
      p.nome_cliente,
      p.valor_total,
      p.status,
      p.criada_em
    FROM propostas p
    WHERE p.status IN ('ativa', 'em_negociacao')
      AND p.excluido_em IS NULL
    ORDER BY p.criada_em ASC
  `);

  if (!propostas.length) return [];

  const ids = propostas.map((p) => p.id_proposta);

  const [itens] = await dbp.query(`
    SELECT
      ip.id_proposta,
      ip.id_produto,
      ip.quantidade,
      pr.part_number,
      pr.nome
    FROM itens_proposta ip
    JOIN produtos pr ON pr.id_produto = ip.id_produto
    WHERE ip.id_proposta IN (${ids.map(() => "?").join(",")})
  `, ids);

  const [alocacoes] = await dbp.query(`
    SELECT
      sia.allocation_reference_id AS id_proposta,
      sia.part_number,
      SUM(sia.quantidade_alocada)  AS alocado
    FROM supply_inventory_allocations sia
    WHERE sia.allocation_type = 'proposta'
      AND sia.status = 'ativo'
      AND sia.allocation_reference_id IN (${ids.map(() => "?").join(",")})
    GROUP BY sia.allocation_reference_id, sia.part_number
  `, ids);

  const itensPorProposta    = groupBy(itens, "id_proposta");
  const alocadoPorProposta  = groupBy(alocacoes, "id_proposta");

  return propostas.map((p) => {
    const itensP    = itensPorProposta[p.id_proposta] ?? [];
    const alocP     = alocadoPorProposta[p.id_proposta] ?? [];
    const alocMap   = Object.fromEntries(alocP.map((a) => [a.part_number, Number(a.alocado)]));

    const produtos_necessarios = itensP.map((item) => {
      const necessario = Number(item.quantidade);
      const alocado    = alocMap[item.part_number] ?? 0;
      return {
        id_produto:          item.id_produto,
        part_number:         item.part_number,
        nome:                item.nome,
        quantidade_necessaria: necessario,
        quantidade_alocada:    alocado,
        pendente:              Math.max(0, necessario - alocado),
      };
    });

    const totalmente_alocada = produtos_necessarios.every((i) => i.pendente === 0);

    return {
      ...p,
      produtos_necessarios,
      totalmente_alocada,
    };
  });
}

// ─── Alocações de uma proposta específica ─────────────────────────────────────
export async function alocacoesParaProposta(idProposta) {
  const [rows] = await dbp.query(`
    SELECT
      sia.id,
      sia.source_id,
      sis.source_type,
      sis.status_fisico,
      COALESCE(sis.source_reference_label, sis.observacao) AS source_label,
      sia.part_number,
      pr.nome AS nome_produto,
      sia.quantidade_alocada,
      sia.prioridade,
      sia.status,
      sia.created_at
    FROM supply_inventory_allocations sia
    LEFT JOIN supply_inventory_sources sis ON sis.id = sia.source_id
    LEFT JOIN produtos pr ON pr.part_number = sia.part_number
    WHERE sia.allocation_type = 'proposta'
      AND sia.allocation_reference_id = ?
    ORDER BY sia.created_at DESC
  `, [idProposta]);

  return rows;
}

// ─── Criar alocações ──────────────────────────────────────────────────────────
// referencia_tipo: 'pv' | 'proposta'
// referencia_id:   DocNum (PV) ou id_proposta
// referencia_label: texto exibível, ex: "PV #12345"
export async function criarAlocacao({ referencia_id, referencia_tipo = "proposta", referencia_label = null, alocacoes, usuarioNome }) {
  if (!alocacoes?.length) throw new Error("Nenhuma alocação informada.");

  const prioridade = referencia_tipo === "pv" ? 2 : 3;

  const conn = await dbp.getConnection();
  try {
    await conn.beginTransaction();

    const resultados = [];

    for (const aloc of alocacoes) {
      const { source_id, part_number, quantidade_alocada, cliente_nome } = aloc;

      if (!source_id || !part_number || !quantidade_alocada) {
        throw new Error(`Alocação inválida: source_id, part_number e quantidade são obrigatórios.`);
      }

      const [[source]] = await conn.query(
        `SELECT id, quantidade_disponivel FROM supply_inventory_sources WHERE id = ? FOR UPDATE`,
        [source_id]
      );

      if (!source) throw new Error(`Source ${source_id} não encontrado.`);

      const novaDisponivel = source.quantidade_disponivel - quantidade_alocada;
      if (novaDisponivel < 0) {
        throw new Error(`Saldo insuficiente na source ${source_id}. Disponível: ${source.quantidade_disponivel}, solicitado: ${quantidade_alocada}.`);
      }

      await conn.query(
        `UPDATE supply_inventory_sources SET quantidade_disponivel = ? WHERE id = ?`,
        [novaDisponivel, source_id]
      );

      const [result] = await conn.query(`
        INSERT INTO supply_inventory_allocations
          (source_id, part_number, allocation_type, allocation_reference_id,
           allocation_reference_label, vendedor_nome, cliente_nome,
           quantidade_alocada, prioridade, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ativo')
      `, [source_id, part_number, referencia_tipo, referencia_id,
          referencia_label, usuarioNome ?? null, cliente_nome ?? null,
          quantidade_alocada, prioridade]);

      resultados.push({ id: result.insertId, source_id, part_number, quantidade_alocada });
    }

    await conn.commit();
    return { ok: true, alocacoes: resultados };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ─── Cancelar alocação ────────────────────────────────────────────────────────
export async function cancelarAlocacao(idAlocacao) {
  const conn = await dbp.getConnection();
  try {
    await conn.beginTransaction();

    const [[aloc]] = await conn.query(
      `SELECT * FROM supply_inventory_allocations WHERE id = ? AND status = 'ativo'`,
      [idAlocacao]
    );
    if (!aloc) throw new Error("Alocação não encontrada ou já cancelada.");

    await conn.query(
      `UPDATE supply_inventory_allocations SET status = 'cancelado' WHERE id = ?`,
      [idAlocacao]
    );

    // Devolve quantidade para a source
    await conn.query(
      `UPDATE supply_inventory_sources
       SET quantidade_disponivel = quantidade_disponivel + ?
       WHERE id = ?`,
      [aloc.quantidade_alocada, aloc.source_id]
    );

    await conn.commit();
    return { ok: true };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ─── Sources disponíveis por part_number ──────────────────────────────────────
// Para popular o modal de alocação
export async function sourcesDisponiveis(partNumber) {
  const [rows] = await dbp.query(`
    SELECT
      sis.id,
      sis.part_number,
      sis.source_type,
      sis.status_fisico,
      sis.source_reference_label,
      sis.quantidade_total,
      sis.quantidade_disponivel,
      sis.data_prevista_disponibilidade,
      sis.observacao
    FROM supply_inventory_sources sis
    WHERE sis.part_number = ?
      AND sis.status_fisico != 'cancelado'
      AND sis.quantidade_disponivel > 0
    ORDER BY
      FIELD(sis.status_fisico, 'em_estoque', 'porto_seco', 'em_transito', 'planejado'),
      sis.data_prevista_disponibilidade
  `, [partNumber]);

  return rows;
}

const PV_PREFIXOS_EXCLUIDOS = ["I", "W", "M", "Y"];
const PV_USAGES_EXCLUIDOS  = [19, 24]; // 19 = FATURA, 24 = Rem Conta e Ordem

// ─── PVs em aberto no SAP ────────────────────────────────────────────────────
export async function pvsEmAberto() {
  const [sapOrders, [alocacoesDB]] = await Promise.all([
    _sapFetchAll(
      // BPL 1 = AR70 SP (utilizações 19/24) → excluir na query
      `Orders?$filter=DocumentStatus eq 'bost_Open' and BPL_IDAssignedToInvoice ne 1&$orderby=DocDueDate asc&$top=200`
    ),
    dbp.query(`
      SELECT
        sia.allocation_reference_id AS doc_num,
        sia.part_number,
        SUM(sia.quantidade_alocada) AS alocado
      FROM supply_inventory_allocations sia
      WHERE sia.allocation_type = 'pv'
        AND sia.status = 'ativo'
      GROUP BY sia.allocation_reference_id, sia.part_number
    `),
  ]);

  // Exclui intercompany por prefixo do CardCode
  const ordersValidos = sapOrders.filter(
    (o) => !PV_PREFIXOS_EXCLUIDOS.some((p) => String(o.CardCode ?? "").toUpperCase().startsWith(p))
  );

  if (!ordersValidos.length) return [];

  // Coleta todos os ItemCodes com quantidade aberta (excluindo linhas com Usage 19/24)
  const allItemCodes = new Set();
  for (const order of ordersValidos) {
    for (const line of (order.DocumentLines ?? [])) {
      const openQty = Number(line.RemainingOpenQuantity ?? 0);
      if (line.ItemCode && openQty > 0 && !PV_USAGES_EXCLUIDOS.includes(Number(line.Usage ?? -1))) {
        allItemCodes.add(line.ItemCode);
      }
    }
  }

  // Mapeia ItemCode → nome para os produtos que gerenciamos
  let produtoNomes = {};
  if (allItemCodes.size > 0) {
    const codes = [...allItemCodes];
    const [prods] = await dbp.query(
      `SELECT part_number, nome FROM produtos WHERE part_number IN (${codes.map(() => "?").join(",")})`,
      codes
    );
    produtoNomes = Object.fromEntries(prods.map((p) => [p.part_number, p.nome]));
    if (prods.length === 0) {
      console.log(`[pvsEmAberto] Nenhum ItemCode dos PVs está no catálogo. Amostra: ${[...allItemCodes].slice(0, 5).join(", ")}`);
    }
  }

  // Mapa de alocações: doc_num → part_number → qtd
  const alocMap = {};
  for (const a of alocacoesDB) {
    const dn = String(a.doc_num);
    if (!alocMap[dn]) alocMap[dn] = {};
    alocMap[dn][a.part_number] = Number(a.alocado);
  }

  const result = [];
  for (const order of ordersValidos) {
    const docNum = order.DocNum;
    const dnKey = String(docNum);

    // Apenas linhas com produtos gerenciados, quantidade aberta > 0, e utilização válida
    const linhas = (order.DocumentLines ?? []).filter(
      (l) =>
        Number(l.RemainingOpenQuantity ?? 0) > 0 &&
        produtoNomes[l.ItemCode] &&
        !PV_USAGES_EXCLUIDOS.includes(Number(l.Usage ?? -1))
    );

    if (!linhas.length) continue;

    const produtos_necessarios = linhas.map((l) => {
      const pn = l.ItemCode;
      const necessario = Number(l.RemainingOpenQuantity ?? 0);
      const alocado = alocMap[dnKey]?.[pn] ?? 0;
      return {
        line_num: l.LineNum,
        part_number: pn,
        nome: produtoNomes[pn] ?? l.ItemDescription ?? pn,
        quantidade_necessaria: necessario,
        quantidade_alocada: alocado,
        pendente: Math.max(0, necessario - alocado),
      };
    });

    const totalmente_alocada = produtos_necessarios.every((p) => p.pendente === 0);

    result.push({
      doc_num: docNum,
      doc_entry: order.DocEntry,
      card_code: order.CardCode,
      card_name: order.CardName,
      doc_date: order.DocDate,
      doc_due_date: order.DocDueDate,
      num_at_card: order.NumAtCard ?? null,
      doc_total: Number(order.DocTotal ?? 0),
      produtos_necessarios,
      totalmente_alocada,
    });
  }

  return result;
}

// ─── Alocações de um PV específico ───────────────────────────────────────────
export async function alocacoesParaPV(docNum) {
  const [rows] = await dbp.query(`
    SELECT
      sia.id,
      sia.source_id,
      sis.source_type,
      sis.status_fisico,
      COALESCE(sis.source_reference_label, sis.observacao) AS source_label,
      sia.part_number,
      pr.nome AS nome_produto,
      sia.quantidade_alocada,
      sia.prioridade,
      sia.status,
      sia.created_at
    FROM supply_inventory_allocations sia
    LEFT JOIN supply_inventory_sources sis ON sis.id = sia.source_id
    LEFT JOIN produtos pr ON pr.part_number = sia.part_number
    WHERE sia.allocation_type = 'pv'
      AND sia.allocation_reference_id = ?
    ORDER BY sia.created_at DESC
  `, [docNum]);
  return rows;
}

// ─── Helper ───────────────────────────────────────────────────────────────────
function groupBy(arr, key) {
  return arr.reduce((acc, item) => {
    const k = item[key];
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {});
}

async function _sapFetchAll(initialPath) {
  const items = [];
  let path = initialPath;

  while (path) {
    const data = await sapRequest(path, { method: "GET" });
    const page = data?.value ?? (Array.isArray(data) ? data : []);
    items.push(...page);

    // SAP B1 SL v2 usa "__next"; v4 usa "@odata.nextLink"
    const nextLink = data?.["@odata.nextLink"] ?? data?.["odata.nextLink"] ?? data?.["__next"] ?? data?.d?.["__next"] ?? null;
    if (!nextLink) break;

    try {
      const url = new URL(nextLink);
      path = url.pathname.replace(/^.*\/b1s\/v1\/?/, "") + url.search;
    } catch {
      break;
    }
  }

  return items;
}
