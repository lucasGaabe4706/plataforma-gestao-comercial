import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch } from "@/lib/apiFetch";

type EnvioStatus =
  | "enviado"
  | "em_analise"
  | "pendencia"
  | "faturado"
  | "cancelado"
  | string;

type PVItem = {
  id_proposta: number;
  numero_proposta: string | null;
  nome_cliente: string;
  cpf_cnpj: string | null;
  valor_total: number;
  atualizada_em: string;
  pdf_path: string | null;
  id_envio: number;
  envio_status: EnvioStatus;
  enviado_em: string;
  motivo_recusa: string | null;
};

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(Number(v)) ? Number(v) : 0
  );

const formatDate = (iso: string) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR");
};

function StatusBadge({ status }: { status: EnvioStatus }) {
  if (status === "faturado") {
    return (
      <Badge className="gap-1 bg-green-100 text-green-800 border-green-200">
        <CheckCircle2 className="h-3 w-3" />
        Enviado ao SAP
      </Badge>
    );
  }
  if (status === "cancelado") {
    return (
      <Badge variant="destructive" className="gap-1">
        <AlertTriangle className="h-3 w-3" />
        Recusado
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="gap-1">
      <Clock className="h-3 w-3" />
      Aguardando
    </Badge>
  );
}

export default function MeusPVsTab() {
  const navigate = useNavigate();
  const [pvs, setPvs] = useState<PVItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const carregar = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch("/api/faturamento/meus-pvs");
      setPvs(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e?.error || e?.message || "Erro ao carregar pedidos de venda.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregar();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        Carregando pedidos de venda...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-destructive">
        <AlertTriangle className="h-6 w-6" />
        <p>{error}</p>
        <Button variant="outline" size="sm" onClick={carregar}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (pvs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
        <Clock className="h-8 w-8" />
        <p className="text-sm">Nenhum pedido de venda enviado ainda.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {pvs.length} pedido{pvs.length !== 1 ? "s" : ""} de venda
        </p>
        <Button variant="ghost" size="sm" onClick={carregar} className="gap-1.5">
          <RefreshCw className="h-3.5 w-3.5" />
          Atualizar
        </Button>
      </div>

      {pvs.map((pv) => (
        <Card key={pv.id_envio}>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="text-base">
                  {pv.numero_proposta
                    ? `Proposta ${pv.numero_proposta}`
                    : `Proposta #${pv.id_proposta}`}
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {pv.nome_cliente}
                  {pv.cpf_cnpj ? ` — ${pv.cpf_cnpj}` : ""}
                </p>
              </div>
              <StatusBadge status={pv.envio_status} />
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            <div className="flex items-center gap-6 text-sm text-muted-foreground">
              <span>
                <span className="font-medium text-foreground">Valor:</span>{" "}
                {formatBRL(pv.valor_total)}
              </span>
              <span>
                <span className="font-medium text-foreground">Enviado em:</span>{" "}
                {formatDate(pv.enviado_em)}
              </span>
            </div>

            {pv.envio_status === "cancelado" && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 space-y-2">
                {pv.motivo_recusa ? (
                  <p className="text-sm text-destructive">
                    <span className="font-semibold">Motivo da recusa:</span>{" "}
                    {pv.motivo_recusa}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground italic">
                    Sem mensagem de recusa informada.
                  </p>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10"
                  onClick={() =>
                    navigate(`/faturamento/novo/${pv.id_proposta}`)
                  }
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refazer o PV
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
