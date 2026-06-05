// routes/importacoes.js
import express from "express";
import db from "../db.js";
import { gerarOrigem } from "../utils/estoqueLogs.js";

const router = express.Router();

/* ==========================================================
   🧩 LISTAR PRODUTOS DISPONÍVEIS PARA IMPORTAÇÃO
   - Inclui quantidade em estoque e em trânsito
========================================================== */
router.get("/produtos", (req, res) => {
  const sql = `
    SELECT 
      p.id_produto AS id,
      p.nome,
      p.descricao,
      p.part_number,
      p.imagem,
      p.etiquetas,
      IFNULL(e.disponivel, 0) AS disponivel,
      IFNULL(e.em_transito, 0) AS em_transito
    FROM produtos p
    LEFT JOIN estoque_produtos e ON e.id_produto = p.id_produto
    WHERE p.ativo = 1
    ORDER BY p.nome ASC
  `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("❌ Erro ao buscar produtos:", err.message);
      return res.status(500).json({
        success: false,
        error: err.message,
      });
    }

    res.json(results);
  });
});


/* ==========================================================
   ➕ CRIAR NOVO PROCESSO DE IMPORTAÇÃO
========================================================== */
router.post("/criar", (req, res) => {
  const { nome, dataChegada } = req.body;
  const userId = 1; // mock até login real

  if (!nome || !dataChegada) {
    return res
      .status(400)
      .json({ success: false, message: "Campos obrigatórios ausentes." });
  }

  const sql = `
    INSERT INTO importacoes (nome_processo, data_chegada, status)
    VALUES (?, ?, 'em_andamento')
  `;

  db.query(sql, [nome, dataChegada], (err, result) => {
    if (err) {
      console.error("❌ Erro ao criar importação:", err.message);
      return res
        .status(500)
        .json({ success: false, message: "Erro ao criar importação" });
    }

    const id_importacao = result.insertId;

    // Registrar log
    const logSQL = `
      INSERT INTO log_importacoes (id_importacao, id_user, acao, descricao)
      VALUES (?, ?, 'criado', 'Processo criado via sistema')
    `;
    db.query(logSQL, [id_importacao, userId]);

    res.json({
      success: true,
      message: "Processo criado com sucesso!",
      id_importacao,
    });
  });
});

