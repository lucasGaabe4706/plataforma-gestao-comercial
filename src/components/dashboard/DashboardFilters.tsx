import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Building2, CalendarRange, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CompanyKey, PeriodKey } from "@/data/executiveDashboardMock";

interface Props {
	period: PeriodKey;
	customDates: { dataInicio: string; dataFim: string } | null;
	selectedCompanies: CompanyKey[];
	onPeriodChange: (v: PeriodKey) => void;
	onCustomDatesChange: (dates: { dataInicio: string; dataFim: string } | null) => void;
	onCompaniesChange: (v: CompanyKey[]) => void;
}

const COMPANY_LABELS: Record<CompanyKey, string> = {
	CONSOLIDADO: "Consolidado",
	LATAM: "LATAM Consolidado",
	LSCO_SP: "LS Company SP",
	LSCO_SC: "LS Company SC",
	LSCO_NORTE: "LS Company Norte",
	LSCO_SUL: "LS Company Sul",
	LSCO_TEC: "LS Company Tecnologia",
	APAC: "APAC",
};

type CompanyEntry = { key: CompanyKey; label: string; indent?: boolean };
type GroupItem = CompanyEntry | "separator";

const COMPANY_LIST: GroupItem[] = [
	{ key: "CONSOLIDADO", label: "Consolidado (todos)" },
	"separator",
	{ key: "LATAM", label: "LATAM Consolidado" },
	{ key: "LSCO_SP", label: "LS Company SP", indent: true },
	{ key: "LSCO_SC", label: "LS Company SC", indent: true },
	{ key: "LSCO_NORTE", label: "LS Company Norte", indent: true },
	{ key: "LSCO_SUL", label: "LS Company Sul", indent: true },
	{ key: "LSCO_TEC", label: "LS Company Tecnologia", indent: true },
	"separator",
	{ key: "APAC", label: "APAC" },
];

// CONSOLIDADO and LATAM are exclusive — selecting them deselects everything else.
// Individual companies (including APAC) can be combined freely.
function toggleCompany(selected: CompanyKey[], key: CompanyKey): CompanyKey[] {
	if (key === "CONSOLIDADO" || key === "LATAM") return [key];
	const withoutExclusive = selected.filter((c) => c !== "CONSOLIDADO" && c !== "LATAM");
	if (withoutExclusive.includes(key)) {
		const next = withoutExclusive.filter((c) => c !== key);
		return next.length > 0 ? next : ["CONSOLIDADO"];
	}
	return [...withoutExclusive, key];
}

function companyTriggerLabel(selected: CompanyKey[]): string {
	if (selected.length === 0) return "Selecionar...";
	if (selected.length === 1) return COMPANY_LABELS[selected[0]];
	return `${COMPANY_LABELS[selected[0]]} +${selected.length - 1}`;
}

export const DashboardFilters = ({
	period,
	customDates,
	selectedCompanies,
	onPeriodChange,
	onCustomDatesChange,
	onCompaniesChange,
}: Props) => {
	const today = new Date().toISOString().split("T")[0];

	const handlePeriodChange = (v: PeriodKey) => {
		onPeriodChange(v);
		if (v !== "personalizado") {
			onCustomDatesChange(null);
		} else {
			onCustomDatesChange({ dataInicio: today, dataFim: today });
		}
	};

	return (
		<div className="flex flex-col gap-2">
			<div className="flex flex-col sm:flex-row gap-3">
				{/* Period */}
				<div className="flex items-center gap-2">
					<CalendarRange className="h-4 w-4 text-muted-foreground" />
					<Select value={period} onValueChange={(v) => handlePeriodChange(v as PeriodKey)}>
						<SelectTrigger className="w-[180px] bg-card border-border">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="hoje">Hoje</SelectItem>
							<SelectItem value="7d">Últimos 7 dias</SelectItem>
							<SelectItem value="mes">Mês atual</SelectItem>
							<SelectItem value="3m">Últimos 3 meses</SelectItem>
							<SelectItem value="ano">Ano atual</SelectItem>
							<SelectItem value="personalizado">Personalizado</SelectItem>
						</SelectContent>
					</Select>
				</div>

				{/* Company */}
				<div className="flex items-center gap-2">
					<Building2 className="h-4 w-4 text-muted-foreground" />
					<Popover>
						<PopoverTrigger asChild>
							<Button
								variant="outline"
								size="sm"
								className="w-[220px] justify-between bg-card border-border font-normal h-9"
							>
								<span className="truncate text-sm">{companyTriggerLabel(selectedCompanies)}</span>
								<ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
							</Button>
						</PopoverTrigger>
						<PopoverContent align="end" className="w-60 p-2">
							{COMPANY_LIST.map((item, i) =>
								item === "separator" ? (
									<div key={`sep-${i}`} className="my-1 h-px bg-border" />
								) : (
									<label
										key={item.key}
										className={cn(
											"flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm cursor-pointer hover:bg-muted select-none",
											item.indent && "pl-6"
										)}
									>
										<Checkbox
											checked={selectedCompanies.includes(item.key)}
											onCheckedChange={() =>
												onCompaniesChange(toggleCompany(selectedCompanies, item.key))
											}
										/>
										{item.label}
									</label>
								)
							)}
						</PopoverContent>
					</Popover>
				</div>
			</div>

			{/* Custom date range */}
			{period === "personalizado" && (
				<div className="flex items-center gap-2 pl-6">
					<span className="text-xs text-muted-foreground whitespace-nowrap">De:</span>
					<input
						type="date"
						value={customDates?.dataInicio ?? today}
						max={customDates?.dataFim ?? today}
						onChange={(e) =>
							onCustomDatesChange({
								dataInicio: e.target.value,
								dataFim: customDates?.dataFim ?? today,
							})
						}
						className="h-8 rounded-md border border-border bg-card px-2 text-xs text-foreground [color-scheme:light] dark:[color-scheme:dark]"
					/>
					<span className="text-xs text-muted-foreground whitespace-nowrap">Até:</span>
					<input
						type="date"
						value={customDates?.dataFim ?? today}
						min={customDates?.dataInicio ?? today}
						max={today}
						onChange={(e) =>
							onCustomDatesChange({
								dataInicio: customDates?.dataInicio ?? today,
								dataFim: e.target.value,
							})
						}
						className="h-8 rounded-md border border-border bg-card px-2 text-xs text-foreground [color-scheme:light] dark:[color-scheme:dark]"
					/>
				</div>
			)}
		</div>
	);
};
