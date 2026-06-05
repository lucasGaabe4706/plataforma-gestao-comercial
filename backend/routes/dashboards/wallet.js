import express from "express";
import db from "../../db.js";

const router = express.Router();

/**
 * GET /api/dashboard/wallet
 *
 * Retorna no formato esperado pelo front:
 * - resumo.walletAberto
 * - resumo.quantidadePedidos
 * - resumo.ticketMedio
 */
router.get("/", async (req, res) => {
  try {
    const dbp = db.promise();

    const [rows] = await dbp.query(`
      SELECT
        sap_docentry,
        sap_docnum,
        card_code,
        card_name,
        total_open_amount
      FROM sap_wallet_orders
    `);

    const pedidos = rows.map((row) => ({
      docEntry: row.sap_docentry,
      docNum: row.sap_docnum,
      cardCode: row.card_code,
      cardName: row.card_name,
      totalOpenAmount: Number(row.total_open_amount || 0),
    }));

    const total = Number(
      pedidos
        .reduce((acc, p) => acc + p.totalOpenAmount, 0)
        .toFixed(2)
    );

    const quantidade = pedidos.length;

    const ticketMedio =
      quantidade > 0
        ? Number((total / quantidade).toFixed(2))
        : 0;

    return res.json({
      ok: true,

      resumo: {
        walletAberto: total,
        quantidadePedidos: quantidade,
        ticketMedio,
      },

      topClientes: [],
      topVendedores: [],
      pedidos,

      atualizadoEm: new Date().toISOString(),
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "Erro ao carregar wallet do banco.",
      details: error.message,
    });
  }
});

export default router;