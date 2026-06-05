import express from "express";
import db from "../db.js";
import { authenticate } from "../middleware/authenticate.js";
import { extrairFaturamentoExecutivo } from "../services/sapExecutiveFaturamentoService.js";
import {
  criarSyncRun,
  limparFaturamentoPeriodo,
  inserirLinhasFaturamento,
  finalizarSyncRunSucesso,
  finalizarSyncRunErro,
} from "../services/executivoFaturamentoRepository.js";
import { resolverEmpresaParaSync } from "../services/executivoFilialConfig.js";
import { verificarMarcos } from "../jobs/alertasMeta.js";

const router = express.Router();

// ────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────
function mesAtual() {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${m}`;
}

/**
 * Soma receita_bruta de executive_faturamento_linhas para um vendedor no mês.
 * O join é por nome (trim + lower) pois a tabela não tem FK.
 */
function queryRealizado(idVendedor, mesAno, cb) {
  const sql = `
    SELECT COALESCE(SUM(efl.receita_bruta), 0) AS realizado
    FROM executive_faturamento_linhas efl
    JOIN users u ON CAST(efl.vendedor AS SIGNED) = u.sap_slp_code
    WHERE u.id_user = ?
      AND u.sap_slp_code IS NOT NULL
      AND DATE_FORMAT(efl.data_emissao, '%Y-%m') = ?
  `;
  db.query(sql, [idVendedor, mesAno], cb);
}

/**
 * Soma total das propostas em aberto do vendedor no mês.
 */
function queryPipeline(idVendedor, mesAno, cb) {
  const sql = `
    SELECT COALESCE(SUM(valor_total), 0) AS pipeline
    FROM propostas
    WHERE id_vendedor = ?
      AND status IN ('ativa', 'em_aprovacao', 'em_negociacao', 'aprovada_cliente', 'para_faturar')
      AND DATE_FORMAT(criada_em, '%Y-%m') = ?
  `;
  db.query(sql, [idVendedor, mesAno], cb);
}

// ────────────────────────────────────────────────────────────
// GET /api/metas/ranking?mes=YYYY-MM
// ────────────────────────────────────────────────────────────
router.get("/ranking", authenticate, (req, res) => {
  const mes = req.query.mes || mesAtual();

  const sql = `
    SELECT
      vm.id,
      vm.id_vendedor,
      vm.meta_receita,
      u.nome,
      u.cargo,
      u.foto
    FROM vendedor_metas vm
    JOIN users u ON u.id_user = vm.id_vendedor
    WHERE vm.mes_ano = ?
    ORDER BY u.nome
  `;

  db.query(sql, [mes], (err, metas) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    if (!metas.length) return res.json({ ok: true, mes, ranking: [], teison: { meta_total: 0, realizado_total: 0, pct: 0 } });

    const ids = metas.map((m) => m.id_vendedor);

    const sqlRealizado = `
      SELECT u.id_user, COALESCE(SUM(efl.receita_bruta), 0) AS realizado
      FROM executive_faturamento_linhas efl
      JOIN users u ON CAST(efl.vendedor AS SIGNED) = u.sap_slp_code
      WHERE u.id_user IN (?)
        AND u.sap_slp_code IS NOT NULL
        AND DATE_FORMAT(efl.data_emissao, '%Y-%m') = ?
      GROUP BY u.id_user
    `;

    const sqlPipeline = `
      SELECT id_vendedor, COALESCE(SUM(valor_total), 0) AS pipeline
      FROM propostas
      WHERE id_vendedor IN (?)
        AND status IN ('ativa', 'em_aprovacao', 'em_negociacao', 'aprovada_cliente', 'para_faturar')
        AND DATE_FORMAT(criada_em, '%Y-%m') = ?
      GROUP BY id_vendedor
    `;

    db.query(sqlRealizado, [ids, mes], (errR, rows_r) => {
      if (errR) return res.status(500).json({ ok: false, error: errR.message });

      db.query(sqlPipeline, [ids, mes], (errP, rows_p) => {
        if (errP) return res.status(500).json({ ok: false, error: errP.message });

        const realizadoMap = Object.fromEntries(rows_r.map((r) => [r.id_user, Number(r.realizado)]));
        const pipelineMap  = Object.fromEntries(rows_p.map((r) => [r.id_vendedor, Number(r.pipeline)]));

        const ranking = metas
          .map((m) => {
            const realizado = realizadoMap[m.id_vendedor] ?? 0;
            const pipeline  = pipelineMap[m.id_vendedor]  ?? 0;
            const pct = m.meta_receita > 0 ? (realizado / m.meta_receita) * 100 : 0;
            return {
              id_vendedor:  m.id_vendedor,
              nome:         m.nome,
              cargo:        m.cargo,
              foto:         m.foto ?? null,
              meta_receita: Number(m.meta_receita),
              realizado,
              pipeline,
              pct: Math.round(pct * 10) / 10,
            };
          })
          .sort((a, b) => b.pct - a.pct);

        const teisonMeta = metas.reduce((sum, m) => sum + Number(m.meta_receita), 0);
        const teisonRealizado = Object.values(realizadoMap).reduce((sum, v) => sum + Number(v), 0);
        const teisonPct = teisonMeta > 0 ? Math.round((teisonRealizado / teisonMeta) * 1000) / 10 : 0;

        res.json({
          ok: true,
          mes,
          ranking,
          teison: { meta_total: teisonMeta, realizado_total: teisonRealizado, pct: teisonPct },
        });
      });
    });
  });
});

// ────────────────────────────────────────────────────────────
// POST /api/metas/sync — sync faturamento mês atual + marcos
// ────────────────────────────────────────────────────────────
router.post("/sync", authenticate, async (req, res) => {
  const now = new Date();
  const ano = now.getFullYear();
  const mes = String(now.getMonth() + 1).padStart(2, "0");
  const dataInicio = `${ano}-${mes}-01`;
  const dataFim = `${ano}-${mes}-${String(now.getDate()).padStart(2, "0")}`;
  const ambiente = "PRD";

  let idRun = null;
  try {
    const empresaId = resolverEmpresaParaSync("LATAM");
    idRun = await criarSyncRun({ empresaId, ambiente, rotina: "faturamento", dataInicio, dataFim });

    const resultado = await extrairFaturamentoExecutivo({ empresaId, ambiente, dataInicio, dataFim });
    await limparFaturamentoPeriodo({ empresaId, ambiente, dataInicio, dataFim });
    const totalLinhas = await inserirLinhasFaturamento({ idRun, ambiente, linhas: resultado.linhas });
    await finalizarSyncRunSucesso({
      idRun,
      totalPaginas: resultado.totalPaginas,
      totalDocumentos: resultado.totalDocumentos,
      totalLinhas,
    });

    await verificarMarcos();

    return res.json({ ok: true, totalLinhas });
  } catch (err) {
    console.error("❌ POST /api/metas/sync:", err);
    if (idRun) await finalizarSyncRunErro({ idRun, mensagemErro: err.message }).catch(() => {});
    return res.status(500).json({ ok: false, error: err.message ?? "Erro ao sincronizar faturamento." });
  }
});

// ────────────────────────────────────────────────────────────
// GET /api/metas/vendedor/:id?mes=YYYY-MM
// ────────────────────────────────────────────────────────────
router.get("/vendedor/:id", authenticate, (req, res) => {
  const idVendedor = Number(req.params.id);
  const mes = req.query.mes || mesAtual();

  const sqlMeta = `
    SELECT id, meta_receita FROM vendedor_metas
    WHERE id_vendedor = ? AND mes_ano = ?
    LIMIT 1
  `;

  db.query(sqlMeta, [idVendedor, mes], (err, rows) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });

    const meta = rows[0] ? Number(rows[0].meta_receita) : null;

    queryRealizado(idVendedor, mes, (errR, rowsR) => {
      if (errR) return res.status(500).json({ ok: false, error: errR.message });
      const realizado = Number(rowsR[0]?.realizado ?? 0);

      queryPipeline(idVendedor, mes, (errP, rowsP) => {
        if (errP) return res.status(500).json({ ok: false, error: errP.message });
        const pipeline = Number(rowsP[0]?.pipeline ?? 0);

        // Calcular projeção: (realizado / dias passados) * dias totais
        const hoje = new Date();
        const [ano, mesNum] = mes.split("-").map(Number);
        const diasTotais = new Date(ano, mesNum, 0).getDate();
        const diaHoje = hoje.getFullYear() === ano && hoje.getMonth() + 1 === mesNum
          ? hoje.getDate()
          : diasTotais;
        const diasRestantes = diasTotais - diaHoje;
        const projecao = diaHoje > 0 ? (realizado / diaHoje) * diasTotais : 0;

        const pct = meta && meta > 0 ? (realizado / meta) * 100 : null;
        const ritmoNecessario = meta && diasRestantes > 0 ? (meta - realizado) / diasRestantes : 0;

        res.json({
          ok: true,
          mes,
          id_vendedor: idVendedor,
          meta,
          realizado,
          pipeline,
          projecao: Math.round(projecao),
          pct: pct !== null ? Math.round(pct * 10) / 10 : null,
          dias_totais: diasTotais,
          dias_restantes: diasRestantes,
          ritmo_necessario: Math.round(ritmoNecessario),
        });
      });
    });
  });
});

// ────────────────────────────────────────────────────────────
// GET /api/metas — lista todas as metas (gestor/admin)
// ────────────────────────────────────────────────────────────
router.get("/", authenticate, (req, res) => {
  const mes = req.query.mes || mesAtual();

  const sql = `
    SELECT
      vm.id,
      vm.id_vendedor,
      vm.mes_ano,
      vm.meta_receita,
      u.nome,
      u.cargo,
      u.ativo
    FROM vendedor_metas vm
    JOIN users u ON u.id_user = vm.id_vendedor
    WHERE vm.mes_ano = ?
    ORDER BY u.nome
  `;

  db.query(sql, [mes], (err, rows) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    res.json({ ok: true, mes, metas: rows });
  });
});

// ────────────────────────────────────────────────────────────
// GET /api/metas/vendedores — lista vendedores ativos para o formulário
// ────────────────────────────────────────────────────────────
router.get("/vendedores", authenticate, (req, res) => {
  const sql = `
    SELECT id_user, nome, cargo FROM users
    WHERE ativo = 1 AND cargo IN ('vendedor', 'gestor', 'admin')
    ORDER BY nome
  `;
  db.query(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    res.json({ ok: true, vendedores: rows });
  });
});

// ────────────────────────────────────────────────────────────
// POST /api/metas — cria ou atualiza (upsert)
// ────────────────────────────────────────────────────────────
router.post("/", authenticate, (req, res) => {
  const { id_vendedor, mes_ano, meta_receita } = req.body;
  if (!id_vendedor || !mes_ano || meta_receita == null) {
    return res.status(400).json({ ok: false, error: "id_vendedor, mes_ano e meta_receita são obrigatórios." });
  }

  const sql = `
    INSERT INTO vendedor_metas (id_vendedor, mes_ano, meta_receita)
    VALUES (?, ?, ?)
    ON DUPLICATE KEY UPDATE meta_receita = VALUES(meta_receita), atualizado_em = NOW()
  `;
  db.query(sql, [id_vendedor, mes_ano, meta_receita], (err, result) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    res.json({ ok: true, id: result.insertId || null });
  });
});

// ────────────────────────────────────────────────────────────
// PUT /api/metas/:id
// ────────────────────────────────────────────────────────────
router.put("/:id", authenticate, (req, res) => {
  const { meta_receita } = req.body;
  if (meta_receita == null) return res.status(400).json({ ok: false, error: "meta_receita é obrigatória." });

  db.query(
    "UPDATE vendedor_metas SET meta_receita = ?, atualizado_em = NOW() WHERE id = ?",
    [meta_receita, req.params.id],
    (err) => {
      if (err) return res.status(500).json({ ok: false, error: err.message });
      res.json({ ok: true });
    }
  );
});

// ────────────────────────────────────────────────────────────
// DELETE /api/metas/:id
// ────────────────────────────────────────────────────────────
router.delete("/:id", authenticate, (req, res) => {
  db.query("DELETE FROM vendedor_metas WHERE id = ?", [req.params.id], (err) => {
    if (err) return res.status(500).json({ ok: false, error: err.message });
    res.json({ ok: true });
  });
});

export default router;
