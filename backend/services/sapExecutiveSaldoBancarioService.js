// backend/services/sapExecutiveSaldoBancarioService.js
import { sapFetchAllPages } from "./sapExecutiveClient.js";
import { validarEmpresa } from "./sapExecutiveFaturamentoService.js";

// Moeda de cada conta bancária da APAC (por AcctCode)
const MAPA_CONTA_MOEDA_APAC = {
  "1.01.01.02.01": "HKD", // HKD Savings
  "1.01.01.02.02": "HKD", // HKD Current
  "1.01.01.02.03": "CNY", // RMB Trade Savings
  "1.01.01.02.04": "USD", // USD Savings
  "1.01.01.02.05": "HKD", // Securities Account
  "1.01.01.02.06": "HKD", // Platinum Business
  "1.01.01.02.07": "USD", // DBS Ideal
};

// Mapeamento fixo: AcctCode → BPLName da filial
const MAPA_CONTA_FILIAL = {
	"1.01.01.02.01": "AR70 Desenvolvimento de Negócios Ltda - SP",
	"1.01.01.02.02": "AR70 Desenvolvimento de Negócios Ltda - SC",
	"1.01.01.02.03": "Teison Brasil Ltda - SP",
	"1.01.01.02.04": "Teison Brasil Ltda - SC",
	"1.01.01.02.05": "AR70 Tecnologia Ltda",
	"1.01.01.02.06": "Teison Brasil Ltda - SC",
	"1.01.01.02.15": "AR70 Desenvolvimento de Negócios Ltda - SP",
	"1.01.01.02.16": "Teison Brasil Ltda - SP",

	"1.01.01.03.01": "AR70 Desenvolvimento de Negócios Ltda - SP",
	"1.01.01.03.02": "AR70 Desenvolvimento de Negócios Ltda - SC",
	"1.01.01.03.03": "Teison Brasil Ltda - SP",
	"1.01.01.03.04": "Teison Brasil Ltda - SC",
	"1.01.01.03.05": "AR70 Tecnologia Ltda",
	"1.01.01.03.11": "AR70 Desenvolvimento de Negócios Ltda - SP",
	"1.01.01.03.12": "AR70 Desenvolvimento de Negócios Ltda - SP",
	"1.01.01.03.13": "Teison Brasil Ltda - SP",
	"1.01.01.03.14": "Teison Brasil Ltda - SP",
	"1.01.01.03.15": "Teison Brasil Ltda - SC",
};

export async function extrairSaldoBancarioExecutivo({
	empresaId,
	ambiente = "HML",
}) {
	validarEmpresa(empresaId);

	const filter = [
		`startswith(Code,'1.01.01.02')`,
		`startswith(Code,'1.01.01.03')`,
	].join(" or ");

	const path = `ChartOfAccounts?$filter=${encodeURIComponent(filter)}&$select=Code,Name,Balance`;

	const resultado = await sapFetchAllPages({ empresaId, ambiente, path });

	const hoje = new Date().toISOString().split("T")[0];
	const contas = [];

	for (const conta of resultado.linhas) {
		const acctCode = String(conta.Code ?? "").trim();
		const filial = MAPA_CONTA_FILIAL[acctCode] ?? null;

		// LATAM: only include accounts mapped to a branch; APAC is a single entity so include all
		if (empresaId === "LATAM" && !filial) continue;

		const moeda = empresaId === "APAC"
			? (MAPA_CONTA_MOEDA_APAC[acctCode] ?? "HKD")
			: "BRL";

		contas.push({
			empresa_id:      empresaId,
			acct_code:       acctCode,
			acct_name:       conta.Name ?? null,
			filial,
			saldo:           Number(conta.Balance ?? 0),
			moeda,
			data_referencia: hoje,
		});
	}

	return {
		empresaId,
		ambiente,
		dataReferencia: hoje,
		totalContas: contas.length,
		contas,
	};
}
