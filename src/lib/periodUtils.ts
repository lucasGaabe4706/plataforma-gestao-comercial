import type { PeriodKey } from "@/data/executiveDashboardMock";

export function getPeriodoDatas(period: PeriodKey) {
	const hoje = new Date();
	const dataFim = hoje.toISOString().split("T")[0];
	const dataInicioDate = new Date(hoje);

	if (period === "7d") {
		dataInicioDate.setDate(hoje.getDate() - 7);
	} else if (period === "3m") {
		dataInicioDate.setMonth(hoje.getMonth() - 3);
	} else if (period === "ano") {
		dataInicioDate.setMonth(0);
		dataInicioDate.setDate(1);
	} else if (period !== "hoje") {
		dataInicioDate.setDate(1);
	}

	return {
		dataInicio: dataInicioDate.toISOString().split("T")[0],
		dataFim,
	};
}