/* ==========================================================
   🧩 ADICIONAR PRODUTO A UMA IMPORTAÇÃO
========================================================== */
router.post("/adicionar-produto", (req, res) => {
  const { id_importacao, id_produto, quantidade } = req.body;
  const id_user = 1; // mock até login real

  if (!id_importacao || !id_produto || !quantidade || quantidade <= 0) {
    return res
      .status(400)
      .json({ success: false, message: "Campos obrigatórios ausentes." });
  }

  const sqlInsert = `
    INSERT INTO itens_importacao (id_importacao, id_produto, quantidade)
    VALUES (?, ?, ?)
  `;

  db.query(sqlInsert, [id_importacao, id_produto, quantidade], (err) => {
    if (err) {
      console.error("❌ Erro ao inserir importacao_produtos:", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }

    // Atualizar estoque (em_transito)
   const sqlUpdateEstoque = `
  UPDATE estoque_produtos 
  SET em_transito = IFNULL(em_transito, 0) + ?
  WHERE id_produto = ?
`;


    db.query(sqlUpdateEstoque, [quantidade, id_produto], (err2) => {
      if (err2) {
        console.error("❌ Erro ao atualizar estoque:", err2.message);
        return res.status(500).json({ success: false, error: err2.message });
      }

      // Registrar log
      const sqlLog = `
        INSERT INTO alteracao_estoque_produtos 
        (id_produto, id_user, tipo, quantidade, origem, data_movimento)
        VALUES (?, ?, 'entrada', ?, ?, NOW())
      `;

      const origem = gerarOrigem("importacao");

      db.query(sqlLog, [id_produto, id_user, quantidade, origem], (err3) => {
        if (err3) console.error("❌ Erro ao registrar log:", err3.message);

        res.json({
          success: true,
          message: "Produto adicionado à importação e estoque atualizado.",
        });
      });
    });
  });
});

/* ==========================================================
   ✏️ EDITAR PROCESSO DE IMPORTAÇÃO (nome e data)
========================================================== */
router.put("/editar/:id", (req, res) => {
  const { id } = req.params;
  const { nome, dataChegada } = req.body;

  const sql = `
    UPDATE importacoes
    SET nome_processo = ?, data_chegada = ?, atualizado_em = NOW()
    WHERE id_importacao = ?
  `;

  db.query(sql, [nome, dataChegada, id], (err) => {
    if (err)
      return res.status(500).json({ success: false, error: err.message });

    res.json({
      success: true,
      message: "Processo de importação atualizado com sucesso!",
    });
  });
});

/* ==========================================================
   ✏️ EDITAR QUANTIDADE DE UM PRODUTO NO PROCESSO
========================================================== */
router.put("/editar-produto/:id_importacao/:id_produto", (req, res) => {
  const { id_importacao, id_produto } = req.params;
  const { novaQuantidade } = req.body;

  const sqlUpdate = `
    UPDATE itens_importacao
    SET quantidade = ?
    WHERE id_importacao = ? AND id_produto = ?
  `;

  db.query(sqlUpdate, [novaQuantidade, id_importacao, id_produto], (err, result) => {
    if (err) {
      console.error("Erro ao editar produto:", err);
      return res.status(500).json({ success: false, message: "Erro ao editar produto." });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Produto não encontrado no processo." });
    }

    res.json({ success: true, message: "Quantidade atualizada com sucesso." });
  });
});

/* ==========================================================
   ❌ REMOVER PRODUTO DE UM PROCESSO
========================================================== */
router.delete("/remover-produto/:id_importacao/:id_produto", (req, res) => {
  const { id_importacao, id_produto } = req.params;

  const sqlQuantidade = `
    SELECT quantidade FROM itens_importacao
    WHERE id_importacao = ? AND id_produto = ?
  `;

  db.query(sqlQuantidade, [id_importacao, id_produto], (err, results) => {
    if (err) {
      console.error("Erro ao buscar quantidade:", err);
      return res.status(500).json({ success: false, message: "Erro ao remover produto." });
    }

    if (results.length === 0) {
      return res.status(404).json({ success: false, message: "Produto não encontrado." });
    }

    const quantidade = results[0].quantidade;

    const sqlDelete = `
      DELETE FROM itens_importacao
      WHERE id_importacao = ? AND id_produto = ?
    `;
    db.query(sqlDelete, [id_importacao, id_produto], (err2) => {
      if (err2) {
        console.error("Erro ao deletar produto:", err2);
        return res.status(500).json({ success: false, message: "Erro ao remover produto." });
      }

      const sqlEstoque = `
        UPDATE estoque_produtos
        SET em_transito = GREATEST(em_transito - ?, 0)
        WHERE id_produto = ?
      `;
      db.query(sqlEstoque, [quantidade, id_produto], (err3) => {
        if (err3) console.error("Erro ao ajustar estoque:", err3);
      });

      res.json({ success: true, message: "Produto removido com sucesso." });
    });
  });
});

/* ==========================================================
   ✅ FINALIZAR IMPORTAÇÃO
========================================================== */
router.post("/finalizar", (req, res) => {
  const { id_importacao } = req.body;
  const userId = 1;

  if (!id_importacao) {
    return res.status(400).json({
      success: false,
      message: "ID da importação é obrigatório.",
    });
  }

  const sqlProdutos = `
    SELECT id_produto, quantidade
    FROM itens_importacao
    WHERE id_importacao = ?
  `;

  db.query(sqlProdutos, [id_importacao], (err, produtos) => {
    if (err) {
      console.error("❌ Erro ao buscar produtos:", err.message);
      return res.status(500).json({ success: false, message: "Erro ao buscar produtos." });
    }

    if (produtos.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Nenhum produto vinculado a esta importação.",
      });
    }

    produtos.forEach((p) => {
      const sqlEstoque = `
        UPDATE estoque_produtos
        SET 
          disponivel = disponivel + ?,
          em_transito = GREATEST(em_transito - ?, 0),
          atualizado_em = NOW()
        WHERE id_produto = ?
      `;

      db.query(sqlEstoque, [p.quantidade, p.quantidade, p.id_produto], (err2) => {
        if (err2) {
          console.error("❌ Erro ao atualizar estoque:", err2.message);
          return;
        }

        const sqlLogEstoque = `
          INSERT INTO alteracao_estoque_produtos
          (id_produto, id_user, tipo, quantidade, origem, data_movimento)
          VALUES (?, ?, 'entrada', ?, 'Finalização de importação', NOW())
        `;
        db.query(sqlLogEstoque, [p.id_produto, userId, p.quantidade], (err3) => {
          if (err3) console.error("❌ Erro ao registrar log de estoque:", err3.message);
        });
      });
    });

    const sqlFinalizar = `
      UPDATE importacoes
      SET status = 'concluida', atualizado_em = NOW()
      WHERE id_importacao = ?
    `;
    db.query(sqlFinalizar, [id_importacao], (errFinalizar) => {
      if (errFinalizar) console.error("❌ Erro ao finalizar importação:", errFinalizar.message);
    });

    const sqlLogImport = `
      INSERT INTO log_importacoes (id_importacao, id_user, acao, descricao)
      VALUES (?, ?, 'finalizado', 'Importação finalizada e estoque atualizado.')
    `;
    db.query(sqlLogImport, [id_importacao, userId], (errLog) => {
      if (errLog) console.error("❌ Erro ao registrar log de importação:", errLog.message);
    });

    res.json({
      success: true,
      message: "Importação finalizada com sucesso. Estoque atualizado.",
    });
  });
});

