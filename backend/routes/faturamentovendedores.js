/**
 * routes/faturamentovendedores.js
 * ------------------------------------------------------------
 * Endpoint do FaturamentoNovo.tsx (vendedor):
 * POST /api/faturamento/from-proposta/:idProposta
 *
 * Faz:
 * - valida payload mínimo
 * - busca proposta + itens (propostas / itens_proposta)
 * - grava envio (faturamento_envios) + snapshot itens (faturamento_envio_itens)
 * - atualiza status da proposta para remover do "P/ Faturar"
 * - salva snap_observacoes com o texto final enviado pelo vendedor
 * - salva flag e alerta quando as observações forem alteradas
 *
 * OBS:
 * - Este arquivo já salva corretamente os dados do recebedor em operação triangular
 * - A lógica de validar os 2 PNs e gerar 2 PVs ficará no backoffice / envio SAP
 */

import express from "express";
import db from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import { notificarVarios } from "../services/notificar.js";

const router = express.Router();
const dbp = db.promise();

const onlyDigits = (v) => String(v || "").replace(/\D/g, "");
const badRequest = (res, msg) => res.status(400).json({ error: msg });
const forbidden = (res, msg) => res.status(403).json({ error: msg });
const notFound = (res, msg) => res.status(404).json({ error: msg });

function isEntregaTransportadora(forma) {
  return (
    forma === "transportadora_retira_escritorio" ||
    forma === "transportadora_retira_armazem"
  );
}

function requireStr(field, value, min = 1) {
  if (typeof value !== "string") return `${field} inválido`;
  if (value.trim().length < min) return `${field} obrigatório`;
  return null;
}

function requireDigits(field, value, sizes = []) {
  const d = onlyDigits(value);
  if (!d) return `${field} obrigatório`;
  if (sizes.length && !sizes.includes(d.length)) {
    return `${field} inválido (${sizes.join(" ou ")} dígitos)`;
  }
  return null;
}

function normalizeObs(value) {
  return String(value || "").replace(/\r\n/g, "\n").trim();
}

router.use(authenticate);

