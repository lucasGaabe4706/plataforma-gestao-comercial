import express from "express";
import { syncWallet } from "../../services/walletSync.js";

const router = express.Router();

/**
 * POST /api/sync/wallet
 *
 * Objetivo:
 * - Executar manualmente a sincronização do wallet
 * - Ler os pedidos no SAP
 * - Aplicar a regra validada
 * - Salvar o resultado na tabela sap_wallet_orders
 */
router.post("/wallet", async (req, res) => {
  try {
    const result = await syncWallet();

    return res.json(result);
  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "Erro ao sincronizar wallet.",
      details: error.message,
    });
  }
});

export default router;