import { useEffect, useState } from "react";
import { Loader2, Package, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { type SourceDisponivel, type NovaAlocacao } from "@/hooks/useGovernancaEstoque";
import { toast } from "sonner";

const LABEL_STATUS: Record<string, string> = {
  em_estoque:   "Estoque físico",
  porto_seco:   "EADI (Porto Seco)",
  em_transito:  "Em trânsito",
  planejado:    "Planejado",
  recebido:     "Recebido",
};

const BADGE_STATUS: Record<string, string> = {
  em_estoque:  "bg-green-100 text-green-800 border-green-200",
  porto_seco:  "bg-amber-100 text-amber-800 border-amber-200",
  em_transito: "bg-blue-100 text-blue-800 border-blue-200",
  planejado:   "bg-gray-100 text-gray-600 border-gray-200",
};

const fmtDate = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d.toLocaleDateString("pt-BR");
};

type Props = {
  docNum: number;
  cardName: string;
  partNumber: string;
  nomeProduto: string;
  quantidadeNecessaria: number;
  quantidadeJaAlocada: number;
  onClose: () => void;
  onAlocar: (docNum: number, alocacoes: NovaAlocacao[], cardName: string) => Promise<any>;
  carregarSources: (partNumber: string) => Promise<SourceDisponivel[]>;
};

export default function ModalAlocacao({
  docNum,
  cardName,
  partNumber,
  nomeProduto,
  quantidadeNecessaria,
  quantidadeJaAlocada,
  onClose,
  onAlocar,
  carregarSources,
}: Props) {
  const [sources, setSources] = useState<SourceDisponivel[]>([]);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [quantidades, setQuantidades] = useState<Record<number, string>>({});

  const pendente = quantidadeNecessaria - quantidadeJaAlocada;

  useEffect(() => {
    carregarSources(partNumber).then((data) => {
      setSources(data);
      setLoading(false);
    });
  }, [partNumber, carregarSources]);

  const totalInformado = Object.values(quantidades).reduce(
    (s, v) => s + (Number(v) || 0), 0
  );

  const handleSalvar = async () => {
    const alocacoes: NovaAlocacao[] = sources
      .filter((s) => Number(quantidades[s.id] || 0) > 0)
      .map((s) => ({
        source_id:         s.id,
        part_number:       partNumber,
        quantidade_alocada: Number(quantidades[s.id]),
      }));

    if (!alocacoes.length) {
      toast.error("Informe ao menos uma quantidade.");
      return;
    }
    if (totalInformado > pendente) {
      toast.error(`Total ${totalInformado} excede a pendência ${pendente}.`);
      return;
    }

    setSalvando(true);
    try {
      await onAlocar(docNum, alocacoes, cardName);
      onClose();
    } catch (e: any) {
      toast.error(e?.error || e?.message || "Erro ao alocar.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Alocar estoque</DialogTitle>
        </DialogHeader>

        <div className="space-y-1 text-sm">
          <p className="font-medium">{nomeProduto}</p>
          <p className="text-muted-foreground">{partNumber}</p>
          <p className="text-muted-foreground">
            Pendente: <span className="font-semibold text-foreground">{pendente} un.</span>
            {" "}(necessário: {quantidadeNecessaria}, alocado: {quantidadeJaAlocada})
          </p>
        </div>

        <div className="space-y-3 min-h-[120px]">
          {loading ? (
            <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Buscando disponibilidade...
            </div>
          ) : sources.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 gap-2 text-muted-foreground">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              <p className="text-sm">Nenhuma source disponível para este produto.</p>
            </div>
          ) : (
            sources.map((source) => (
              <div
                key={source.id}
                className="flex items-center justify-between gap-3 p-3 rounded-md border"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant="outline"
                      className={`text-xs ${BADGE_STATUS[source.status_fisico] ?? ""}`}
                    >
                      {LABEL_STATUS[source.status_fisico] ?? source.status_fisico}
                    </Badge>
                    {source.data_prevista_disponibilidade && (
                      <span className="text-xs text-muted-foreground">
                        ETA {fmtDate(source.data_prevista_disponibilidade)}
                      </span>
                    )}
                  </div>
                  {source.source_reference_label && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {source.source_reference_label}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Disponível: <span className="font-medium text-foreground">
                      {source.quantidade_disponivel} un.
                    </span>
                  </p>
                </div>
                <Input
                  type="number"
                  min={0}
                  max={Math.min(source.quantidade_disponivel, pendente)}
                  value={quantidades[source.id] ?? ""}
                  onChange={(e) =>
                    setQuantidades((prev) => ({ ...prev, [source.id]: e.target.value }))
                  }
                  className="w-24 text-right"
                  placeholder="0"
                />
              </div>
            ))
          )}
        </div>

        {totalInformado > 0 && (
          <div
            className={`text-sm text-right font-medium ${
              totalInformado > pendente ? "text-red-600" : "text-green-700"
            }`}
          >
            Total a alocar: {totalInformado} / {pendente} un.
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={salvando}>
            Cancelar
          </Button>
          <Button
            onClick={handleSalvar}
            disabled={salvando || loading || totalInformado === 0}
          >
            {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Confirmar alocação
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
