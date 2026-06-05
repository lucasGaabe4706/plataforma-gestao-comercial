import { AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { type Alerta, alertas } from "@/data/executiveDashboardMock";
import { formatCurrency } from "@/lib/format";
import { ChartCard } from "./ChartCard";
import { cn } from "@/lib/utils";

type DashboardKpis = {
  receita: number;
  cmv: number;
  margemContribuicao: number;
  margemContribuicaoPercentual: number;
  contasPagar: number;
  contasReceber: number;
  saldoBancario: number;
  estoque: number;
  geracaoCaixa: number;
};

const styles = {
  danger: { icon: ShieldAlert, cls: "border-destructive/40 bg-destructive/5 text-destructive" },
  warning: { icon: AlertTriangle, cls: "border-warning/40 bg-warning/5 text-warning" },
  info: { icon: Info, cls: "border-primary/40 bg-primary/5 text-primary" },
};

function gerarAlertas(kpis: DashboardKpis): Alerta[] {
  const lista: Alerta[] = [];

  if (kpis.margemContribuicaoPercentual > 0 && kpis.margemContribuicaoPercentual < 20) {
    lista.push({
      tipo: "danger",
      titulo: "Margem crítica abaixo de 20%",
      descricao: `Margem atual em ${kpis.margemContribuicaoPercentual.toFixed(1)}% — abaixo do mínimo operacional.`,
    });
  } else if (kpis.margemContribuicaoPercentual > 0 && kpis.margemContribuicaoPercentual < 25) {
    lista.push({
      tipo: "warning",
      titulo: `Margem abaixo de 25%`,
      descricao: `Margem de contribuição em ${kpis.margemContribuicaoPercentual.toFixed(1)}% — monitorar tendência.`,
    });
  }

  if (kpis.contasReceber > 0 && kpis.contasPagar > 0) {
    const ratio = kpis.contasReceber / kpis.contasPagar;
    if (ratio < 1.2) {
      lista.push({
        tipo: "warning",
        titulo: "AR/AP próximo de 1:1",
        descricao: `A receber (${formatCurrency(kpis.contasReceber)}) é apenas ${ratio.toFixed(1)}× o a pagar. Liquidez sob pressão.`,
      });
    }
  }

  if (kpis.saldoBancario > 0 && kpis.contasPagar > 0 && kpis.saldoBancario < kpis.contasPagar * 0.3) {
    lista.push({
      tipo: "danger",
      titulo: "Saldo bancário baixo",
      descricao: `Saldo (${formatCurrency(kpis.saldoBancario)}) cobre menos de 30% do contas a pagar.`,
    });
  }

  if (kpis.geracaoCaixa > 0) {
    lista.push({
      tipo: "info",
      titulo: "Geração de caixa positiva",
      descricao: `${formatCurrency(kpis.geracaoCaixa)} gerados no período — fluxo saudável.`,
    });
  } else if (kpis.geracaoCaixa < 0) {
    lista.push({
      tipo: "warning",
      titulo: "Queima de caixa no período",
      descricao: `Saídas superaram entradas em ${formatCurrency(Math.abs(kpis.geracaoCaixa))} no período.`,
    });
  }

  return lista.length > 0 ? lista : alertas;
}

export const BusinessHealthAlerts = ({ kpisReais }: { kpisReais?: DashboardKpis | null }) => {
  const lista = kpisReais ? gerarAlertas(kpisReais) : alertas;

  return (
    <ChartCard title="Saúde do negócio" subtitle="Alertas executivos automáticos">
      <div className="space-y-2">
        {lista.map((a, i) => {
          const s = styles[a.tipo];
          const Icon = s.icon;
          return (
            <div key={i} className={cn("flex gap-3 rounded-lg border p-3", s.cls)}>
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="text-sm font-medium text-foreground">{a.titulo}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{a.descricao}</p>
              </div>
            </div>
          );
        })}
      </div>
    </ChartCard>
  );
};
