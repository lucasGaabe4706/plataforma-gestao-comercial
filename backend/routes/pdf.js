import express from "express";
import { gerarPDFviaURL } from "../utils/pdfService.js";

const router = express.Router();

// POST /api/pdf/gerar
router.post("/gerar", async (req, res) => {
  try {
    const { url, fileName, localStorageData } = req.body;

    if (!url) {
      return res.status(400).json({ error: "URL não enviada" });
    }

    const safeLocalStorageData = {
  ...(localStorageData || {}),

  selectedProducts:
    localStorageData?.selectedProducts || JSON.stringify([]),

  clientData:
    localStorageData?.clientData || JSON.stringify({}),

  resumoCalculos:
    localStorageData?.resumoCalculos || JSON.stringify(null),
};

    const buffer = await gerarPDFviaURL(url, safeLocalStorageData);

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName || "proposta.pdf"}"`,
      "Content-Length": buffer.length,
    });

    return res.send(buffer);
  } catch (error) {
  console.error("Erro ao gerar PDF:", error?.message);
  console.error("stack:", error?.stack);
  return res.status(500).json({
    error: "Erro ao gerar PDF",
    details: error?.message,
  });
}

});


export default router;
