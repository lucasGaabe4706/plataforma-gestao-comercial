import React, { useState, useEffect } from "react";
import PropostaComercial from "@/pages/PropostaComercial";

export default function PrintProposta() {
  const [pdfData, setPdfData] = useState(null);

  useEffect(() => {
    const raw = JSON.stringify({
      selectedProducts: JSON.parse(
        localStorage.getItem("selectedProducts") || "[]"
      ),
      clientData: JSON.parse(localStorage.getItem("clientData") || "{}"),
      importacoes: JSON.parse(localStorage.getItem("importacoes") || "[]"),
    });

    if (!raw) {
      console.warn("⚠️ Nenhum proposalData encontrado no localStorage");
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      console.log("📄 Dados carregados no PrintProposta:", parsed);
      setPdfData({
        selectedProducts: parsed.selectedProducts,
        clientData: parsed.clientData,
        importacoes: parsed.importacoes,
        nome_vendedor: localStorage.getItem("nome_vendedor") || "",
        numero_proposta: localStorage.getItem("numero_proposta") || "",
      });
    } catch (err) {
      console.error("Erro ao parsear JSON do localStorage:", err);
    }
  }, []);

  // Enquanto carrega
  if (!pdfData) return <p>Carregando dados da proposta…</p>;

  return <PropostaComercial modoPDF={true} pdfData={pdfData} />;
}
