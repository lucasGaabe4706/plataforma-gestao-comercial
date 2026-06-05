// backend/services/sapExecutiveEstoqueService.js
import { sapFetchAllPages } from "./sapExecutiveClient.js";
import { validarEmpresa } from "./sapExecutiveFaturamentoService.js";

// WarehouseCode → filial
const MAPA_DEPOSITO_FILIAL = {
	"01":       "AR70 Desenvolvimento de Negócios Ltda - SP",
	"02":       "AR70 Desenvolvimento de Negócios Ltda - SC",
	"02_EADI":  "AR70 Desenvolvimento de Negócios Ltda - SC",
	"02_EXPED": "AR70 Desenvolvimento de Negócios Ltda - SC",
	"02_SPARE": "AR70 Desenvolvimento de Negócios Ltda - SC",
	"02_SHOWR": "AR70 Desenvolvimento de Negócios Ltda - SC",
	"02_T-SPA": "AR70 Desenvolvimento de Negócios Ltda - SC",
	"02_TERCE": "AR70 Desenvolvimento de Negócios Ltda - SC",
	"03":       "Teison Brasil Ltda - SP",
	"04":       "Teison Brasil Ltda - SC",
	"04_EXPED": "Teison Brasil Ltda - SC",
	"04_TERCE": "Teison Brasil Ltda - SC",
	"04_VENDA": "Teison Brasil Ltda - SC",
	"04_DEMON": "Teison Brasil Ltda - SC",
	"04_ASSIS": "Teison Brasil Ltda - SC",
	"04_SEMIN": "Teison Brasil Ltda - SC",
	"04_PERDA": "Teison Brasil Ltda - SC",
	"05":       "AR70 Tecnologia Ltda",
};

// Todos os depósitos monitorados pelo Hub (físico + EADI + terceiros)
const DEPOSITOS_MONITORADOS = new Set(Object.keys(MAPA_DEPOSITO_FILIAL));

export async function extrairEstoqueExecutivo({ empresaId, ambiente = "HML" }) {
	validarEmpresa(empresaId);

	const select = [
		"ItemCode",
		"ItemName",
		"MovingAveragePrice",
		"AvgStdPrice",
		"ItemWarehouseInfoCollection",
	].join(",");

	const path = `Items?$filter=Frozen eq 'tNO'&$select=${select}`;

	const resultado = await sapFetchAllPages({ empresaId, ambiente, path });

	const hoje = new Date().toISOString().split("T")[0];
	const linhas = [];

	for (const item of resultado.linhas) {
		const itemCode       = String(item.ItemCode ?? "").trim();
		const itemName       = item.ItemName ?? null;
		const precoItemNivel = Number(item.MovingAveragePrice || item.AvgStdPrice || 0);

		const colecaoDepositos = Array.isArray(item.ItemWarehouseInfoCollection)
			? item.ItemWarehouseInfoCollection
			: [];

		for (const wh of colecaoDepositos) {
			const deposito = String(wh.WarehouseCode ?? "").trim();

			// Sincroniza todos os depósitos conhecidos (físico, EADI, terceiros)
			if (!DEPOSITOS_MONITORADOS.has(deposito)) continue;

			const quantidade = Number(wh.InStock ?? 0);
			if (quantidade <= 0) continue;

			const filial     = MAPA_DEPOSITO_FILIAL[deposito] ?? null;
			const precoMedio = Number(wh.StandardAveragePrice || 0) || precoItemNivel;
			const valorTotal = quantidade * precoMedio;

			linhas.push({
				empresa_id:      empresaId,
				item_code:       itemCode,
				item_name:       itemName,
				deposito,
				filial,
				quantidade,
				preco_medio:     precoMedio,
				valor_total:     valorTotal,
				data_referencia: hoje,
			});
		}
	}

	return {
		empresaId,
		ambiente,
		dataReferencia: hoje,
		totalItens: resultado.linhas.length,
		totalLinhas: linhas.length,
		linhas,
	};
}
