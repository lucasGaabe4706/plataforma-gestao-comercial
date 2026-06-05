import { useState } from "react";
import { ChevronDown, ChevronRight, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type PVEmAberto,
  type AlocacaoExistente,
  type SourceDisponivel,
  type NovaAlocacao,
} from "@/hooks/useGovernancaEstoque";
import ModalAlocacao from "./ModalAlocacao";

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v ?? 0);

const formatDate = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
};

type Props = {
  pvs: PVEmAberto[];
  loading: boolean;
  onAlocar: (docNum: number, alocacoes: NovaAlocacao[], cardName: string) => Promise<any>;
  onCancelarAlocacao: (id: number) => Promise<void>;
  carregarAlocacoes: (docNum: number) => Promise<AlocacaoExistente[]>;
  carregarSources: (partNumber: string) => Promise<SourceDisponivel[]>;
};

export default function PVsEmAberto({
  pvs,
  loading,
  onAlocar,
  onCancelarAlocacao,
  carregarAlocacoes,
  carregarSources,
}: Props) {
  const [modalProduto, setModalProduto] = useState<{
    docNum: number;
    cardName: string;
    partNumber: string;
    nomeProduto: string;
    quantidadeNecessaria: number;
    quantidadeJaAlocada: number;
  } | null>(null);

  const [expandidas, setExpandidas] = useState<Set<number>>(new Set());

  const toggleExpand = (docNum: number) => {
    setExpandidas((prev) => {
      const next = new Set(prev);
      next.has(docNum) ? next.delete(docNum) : next.add(docNum);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  if (pvs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground">
        <CheckCircle2 className="h-8 w-8 text-green-500" />
        <p className="text-sm">Nenhum PV em aberto com produtos gerenciados.</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {pvs.map((pv) => {
          const expandida = expandidas.has(pv.doc_num);
          const pendentes = pv.produtos_necessarios.filter((p) => p.pendente > 0).length;

          return (
            <Card
              key={pv.doc_num}
              className={pv.totalmente_alocada ? "border-green-200" : "border-amber-200"}
            >
              <CardHeader
                className="pb-2 cursor-pointer select-none"
                onClick={() => toggleExpand(pv.doc_num)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-2">
                    {expandida ? (
                      <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                    <div>
                      <p className="font-semibold text-sm">PV #{pv.doc_num}</p>
                      <p className="text-xs text-muted-foreground">
                        {pv.card_name}
                        {pv.num_at_card && (
                          <span className="ml-2 text-muted-foreground/70">
                            · OC {pv.num_at_card}
                          </span>
                        )}
                        {" — "}
                        <span>Entrega: {formatDate(pv.doc_due_date)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-medium">{formatBRL(pv.doc_total)}</span>
                    {pv.totalmente_alocada ? (
                      <Badge className="bg-green-100 text-green-800 border-green-200 gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        Alocado
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-amber-300 text-amber-700 gap-1">
                        <Clock className="h-3 w-3" />
                        {pendentes} produto(s) pendente(s)
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>

              {expandida && (
                <CardContent className="pt-0">
                  <div className="border-t pt-3 space-y-2">
                    {pv.produtos_necessarios.map((prod) => (
                      <div
                        key={prod.part_number}
                        className="flex items-center justify-between gap-4 py-1.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{prod.nome}</p>
                          <p className="text-xs text-muted-foreground">{prod.part_number}</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 text-sm">
                          <span className="text-muted-foreground">
                            {prod.quantidade_alocada}/{prod.quantidade_necessaria} un.
                          </span>
                          {prod.pendente > 0 ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs border-amber-300 text-amber-700 hover:bg-amber-50"
                              onClick={() =>
                                setModalProduto({
                                  docNum:               pv.doc_num,
                                  cardName:             pv.card_name,
                                  partNumber:           prod.part_number,
                                  nomeProduto:          prod.nome,
                                  quantidadeNecessaria: prod.quantidade_necessaria,
                                  quantidadeJaAlocada:  prod.quantidade_alocada,
                                })
                              }
                            >
                              Alocar
                            </Button>
                          ) : (
                            <Badge className="bg-green-100 text-green-800 border-green-200 text-xs">
                              OK
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>

      {modalProduto && (
        <ModalAlocacao
          docNum={modalProduto.docNum}
          cardName={modalProduto.cardName}
          partNumber={modalProduto.partNumber}
          nomeProduto={modalProduto.nomeProduto}
          quantidadeNecessaria={modalProduto.quantidadeNecessaria}
          quantidadeJaAlocada={modalProduto.quantidadeJaAlocada}
          onClose={() => setModalProduto(null)}
          onAlocar={onAlocar}
          carregarSources={carregarSources}
        />
      )}
    </>
  );
}
