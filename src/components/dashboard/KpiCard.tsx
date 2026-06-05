import { Card, CardContent } from "@/components/ui/card";
import { ArrowDownRight, ArrowUpRight, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency, formatPercent, formatUSD } from "@/lib/format";
import type { Kpi } from "@/data/executiveDashboardMock";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/components/ui/tooltip";

type KpiCardProps = {
	kpi: Kpi;
	onClick?: () => void;
	clickHint?: string;
	cotacaoUSD?: number;
	warningBorder?: boolean;
};

export const KpiCard = ({ kpi, onClick, clickHint, cotacaoUSD, warningBorder }: KpiCardProps) => {
	const up = kpi.variation >= 0;
	const isUSD = kpi.format === "currency" && !!cotacaoUSD;
	const value = isUSD
		? formatCurrency(kpi.value * cotacaoUSD!)
		: kpi.format === "currency"
			? formatCurrency(kpi.value)
			: formatPercent(kpi.value);

	const clicavel = Boolean(onClick);

	return (
		<TooltipProvider delayDuration={200}>
		<Card
			onClick={onClick}
			className={cn(
				"relative overflow-hidden bg-[var(--gradient-card)] shadow-[var(--shadow-card)] transition-all hover:z-10 hover:shadow-[var(--shadow-elegant)]",
				warningBorder ? "border-warning/60 hover:border-warning/80" : "border-border/60 hover:border-primary/40",
				clicavel && "cursor-pointer hover:-translate-y-0.5"
			)}
		>
			<div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

			<CardContent className="p-5">
				<div className="flex items-center justify-between gap-2">
					<p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
						{kpi.label}
					</p>

					{kpi.info && (
						<Tooltip>
							<TooltipTrigger
								asChild
								onClick={(e) => e.stopPropagation()}
							>
								<Info className="h-3.5 w-3.5 shrink-0 cursor-help text-muted-foreground/60 hover:text-muted-foreground" />
							</TooltipTrigger>
							<TooltipContent
								side="bottom"
								className="z-[9999] max-w-xs text-xs leading-relaxed"
							>
								{kpi.info}
							</TooltipContent>
						</Tooltip>
					)}
				</div>

				<p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
					{value}
				</p>

				{isUSD && cotacaoUSD && (
					<p className="mt-0.5 text-xs text-muted-foreground">
						{formatUSD(kpi.value)}{" "}
						<span className="opacity-70">(câmbio: R$ {cotacaoUSD.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span>
					</p>
				)}

				<div className="mt-3 flex items-center gap-2">
					<span
						className={cn(
							"inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium",
							up
								? "bg-success/10 text-success"
								: "bg-destructive/10 text-destructive"
						)}
					>
						{up ? (
							<ArrowUpRight className="h-3 w-3" />
						) : (
							<ArrowDownRight className="h-3 w-3" />
						)}
						{formatPercent(Math.abs(kpi.variation))}
					</span>

					<span className="text-xs text-muted-foreground">
						vs período anterior
					</span>
				</div>

				<p className="mt-2 text-xs text-muted-foreground/80">
					{kpi.description}
				</p>

				{clickHint && (
					<p className="mt-3 text-xs font-medium text-primary">
						{clickHint}
					</p>
				)}
			</CardContent>
		</Card>
		</TooltipProvider>
	);
};