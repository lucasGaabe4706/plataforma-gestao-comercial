import { useState } from "react";
import { Search, AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { type PoolEstoque } from "@/hooks/useGovernancaEstoque";

const fmt = (n: number) => n.toLocaleString("pt-BR");

const fmtDate = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d.toLocaleDateString("pt-BR");
};

type Props = {
  estoque: PoolEstoque[];
  loading: boolean;
};

export default function VisaoEstoque({ estoque, loading }: Props) {
  const [busca, setBusca] = useState("");

  const filtrado = estoque.filter((e) => {
    const t = busca.trim().toLowerCase();
    return !t || e.part_number.toLowerCase().includes(t) || e.nome.toLowerCase().includes(t);
  });

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-md" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar por produto ou part number..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="pl-9"
        />
      </div>

      {filtrado.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">
          Nenhum produto com estoque encontrado.
        </p>
      ) : (
        <div className="rounded-md border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Produto</th>
                <th className="px-4 py-3 text-right font-medium">Físico</th>
                <th className="px-4 py-3 text-right font-medium">EADI</th>
                <th className="px-4 py-3 text-right font-medium">Trânsito</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
                <th className="px-4 py-3 text-right font-medium">Alocado</th>
                <th className="px-4 py-3 text-right font-medium">Saldo Livre</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtrado.map((item) => (
                <tr key={item.part_number} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium">{item.nome}</p>
                    <p className="text-xs text-muted-foreground">{item.part_number}</p>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {fmt(item.fisico)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {item.eadi > 0 ? (
                      <span className="text-amber-600 font-medium">{fmt(item.eadi)}</span>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {item.transito > 0 ? (
                      <div>
                        <span className="text-blue-600 font-medium">{fmt(item.transito)}</span>
                        {item.eta_transito && (
                          <p className="text-xs text-muted-foreground">
                            ETA {fmtDate(item.eta_transito)}
                          </p>
                        )}
                      </div>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium">
                    {fmt(item.total)}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                    {item.alocado > 0 ? fmt(item.alocado) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {item.saldo_livre === 0 ? (
                      <div className="flex items-center justify-end gap-1 text-red-600">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span className="font-medium">0</span>
                      </div>
                    ) : (
                      <span className="font-semibold text-green-700">{fmt(item.saldo_livre)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
