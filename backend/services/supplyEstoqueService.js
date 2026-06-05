// backend/services/supplyEstoqueService.js
// Sincroniza supply_estoque a partir do SAP PRD.
//
// 02_TERCE / 04_TERCE  →  em_estoque       (OnHand = IconeLog)
// 02_EADI OnHand        →  porto_seco       (já nacionalizado)
// 02_EADI OnOrder-OnHand→  porto_seco_pendente  (chegou mas aguarda nacionalização)

import db from "../db.js";
import { sapFetchAllPages } from "./sapExecutiveClient.js";

const DEPOSITOS_ARMAZEM = new Set(["02_TERCE", "04_TERCE"]);

export async function sincronizarEstoqueSupply() {
  // 1. Part numbers ativos no supply
  const [configs] = await db.promise().query(
    "SELECT part_number FROM supply_product_configs WHERE ativo = 1"
  );
  const partNumbers = new Set(configs.map((r) => r.part_number));

  if (partNumbers.size === 0) return { inseridos: 0, totalSap: 0 };

  // 2. Buscar itens no SAP PRD — ItemWarehouseInfoCollection já inclui InStock e OnOrder
  const select = ["ItemCode", "ItemWarehouseInfoCollection"].join(",");
  const path   = `Items?$filter=Frozen eq 'tNO'&$select=${select}`;

  const resultado = await sapFetchAllPages({ empresaId: "LATAM", ambiente: "PRD", path });

  // 3. Montar linhas por depósito/status
  const agora  = new Date().toISOString().slice(0, 19).replace("T", " ");
  const linhas = [];

  for (const item of resultado.linhas) {
    const partNumber = String(item.ItemCode ?? "").trim();
    if (!partNumbers.has(partNumber)) continue;

    const colecao = Array.isArray(item.ItemWarehouseInfoCollection)
      ? item.ItemWarehouseInfoCollection
      : [];

    for (const wh of colecao) {
      const deposito = String(wh.WarehouseCode ?? "").trim();

      if (DEPOSITOS_ARMAZEM.has(deposito)) {
        // IconeLog: OnHand
        const onHand = Math.max(0, Math.round(Number(wh.InStock ?? 0)));
        linhas.push([partNumber, deposito, "em_estoque", onHand, agora]);

      } else if (deposito === "02_EADI") {
        const onHand  = Math.max(0, Math.round(Number(wh.InStock  ?? 0)));
        const onOrder = Math.max(0, Math.round(Number(wh.Ordered  ?? 0)));
        const pendente = Math.max(0, onOrder - onHand);

        // Já nacionalizado
        linhas.push([partNumber, "02_EADI", "porto_seco",          onHand,   agora]);
        // Aguardando nacionalização
        linhas.push([partNumber, "02_EADI", "porto_seco_pendente", pendente, agora]);
      }
    }
  }

  // 4. Substituir dados (DELETE + INSERT)
  await db.promise().query(
    "DELETE FROM supply_estoque WHERE deposito IN ('02_TERCE', '04_TERCE', '02_EADI')"
  );

  if (linhas.length > 0) {
    await db.promise().query(
      "INSERT INTO supply_estoque (part_number, deposito, status_fisico, quantidade, sincronizado_em) VALUES ?",
      [linhas]
    );
  }

  return {
    totalSap:        resultado.linhas.length,
    inseridos:       linhas.length,
    sincronizado_em: agora,
  };
}
