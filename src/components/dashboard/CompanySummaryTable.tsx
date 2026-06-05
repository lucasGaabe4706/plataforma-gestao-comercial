import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { resumoEmpresa, type PeriodKey } from "@/data/executiveDashboardMock";
import { formatCurrency, formatPercent } from "@/lib/format";
import { getPeriodoDatas } from "@/lib/periodUtils";
import { getCotacaoUSD, getResumoEmpresas, type ResumoEmpresaItem } from "@/services/executivoService";
import { ChartCard } from "./ChartCard";

const isApac = (nome: string) => nome.toUpperCase().includes("APAC");

const CAMPOS_MOEDA: (keyof ResumoEmpresaItem)[] = [
  "receita", "cmv", "margemRS", "contasReceber", "contasPagar", "saldoBancario", "estoque",
];

export const CompanySummaryTable = ({ period }: { period: PeriodKey }) => {
  const [loading, setLoading] = useState(true);
  const [empresas, setEmpresas] = useState<ResumoEmpresaItem[]>([]);
  const [cotacaoUSD, setCotacaoUSD] = useState<number>(5.80);

  useEffect(() => {
    getCotacaoUSD()
      .then(({ cotacao }) => setCotacaoUSD(cotacao))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const { dataInicio, dataFim } = getPeriodoDatas(period);
    getResumoEmpresas({ ambiente: "PRD", dataInicio, dataFim })
      .then((res) => setEmpresas(res.empresas))
      .catch(() => setEmpresas([]))
      .finally(() => setLoading(false));
  }, [period]);

  const rawData = empresas.length > 0 ? empresas : resumoEmpresa;

  const data = rawData.map((r) => {
    if (!isApac(r.empresa)) return r;
    const converted = { ...r };
    for (const campo of CAMPOS_MOEDA) {
      (converted as Record<string, unknown>)[campo] = (r[campo] as number) * cotacaoUSD;
    }
    return converted;
  });

  const totals = data.reduce(
    (acc, r) => ({
      receita: acc.receita + r.receita,
      cmv: acc.cmv + r.cmv,
      margemRS: acc.margemRS + r.margemRS,
      contasReceber: acc.contasReceber + r.contasReceber,
      contasPagar: acc.contasPagar + r.contasPagar,
      saldoBancario: acc.saldoBancario + r.saldoBancario,
      estoque: acc.estoque + r.estoque,
    }),
    { receita: 0, cmv: 0, margemRS: 0, contasReceber: 0, contasPagar: 0, saldoBancario: 0, estoque: 0 },
  );
  const margemPctTotal = totals.receita > 0 ? (totals.margemRS / totals.receita) * 100 : 0;

  return (
    <ChartCard title="Resumo por empresa" subtitle="Indicadores financeiros consolidados">
      {loading ? (
        <div className="flex h-24 items-center justify-center">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="text-xs">Empresa</TableHead>
                <TableHead className="text-xs text-right">Receita</TableHead>
                <TableHead className="text-xs text-right">CMV</TableHead>
                <TableHead className="text-xs text-right">Margem R$</TableHead>
                <TableHead className="text-xs text-right">Margem %</TableHead>
                <TableHead className="text-xs text-right">A receber</TableHead>
                <TableHead className="text-xs text-right">A pagar</TableHead>
                <TableHead className="text-xs text-right">Saldo bancário</TableHead>
                <TableHead className="text-xs text-right">Estoque</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((r) => (
                <TableRow key={r.empresa} className="border-border/40">
                  <TableCell className="font-medium">{r.empresa}</TableCell>
                  <TableCell className="text-right">{formatCurrency(r.receita)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(r.cmv)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(r.margemRS)}</TableCell>
                  <TableCell className="text-right">{formatPercent(r.margemPct)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(r.contasReceber)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(r.contasPagar)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(r.saldoBancario)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(r.estoque)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="border-t-2 border-primary/30 bg-secondary/30 hover:bg-secondary/40">
                <TableCell className="font-semibold text-primary">Consolidado</TableCell>
                <TableCell className="text-right font-semibold">{formatCurrency(totals.receita)}</TableCell>
                <TableCell className="text-right font-semibold">{formatCurrency(totals.cmv)}</TableCell>
                <TableCell className="text-right font-semibold">{formatCurrency(totals.margemRS)}</TableCell>
                <TableCell className="text-right font-semibold">{formatPercent(margemPctTotal)}</TableCell>
                <TableCell className="text-right font-semibold">{formatCurrency(totals.contasReceber)}</TableCell>
                <TableCell className="text-right font-semibold">{formatCurrency(totals.contasPagar)}</TableCell>
                <TableCell className="text-right font-semibold">{formatCurrency(totals.saldoBancario)}</TableCell>
                <TableCell className="text-right font-semibold">{formatCurrency(totals.estoque)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      )}
    </ChartCard>
  );
};
