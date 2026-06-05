// backend/services/sapEmpreendimentosService.js
//
// Integração com SAP B1 Service Layer para PM Projects.
// Entidade confirmada: ProjectManagements (campos: AbsEntry, ProjectName, BusinessPartner, BusinessPartnerName)
//
// NOTA: Os pontos (sub-projetos / localidades) da aba "Subprojetos" do desktop SAP
// não são expostos no Service Layer com nomes de localização. Pontos são gerenciados
// manualmente no sistema.

import { sapFetchAllPages } from "./sapExecutiveClient.js";

const EMPRESA_ID = "LATAM";
const AMBIENTE   = "PRD";

/**
 * Retorna todos os projetos PM do SAP (entidade ProjectManagements).
 * Campos relevantes: AbsEntry, ProjectName, BusinessPartner, BusinessPartnerName.
 */
export async function listarProjetosSAP() {
  const path =
    "ProjectManagements?$select=AbsEntry,ProjectName,BusinessPartner,BusinessPartnerName,ProjectStatus";

  const resultado = await sapFetchAllPages({ empresaId: EMPRESA_ID, ambiente: AMBIENTE, path });
  return resultado.linhas;
}

/**
 * Retorna resposta bruta do SAP para inspeção.
 * Usado pelo endpoint GET /api/empreendimentos/sap-debug.
 */
export async function debugProjetosSAP() {
  const path = "ProjectManagements?$top=3";
  const resultado = await sapFetchAllPages({ empresaId: EMPRESA_ID, ambiente: AMBIENTE, path });
  return resultado.linhas;
}

/**
 * Normaliza um projeto SAP para o formato de inserção na tabela `empreendimentos`.
 */
export function normalizarProjeto(proj) {
  return {
    sap_abs_entry: proj.AbsEntry ?? null,
    nome:      proj.ProjectName ?? "Sem nome",
    card_code: proj.BusinessPartner ?? null,
    card_name: proj.BusinessPartnerName ?? null,
  };
}