router.post("/from-proposta/:idProposta", async (req, res) => {
  const idProposta = Number(req.params.idProposta);
  if (!Number.isFinite(idProposta) || idProposta <= 0) {
    return badRequest(res, "ID da proposta inválido.");
  }

  const idUser = req.user?.id_user;
  if (!idUser) return forbidden(res, "Usuário não autenticado.");

  const body = req.body || {};
  const contato = body.contato || {};
  const financeiro = body.financeiro || {};
  const entrega = body.entrega || {};
  const triangular = !!body.triangular;
  const recebedor = body.recebedor || null;
  const freteCliente = body.frete_cliente || null;

  const observacoesBody = body.observacoes;
  const observacoesOriginaisBody = body.observacoes_originais;
  const observacoesEditadasBody = !!body.observacoes_editadas;
  const observacoesAlertaBody = String(body.observacoes_alerta_backoffice || "").trim();

  let err =
    requireStr("contato.nome", contato.nome, 2) ||
    requireStr("contato.email", contato.email, 5) ||
    requireDigits("contato.telefone", contato.telefone, [10, 11]) ||
    requireStr("financeiro.email", financeiro.email, 5) ||
    requireDigits("financeiro.telefone", financeiro.telefone, [10, 11]) ||
    requireStr("entrega.forma", entrega.forma, 2);

  if (err) return badRequest(res, err);

  if (isEntregaTransportadora(entrega.forma)) {
    const t = entrega.transportadora || {};
    err =
      requireStr("entrega.transportadora.nome", t.nome, 2) ||
      requireDigits("entrega.transportadora.cnpj", t.cnpj, [14]);
    if (err) return badRequest(res, err);
  }

  if (triangular) {
    if (!recebedor) {
      return badRequest(res, "Recebedor é obrigatório (triangular).");
    }

    err =
      requireStr("recebedor.nomeRazaoSocial", recebedor.nomeRazaoSocial, 2) ||
      requireDigits("recebedor.cpfCnpj", recebedor.cpfCnpj, [11, 14]) ||
      requireDigits("recebedor.cep", recebedor.cep, [8]) ||
      requireStr("recebedor.endereco", recebedor.endereco, 2) ||
      requireStr("recebedor.numero", recebedor.numero, 1) ||
      requireStr("recebedor.bairro", recebedor.bairro, 2) ||
      requireStr("recebedor.cidade", recebedor.cidade, 2) ||
      requireStr("recebedor.uf", recebedor.uf, 2) ||
      requireDigits("recebedor.telefone", recebedor.telefone, [10, 11]);

    if (err) return badRequest(res, err);
  }

  const conn = await dbp.getConnection();

  try {
    await conn.beginTransaction();

    const [[p]] = await conn.query(
      `
      SELECT
        id_proposta,
        id_vendedor,
        numero_proposta,
        status,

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

        pagamento,
        modalidade,
        frete,
        frete_valor,
        condicao,
        valor_total,
        observacoes
      FROM propostas
      WHERE id_proposta = ?
      LIMIT 1
      `,
      [idProposta]
    );

    if (!p) {
      await conn.rollback();
      return notFound(res, "Proposta não encontrada.");
    }

    if (Number(p.id_vendedor) !== Number(idUser)) {
      await conn.rollback();
      return forbidden(res, "Você não tem permissão para enviar esta proposta.");
    }

    const statusPermitidos = new Set(["para_faturar", "aprovada_cliente", "pv_feito"]);
    if (!statusPermitidos.has(String(p.status || ""))) {
      await conn.rollback();
      return badRequest(
        res,
        `Proposta não pode ser enviada para faturamento no status atual: ${p.status || "—"}`
      );
    }

    const [itens] = await conn.query(
      `
      SELECT
        id_produto,
        nome_produto,
        descricao,
        part_number,
        quantidade,
        preco_base,
        preco_aplicado,
        prazo,
        total_item
      FROM itens_proposta
      WHERE id_proposta = ?
      `,
      [idProposta]
    );

    const fretePagador = String(p.frete || "");
    if (fretePagador === "cliente") {
      const forma = String(freteCliente?.forma_pagamento_frete || "");
      if (!["junto_no_pedido", "direto_transportadora"].includes(forma)) {
        await conn.rollback();
        return badRequest(
          res,
          "Selecione como o frete será pago (pagador: cliente)."
        );
      }
    }

    const [[jaExiste]] = await conn.query(
      `SELECT id_envio, status FROM faturamento_envios WHERE id_proposta = ? LIMIT 1`,
      [idProposta]
    );

    if (jaExiste) {
      await conn.rollback();
      return badRequest(
        res,
        `Já existe um envio de faturamento para esta proposta (status: ${jaExiste.status}).`
      );
    }

    const observacaoOriginalProposta =
      p.observacoes !== undefined && p.observacoes !== null
        ? String(p.observacoes)
        : "";

    const observacaoFinal =
      observacoesBody !== undefined && observacoesBody !== null
        ? String(observacoesBody)
        : observacaoOriginalProposta;

    const observacaoOriginalInformada =
      observacoesOriginaisBody !== undefined && observacoesOriginaisBody !== null
        ? String(observacoesOriginaisBody)
        : observacaoOriginalProposta;

    const houveEdicaoReal =
      observacoesEditadasBody ||
      normalizeObs(observacaoFinal) !== normalizeObs(observacaoOriginalInformada);

    const alertaBackoffice = houveEdicaoReal
      ? observacoesAlertaBody ||
        "ATENÇÃO BACKOFFICE: as observações da proposta foram alteradas pelo vendedor no momento do envio para faturamento."
      : null;

    const entregaTransp = isEntregaTransportadora(entrega.forma)
      ? {
          nome: (entrega.transportadora?.nome || "").trim(),
          cnpj: onlyDigits(entrega.transportadora?.cnpj || ""),
        }
      : null;

    const freteClienteForma =
      fretePagador === "cliente"
        ? String(freteCliente?.forma_pagamento_frete || "")
        : null;

    const [ins] = await conn.query(
      `
      INSERT INTO faturamento_envios (
        id_proposta,
        id_vendedor,
        status,

        contato_nome,
        contato_email,
        contato_telefone,

        fin_email,
        fin_telefone,

        entrega_forma,
        entrega_transp_nome,
        entrega_transp_cnpj,

        triangular,
        rec_nome,
        rec_cpfCnpj,
        rec_cep,
        rec_logradouro,
        rec_numero,
        rec_complemento,
        rec_bairro,
        rec_cidade,
        rec_uf,
        rec_telefone,

        frete_cliente_forma,

        snap_nome_cliente,
        snap_cpf_cnpj,
        snap_email_cliente,
        snap_telefone_cliente,
        snap_cep,
        snap_logradouro,
        snap_numero,
        snap_complemento,
        snap_bairro,
        snap_cidade,
        snap_uf,
        snap_pagamento,
        snap_modalidade,
        snap_frete,
        snap_frete_valor,
        snap_condicao,
        snap_valor_total,
        snap_observacoes,
        snap_observacoes_editadas,
        snap_observacoes_alerta
      ) VALUES (
        ?, ?, 'enviado',

        ?, ?, ?,
        ?, ?,

        ?, ?, ?,

        ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,

        ?,

        ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?
      )
      `,
      [
        idProposta,
        idUser,

        contato.nome.trim(),
        contato.email.trim(),
        onlyDigits(contato.telefone),

        financeiro.email.trim(),
        onlyDigits(financeiro.telefone),

        entrega.forma,
        entregaTransp ? entregaTransp.nome : null,
        entregaTransp ? entregaTransp.cnpj : null,

        triangular ? 1 : 0,
        triangular ? recebedor.nomeRazaoSocial.trim() : null,
        triangular ? onlyDigits(recebedor.cpfCnpj) : null,
        triangular ? onlyDigits(recebedor.cep) : null,
        triangular ? recebedor.endereco.trim() : null,
        triangular ? String(recebedor.numero || "").trim() : null,
        triangular ? String(recebedor.complemento || "").trim() : null,
        triangular ? String(recebedor.bairro || "").trim() : null,
        triangular ? String(recebedor.cidade || "").trim() : null,
        triangular ? String(recebedor.uf || "").trim().toUpperCase() : null,
        triangular ? onlyDigits(recebedor.telefone) : null,

        freteClienteForma || null,

        p.nome_cliente || null,
        p.cpf_cnpj || null,
        p.email_cliente || null,
        p.telefone_cliente || null,
        p.cep || null,
        p.logradouro || null,
        p.numero || null,
        p.complemento || null,
        p.bairro || null,
        p.cidade || null,
        p.uf || null,
        p.pagamento || null,
        p.modalidade || null,
        p.frete || null,
        Number(p.frete_valor || 0) || 0,
        p.condicao || null,
        p.valor_total ?? null,

        observacaoFinal ? observacaoFinal.trim() : null,
        houveEdicaoReal ? 1 : 0,
        alertaBackoffice,
      ]
    );

    const idEnvio = ins.insertId;

    if (Array.isArray(itens) && itens.length) {
      const values = itens.map((it) => [
        idEnvio,
        it.id_produto ?? null,
        it.part_number ?? null,
        it.nome_produto ?? null,
        it.descricao ?? null,
        Number(it.quantidade || 0) || 0,
        it.preco_base ?? null,
        it.preco_aplicado ?? null,
        it.total_item ?? null,
        it.prazo ?? null,
      ]);

      await conn.query(
        `
        INSERT INTO faturamento_envio_itens
          (
            id_envio,
            id_produto,
            part_number,
            nome_produto,
            descricao,
            quantidade,
            preco_base,
            preco_aplicado,
            total_item,
            prazo
          )
        VALUES ?
        `,
        [values]
      );
    }

    await conn.query(
      `
      UPDATE propostas
      SET status = 'pv_feito', atualizada_em = NOW()
      WHERE id_proposta = ?
      `,
      [idProposta]
    );

    await conn.commit();

    try {
      const [backofficeUsers] = await conn.query(
        `SELECT id_user FROM users WHERE cargo IN ('backoffice', 'admin', 'ti') AND ativo = 1`
      );

      if (backofficeUsers.length) {
        const nomeVendedor = req.user?.nome || "Vendedor";
        const numeroProposta = p.numero_proposta || `#${idProposta}`;
        await notificarVarios(backofficeUsers.map((u) => u.id_user), {
          titulo: "Novo pedido de venda",
          mensagem: `${nomeVendedor} enviou um pedido de venda referente à proposta ${numeroProposta}.`,
          link: `/backoffice/faturamento/${idEnvio}`,
        });
      }
    } catch (notifErr) {
      console.error("[faturamentovendedores] Falha ao criar notificações:", notifErr);
    }

    return res.json({
      ok: true,
      id_envio: idEnvio,
      id_proposta: idProposta,
      status: "enviado",
      proposta_status_novo: "pv_feito",
      triangular,
      observacoes_editadas: houveEdicaoReal,
      observacoes_alerta_backoffice: alertaBackoffice || "",
    });
  } catch (e) {
    try {
      await conn.rollback();
    } catch (_) {}

    console.error(e);

    if (String(e?.code) === "ER_DUP_ENTRY") {
      return badRequest(res, "Já existe um envio de faturamento para esta proposta.");
    }

    return res.status(500).json({ error: "Erro ao enviar para faturamento." });
  } finally {
    conn.release();
  }
});

