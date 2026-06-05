// backend/routes/sapSalesPersons.js
import express from "express";
import { authenticate } from "../middleware/authenticate.js";
import { checkModulePermission } from "../middleware/checkModulePermission.js";
import { sapRequest } from "./sapClient.js";

const router = express.Router();

router.use(authenticate);

// Extrai o path relativo de uma URL absoluta do SAP (para seguir nextLink)
function extractSapPath(fullUrl) {
  try {
    const url = new URL(fullUrl);
    return url.pathname.replace(/^\/b1s\/v1/, "") + url.search;
  } catch {
    return null;
  }
}

router.get("/salespersons", checkModulePermission("propostas"), async (req, res) => {
  const PAGE = 20;
  const skip = Math.max(0, Number(req.query.skip ?? 0));

  try {
    const path = `/SalesPersons?$select=SalesEmployeeCode,SalesEmployeeName,Active&$orderby=SalesEmployeeName&$top=${PAGE}&$skip=${skip}`;
    const data = await sapRequest(path, { method: "GET" });

    const rows = Array.isArray(data?.value) ? data.value : Array.isArray(data) ? data : [];

    const items = rows
      .filter((row) => {
        const active = String(row?.Active ?? "").toLowerCase();
        return active === "tyes" || active === "y" || active === "1" || active === "true";
      })
      .map((row) => ({
        value: String(row.SalesEmployeeCode),
        label: String(row.SalesEmployeeName || "").trim(),
      }))
      .filter((row) => row.value && row.label);

    return res.json({ items, hasMore: rows.length === PAGE });
  } catch (err) {
    console.error("❌ GET /api/sap/salespersons:", err);
    return res.status(500).json({ error: "Erro ao buscar vendedores no SAP." });
  }
});

export default router;
