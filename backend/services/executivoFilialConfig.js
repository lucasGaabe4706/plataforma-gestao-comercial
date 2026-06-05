// backend/services/executivoFilialConfig.js
// Mapeamento central de filiais LATAM

export const FILIAIS_LATAM = {
	AR70_DEV_SP: "AR70 Desenvolvimento de Negócios Ltda - SP",
	AR70_DEV_SC: "AR70 Desenvolvimento de Negócios Ltda - SC",
	TEISON_SP:   "Teison Brasil Ltda - SP",
	TEISON_SC:   "Teison Brasil Ltda - SC",
	AR70_TEC:    "AR70 Tecnologia Ltda",
};

/**
 * Resolve empresaId do frontend para os parâmetros internos do banco e do SAP.
 *
 * @returns {{ empresaDb: string|null, filial: string|null }}
 *   - empresaDb: valor de empresa_id no banco ("LATAM", "APAC", ou null para CONSOLIDADO)
 *   - filial:    BPLName exato do SAP, ou null para consolidar todas as filiais
 */
export function resolverFiltroEmpresa(empresaId) {
	if (empresaId === "CONSOLIDADO") return { empresaDb: null,   filial: null };
	if (empresaId === "LATAM")       return { empresaDb: "LATAM", filial: null };
	if (empresaId === "APAC")        return { empresaDb: "APAC",  filial: null };

	const bplName = FILIAIS_LATAM[empresaId];
	if (bplName) return { empresaDb: "LATAM", filial: bplName };

	throw new Error(`empresaId inválido: ${empresaId}`);
}

/**
 * Retorna o empresaDb base para operações de sync (sempre LATAM ou APAC, nunca filial).
 * Filiais individuais sincronizam como LATAM inteiro.
 */
export function resolverEmpresaParaSync(empresaId) {
	const { empresaDb } = resolverFiltroEmpresa(empresaId);
	if (!empresaDb) throw new Error("CONSOLIDADO não é válido para sync.");
	return empresaDb;
}