/**
 * GET /api/faturamento/meus-pvs
 * Retorna pedidos de venda enviados pelo vendedor logado (status pv_feito).
 * Cada item inclui o status do envio em faturamento_envios e, se reprovado,
 * o motivo de recusa vindo de workflow_faturamento.
 */
router.get("/meus-pvs", async (req, res) => {
  const idUser = req.user?.id_user;
  if (!idUser) return res.status(401).json({ error: "Não autenticado." });

  try {
    const [rows] = await dbp.query(
      `
      SELECT
        p.id_proposta,
        p.numero_proposta,
        p.nome_cliente,
        p.cpf_cnpj,
        p.valor_total,
        p.atualizada_em,
        p.pdf_path,
        fe.id_envio       AS id_envio,
        fe.status         AS envio_status,
        fe.criado_em      AS enviado_em,
        wf.observacao     AS motivo_recusa
      FROM propostas p
      JOIN faturamento_envios fe
        ON fe.id_proposta = p.id_proposta
      LEFT JOIN workflow_faturamento wf
        ON wf.id_proposta = p.id_proposta
        AND wf.acao = 'reprovado'
      WHERE p.id_vendedor = ?
        AND p.status = 'pv_feito'
      ORDER BY fe.criado_em DESC
      `,
      [idUser]
    );

    return res.json(rows);
  } catch (e) {
    console.error("[faturamentovendedores] GET /meus-pvs:", e);
    return res.status(500).json({ error: "Erro ao buscar pedidos de venda." });
  }
});

export default router;