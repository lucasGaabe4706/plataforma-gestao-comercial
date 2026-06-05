import { executarQueryHana } from "./hanaClient.js";

export async function buscarReceitaExecutivaHana({
	dataInicio,
	dataFim,
	filial = "Teison Brasil Ltda - SC",
}) {
	const schema = process.env.HANA_SCHEMA || "SBO_AR70_NOVA_PRD";

	const sql = `
		SELECT
			COALESCE(SUM(T."Receita"), 0) AS "receita"
		FROM (
			SELECT
				INV1."LineTotal" AS "Receita"
			FROM "${schema}"."OINV" OINV
			INNER JOIN "${schema}"."INV1" INV1
				ON OINV."DocEntry" = INV1."DocEntry"
			INNER JOIN "${schema}"."OBPL" OBPL
				ON OINV."BPLId" = OBPL."BPLId"
			WHERE
				OINV."DocDate" BETWEEN ? AND ?
				AND OINV."CANCELED" = 'N'
				AND OBPL."BPLName" = ?
				AND UPPER(OINV."CardName") != 'TEISON BRASIL LTDA'
				AND INV1."ItemCode" NOT LIKE 'DES%'
				AND SUBSTRING(INV1."ItemCode", 1, 1) BETWEEN '0' AND '9'
				AND INV1."CFOPCode" NOT IN ('6923', '6905')

			UNION ALL

			SELECT
				RIN1."LineTotal" * -1 AS "Receita"
			FROM "${schema}"."ORIN" ORIN
			INNER JOIN "${schema}"."RIN1" RIN1
				ON ORIN."DocEntry" = RIN1."DocEntry"
			INNER JOIN "${schema}"."OBPL" OBPL
				ON ORIN."BPLId" = OBPL."BPLId"
			WHERE
				ORIN."DocDate" BETWEEN ? AND ?
				AND ORIN."CANCELED" = 'N'
				AND OBPL."BPLName" = ?
				AND UPPER(ORIN."CardName") != 'TEISON BRASIL LTDA'
				AND RIN1."ItemCode" NOT LIKE 'DES%'
				AND SUBSTRING(RIN1."ItemCode", 1, 1) BETWEEN '0' AND '9'
				AND RIN1."CFOPCode" NOT IN ('6923', '6905')
		) T
	`;

	const rows = await executarQueryHana(sql, [
		dataInicio,
		dataFim,
		filial,
		dataInicio,
		dataFim,
		filial,
	]);

	return Number(rows?.[0]?.receita ?? 0);
}