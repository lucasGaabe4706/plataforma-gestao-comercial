import express from "express";
import db from "../db.js";
import { gerarOrigem } from "../utils/estoqueLogs.js";

const router = express.Router();

/* ==========================================================
   🧩 ATUALIZAR ESTOQUE COMPLETO + AUDITORIA
   Registra cada mudança na tabela alteracao_estoque_produtos
========================================================== */
router.put("/:id", (req, res) => {
  const { id } = req.params;
  const { disponivel, reservado, em_transito, id_user } = req.body;

  // Mock temporário até autenticação real
  const userId = id_user && Number(id_user) > 0 ? id_user : 1; // 👈 sempre usa id_user = 1 se nada vier

  if (
    disponivel === undefined ||
    reservado === undefined ||
    em_transito === undefined
  ) {
    return res
      .status(400)
      .json({ success: false, message: "Campos obrigatórios ausentes." });
  }

  // 1️⃣ Buscar valores atuais
  const selectSQL = `
    SELECT disponivel, reservado, em_transito 
    FROM estoque_produtos 
    WHERE id_produto = ?
  `;

  db.query(selectSQL, [id], (err, results) => {
    if (err)
      return res.status(500).json({ success: false, error: err.message });
    if (results.length === 0)
      return res
        .status(404)
        .json({ success: false, message: "Produto não encontrado." });

    const atual = results[0];

    // 2️⃣ Atualizar estoque
    const updateSQL = `
      UPDATE estoque_produtos 
      SET disponivel = ?, reservado = ?, em_transito = ?, atualizado_em = NOW()
      WHERE id_produto = ?
    `;

    db.query(updateSQL, [disponivel, reservado, em_transito, id], (err2) => {
      if (err2)
        return res.status(500).json({ success: false, error: err2.message });

      // 3️⃣ Gerar logs (comparando valores antigos e novos)
      const logs = [];

      if (atual.disponivel !== disponivel) {
        logs.push({
          campo: "disponivel",
          antes: atual.disponivel,
          depois: disponivel,
        });
      }
      if (atual.reservado !== reservado) {
        logs.push({
          campo: "reservado",
          antes: atual.reservado,
          depois: reservado,
        });
      }
      if (atual.em_transito !== em_transito) {
        logs.push({
          campo: "em_transito",
          antes: atual.em_transito,
          depois: em_transito,
        });
      }

      if (logs.length === 0) {
        return res.json({
          success: true,
          message: "Estoque atualizado (sem alterações registráveis).",
        });
      }

      // 4️⃣ Inserir logs de movimentação
      const insertSQL = `
        INSERT INTO alteracao_estoque_produtos
          (id_produto, id_user, tipo, quantidade, origem, data_movimento)
        VALUES (?, ?, ?, ?, ?, ?)
      `;

      logs.forEach((log) => {
        const diferenca = log.depois - log.antes;
        const tipo = diferenca > 0 ? "entrada" : "saida";
        const quantidade = Math.abs(diferenca);
const origem = gerarOrigem("ajuste") + ` (${log.campo} alterado manualmente)`;

        const data_movimento = new Date();

        db.query(
          insertSQL,
          [id, userId, tipo, quantidade, origem, data_movimento],
          (err3) => {
            if (err3) {
              console.error("❌ Erro ao registrar log:", err3.message);
            }
          }
        );
      });

      res.json({
        success: true,
        message: "Estoque atualizado e logs registrados com sucesso!",
      });
    });
  });
});

export default router;
