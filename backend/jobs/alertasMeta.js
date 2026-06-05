import db from "../db.js";
import { notificar, notificarVarios } from "../services/notificar.js";

function mesAtual() {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${m}`;
}

function formatBRL(v) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
}

function dbQuery(sql, params) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => {
      if (err) reject(err); else resolve(rows);
    });
  });
}


// ─── Alertas diários baseados em ritmo (cron) ────────────────────────────────

export async function rodarAlertasMeta() {
  const mes = mesAtual();
  const hoje = new Date();
  const [ano, mesNum] = mes.split("-").map(Number);
  const diasTotais = new Date(ano, mesNum, 0).getDate();
  const diaHoje = hoje.getDate();
  const diasRestantes = diasTotais - diaHoje;

  db.query(
    `SELECT vm.id, vm.id_vendedor, vm.meta_receita, u.nome
     FROM vendedor_metas vm JOIN users u ON u.id_user = vm.id_vendedor
     WHERE vm.mes_ano = ?`,
    [mes],
    (err, metas) => {
      if (err || !metas.length) return;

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

      db.query(sqlRealizado, [ids, mes], (errR, rows_r) => {
        if (errR) return;

        const realizadoMap = Object.fromEntries(rows_r.map((r) => [r.id_user, Number(r.realizado)]));

        metas.forEach((m) => {
          const realizado = realizadoMap[m.id_vendedor] ?? 0;
          const meta = Number(m.meta_receita);
          const pct = meta > 0 ? (realizado / meta) * 100 : 0;
          const falta = Math.max(0, meta - realizado);

          const primeiroNome = m.nome.split(" ")[0];

          if (diaHoje >= 10 && pct < 40) {
            const titulo = `Hora de acelerar, ${primeiroNome}!`;
            const msg = `Você está em ${pct.toFixed(0)}% da meta de ${formatBRL(meta)}. Ainda dá tempo — faltam ${formatBRL(falta)} para virar o jogo este mês.`;
            notificar(m.id_vendedor, { tipo: "meta", titulo, mensagem: msg, link: "/ranking" }).catch(() => {});
          }

          if (diaHoje >= 20 && pct < 60) {
            const titulo = `A reta final está chegando, ${primeiroNome}!`;
            const msg = `Faltam ${diasRestantes} dia${diasRestantes !== 1 ? "s" : ""} e você está em ${pct.toFixed(0)}% da meta. São ${formatBRL(falta)} para virar esse mês — feche os pipes que estão em negociação!`;
            notificar(m.id_vendedor, { tipo: "meta", titulo, mensagem: msg, link: "/ranking" }).catch(() => {});
          }

          if (diaHoje >= 25 && pct < 100) {
            const titulo = `Sprint final!`;
            const msg = `${diasRestantes} dia${diasRestantes !== 1 ? "s" : ""} para fechar o mês e você está em ${pct.toFixed(0)}%. Faltam ${formatBRL(falta)} — é aqui que os melhores se destacam. Bora!`;
            notificar(m.id_vendedor, { tipo: "meta", titulo, mensagem: msg, link: "/ranking" }).catch(() => {});
          }
        });
      });
    }
  );
}

// ─── Verificação de marcos (50%, 75%, 100%) ───────────────────────────────────

export async function verificarMarcos() {
  const mes = mesAtual();

  try {
    const metas = await dbQuery(
      `SELECT vm.id, vm.id_vendedor, vm.meta_receita, u.nome
       FROM vendedor_metas vm JOIN users u ON u.id_user = vm.id_vendedor
       WHERE vm.mes_ano = ?`,
      [mes]
    );

    if (!metas.length) return;

    const ids = metas.map((m) => m.id_vendedor);

    const rows_r = await dbQuery(
      `SELECT u.id_user, COALESCE(SUM(efl.receita_bruta), 0) AS realizado
       FROM executive_faturamento_linhas efl
       JOIN users u ON CAST(efl.vendedor AS SIGNED) = u.sap_slp_code
       WHERE u.id_user IN (?)
         AND u.sap_slp_code IS NOT NULL
         AND DATE_FORMAT(efl.data_emissao, '%Y-%m') = ?
       GROUP BY u.id_user`,
      [ids, mes]
    );

    const realizadoMap = Object.fromEntries(rows_r.map((r) => [r.id_user, Number(r.realizado)]));

    const allUsers = await dbQuery("SELECT id_user FROM users WHERE ativo = 1", []);

    let metaTotal = 0;
    let realizadoTotal = 0;

    for (const m of metas) {
      const realizado = realizadoMap[m.id_vendedor] ?? 0;
      const meta = Number(m.meta_receita);
      const pct = meta > 0 ? (realizado / meta) * 100 : 0;

      metaTotal += meta;
      realizadoTotal += realizado;

      for (const marco of [25, 50, 75, 100]) {
        if (pct < marco) continue;

        const existing = await dbQuery(
          "SELECT id FROM metas_marcos_log WHERE tipo='vendedor' AND ref_id=? AND mes_ano=? AND marco=?",
          [m.id, mes, marco]
        );
        if (existing.length) continue;

        try {
          await dbQuery(
            "INSERT IGNORE INTO metas_marcos_log (tipo, ref_id, mes_ano, marco) VALUES ('vendedor', ?, ?, ?)",
            [m.id, mes, marco]
          );
          const primeiroNome = m.nome.split(" ")[0];
          const faltaVendedor = formatBRL(Math.max(0, meta - realizado));
          let titulo, msg;
          if (marco === 100) {
            titulo = `🏆 ${primeiroNome} bateu a meta!`;
            msg = `${m.nome} zerou o mês com ${formatBRL(realizado)} realizados. Parabéns — agora é superar!`;
          } else if (marco === 75) {
            titulo = `🚀 ${primeiroNome} quase lá!`;
            msg = `${m.nome} chegou a ${pct.toFixed(0)}% da meta de ${formatBRL(meta)}. O pódio está ao alcance — faltam só ${faltaVendedor}!`;
          } else if (marco === 50) {
            titulo = `🎯 ${primeiroNome} na metade do caminho!`;
            msg = `${m.nome} está em ${pct.toFixed(0)}% da meta de ${formatBRL(meta)}. Meio caminho andado — hora de manter o ritmo e ultrapassar!`;
          } else {
            titulo = `⚡ ${primeiroNome} abriu o placar!`;
            msg = `${m.nome} chegou a ${pct.toFixed(0)}% da meta de ${formatBRL(meta)}. Bom começo — agora é não parar!`;
          }

          await notificarVarios(allUsers.map((u) => u.id_user), { tipo: "meta_marco", titulo, mensagem: msg, link: "/ranking" });
        } catch {
          // INSERT IGNORE protege contra duplicatas em concorrência
        }
      }
    }

    // ── Marcos da Teison (meta total da empresa) ──
    const teisonPct = metaTotal > 0 ? (realizadoTotal / metaTotal) * 100 : 0;

    for (const marco of [25, 50, 75, 100]) {
      if (teisonPct < marco) continue;

      const existing = await dbQuery(
        "SELECT id FROM metas_marcos_log WHERE tipo='teison' AND ref_id IS NULL AND mes_ano=? AND marco=?",
        [mes, marco]
      );
      if (existing.length) continue;

      try {
        await dbQuery(
          "INSERT IGNORE INTO metas_marcos_log (tipo, ref_id, mes_ano, marco) VALUES ('teison', NULL, ?, ?)",
          [mes, marco]
        );
        let titulo, msg;
        if (marco === 100) {
          titulo = `🏆 Teison bateu a meta do mês!`;
          msg = `O time zerou o mês com ${formatBRL(realizadoTotal)} realizados! Resultado de todo mundo empurrando junto. Parabéns a todos!`;
        } else if (marco === 75) {
          titulo = `🚀 Teison a 25% da meta!`;
          msg = `O time está em ${teisonPct.toFixed(0)}%! ${formatBRL(realizadoTotal)} de ${formatBRL(metaTotal)} realizados. A reta final começa agora — vamos juntos fechar esse mês!`;
        } else if (marco === 50) {
          titulo = `🎯 Teison na metade da meta!`;
          msg = `O time chegou a ${teisonPct.toFixed(0)}% da meta mensal. ${formatBRL(realizadoTotal)} de ${formatBRL(metaTotal)}. Hora de pressionar — a virada está ao alcance!`;
        } else {
          titulo = `⚡ Teison abriu o placar!`;
          msg = `O time chegou a ${teisonPct.toFixed(0)}% da meta mensal. ${formatBRL(realizadoTotal)} de ${formatBRL(metaTotal)}. O mês começou bem — vamos em frente!`;
        }

        await notificarVarios(allUsers.map((u) => u.id_user), { tipo: "meta_marco", titulo, mensagem: msg, link: "/ranking" });
      } catch {
        // INSERT IGNORE protege contra duplicatas em concorrência
      }
    }
  } catch (err) {
    console.error("❌ verificarMarcos:", err);
  }
}