/* ==========================================================
   📋 LISTAR TODAS AS IMPORTAÇÕES (com produtos vinculados)
========================================================== */
router.get("/", (req, res) => {
  const sql = `
    SELECT 
      i.id_importacao,
      i.nome_processo,
      DATE_FORMAT(i.data_chegada, '%Y-%m-%d') AS data_chegada,
      i.status,
      GROUP_CONCAT(
        JSON_OBJECT(
          'id', p.id_produto,
          'nome', p.nome,
          'partNumber', p.part_number,
          'descricao', p.descricao,
          'imagem', p.imagem,
          'quantidade', ii.quantidade
        )
      ) AS produtos
    FROM importacoes i
    LEFT JOIN itens_importacao ii ON i.id_importacao = ii.id_importacao
    LEFT JOIN produtos p ON p.id_produto = ii.id_produto
    WHERE i.status = 'em_andamento' 
    GROUP BY i.id_importacao
    ORDER BY i.id_importacao DESC
  `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("❌ Erro ao listar importações:", err);
      return res.status(500).json({ success: false, message: "Erro ao carregar importações" });
    }

    const importacoes = results.map((r) => {
      let produtos = [];
      if (r.produtos) {
        try {
          // Corrige a string concatenada de JSONs
          produtos = JSON.parse(`[${r.produtos.replace(/},\s*{/g, "},{")}]`);
        } catch (parseErr) {
          console.error("⚠️ Erro ao parsear produtos:", parseErr);
        }
      }

      return {
        id: r.id_importacao,
        nomeProcesso: r.nome_processo,
        dataChegada: r.data_chegada, // ✅ já vem formatado
        status: r.status,
        produtos,
      };
    });

    res.json(importacoes);
  });
});

/* ==========================================================
   ❌ EXCLUIR PROCESSO DE IMPORTAÇÃO
========================================================== */
router.delete("/deletar/:id", (req, res) => {
  const { id } = req.params;
  const userId = 1; // mock até login real

  // 1️⃣ Buscar os produtos dessa importação
  const sqlProdutos = `
    SELECT id_produto, quantidade
    FROM itens_importacao
    WHERE id_importacao = ?
  `;

  db.query(sqlProdutos, [id], (err, produtos) => {
    if (err) {
      console.error("❌ Erro ao buscar produtos:", err);
      return res.status(500).json({ success: false, message: "Erro ao buscar produtos." });
    }

    // 2️⃣ Ajustar estoque (remover do "em trânsito")
    produtos.forEach((p) => {
      const sqlEstoque = `
        UPDATE estoque_produtos
        SET em_transito = GREATEST(em_transito - ?, 0)
        WHERE id_produto = ?
      `;
      db.query(sqlEstoque, [p.quantidade, p.id_produto]);
    });

    // 3️⃣ Excluir os itens vinculados
    const sqlDeleteItens = `DELETE FROM itens_importacao WHERE id_importacao = ?`;
    db.query(sqlDeleteItens, [id], (err2) => {
      if (err2) {
        console.error("❌ Erro ao excluir itens:", err2);
        return res.status(500).json({ success: false, message: "Erro ao excluir itens do processo." });
      }

      // 4️⃣ Excluir o processo principal
      const sqlDeleteProcesso = `DELETE FROM importacoes WHERE id_importacao = ?`;
      db.query(sqlDeleteProcesso, [id], (err3) => {
        if (err3) {
          console.error("❌ Erro ao excluir processo:", err3);
          return res.status(500).json({ success: false, message: "Erro ao excluir processo." });
        }

        // 5️⃣ Registrar log
        const sqlLog = `
          INSERT INTO log_importacoes (id_importacao, id_user, acao, descricao)
          VALUES (?, ?, 'excluido', 'Processo excluído via sistema')
        `;
        db.query(sqlLog, [id, userId]);

        res.json({
          success: true,
          message: "Processo excluído com sucesso e estoque ajustado.",
        });
      });
    });
  });
});


router.get("/produto/:id_produto", (req, res) => {
  const { id_produto } = req.params;

  const query = `
    SELECT 
      i.id_importacao,
      i.nome_processo AS nomeProcesso,
      i.data_chegada AS dataChegada,
      i.status,
      it.quantidade
    FROM itens_importacao it
    INNER JOIN importacoes i ON i.id_importacao = it.id_importacao
    WHERE it.id_produto = ?
      AND i.status = 'em_andamento'
    ORDER BY i.data_chegada ASC;
  `;

  db.query(query, [id_produto], (err, results) => { 
    if (err) {
      console.error("❌ Erro ao buscar importação:", err);
      return res
        .status(500)
        .json({ error: "Erro interno ao buscar dados de importação" });
    }

    if (results.length === 0) {
      return res
        .status(404)
        .json({ message: "Nenhuma importação encontrada para este produto" });
    }

    res.json(results);
  });
});



export default router;
