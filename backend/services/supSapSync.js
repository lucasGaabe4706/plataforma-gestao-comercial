import db from "../db.js";
import { sapGet } from "../routes/sapClient.js";

function dbQ(sql, params) {
  return new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}

export async function sincronizarCustosSparePartsSap() {
  const parts = await dbQ("SELECT id, pn FROM suporte_spare_parts", []);
  let atualizadas = 0, erros = 0;

  for (const part of parts) {
    try {
      const encoded = encodeURIComponent(part.pn);
      const data = await sapGet(
        `/Items('${encoded}')?$select=ItemCode,ItemName,AvgStdPrice,MovingAveragePrice`
      );
      const cost = Number(data?.AvgStdPrice) || Number(data?.MovingAveragePrice) || 0;
      await dbQ(
        "UPDATE suporte_spare_parts SET cost_price = ?, sap_item_code = ? WHERE id = ?",
        [cost, data?.ItemCode ?? part.pn, part.id]
      );
      atualizadas++;
    } catch {
      erros++;
    }
  }

  // Registra timestamp da última sincronização
  await dbQ(
    `INSERT INTO hub_settings (chave, valor) VALUES ('spare_parts_ultima_sync_sap', NOW())
     ON DUPLICATE KEY UPDATE valor = NOW(), atualizado_em = NOW()`,
    []
  );

  console.log(`✅ Spare Parts SAP sync: ${atualizadas} atualizadas, ${erros} erros`);
  return { atualizadas, erros };
}
