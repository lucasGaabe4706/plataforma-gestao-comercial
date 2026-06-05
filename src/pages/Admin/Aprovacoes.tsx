import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  Loader2,
  Pencil,
  Search,
  User,
  X,
  AlertTriangle,
  Hash,
  CreditCard,
  ShieldAlert,
  BadgePercent,
  Info,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import apiFetch from "@/lib/apiFetch";
import { useProposal } from "@/context/ProposalContext";
import { toast } from "sonner";

type ApprovalListItem = {
  id_aprovacao: number;
  id_proposta: number;
  status_aprovacao: string;
  valor_total_original: number;
  valor_total_solicitado: number;
  valor_total_aprovado: number | null;
  criado_em: string;
  numero_proposta: string;
  nome_cliente: string;
  status_proposta: string;
  valor_total: number;
  nome_vendedor: string;
};

type PriceBreakdownLine = {
  label: string;
  value: number;
  type?: "discount" | "markup" | "info" | "neutral";
};

type ApprovalDetailItem = {
  id: number;
  id_aprovacao: number;
  id_item_proposta: number;
  id_produto: number;
  descricao: string;
  quantidade: number;
  part_number: string;
  preco_original: number;
  preco_solicitado: number;
  preco_aprovado: number | null;
  total_original: number;
  total_solicitado: number;
  total_aprovado: number | null;
  alterado: number;

  // dados enriquecidos vindos do backend
  desconto_aplicado_percentual?: number | null;
  desconto_aplicado_valor?: number | null;
  desconto_maximo_percentual?: number | null;
  desconto_maximo_valor?: number | null;
  excede_limite?: boolean;
  forma_pagamento?: string | null;
  breakdown?: PriceBreakdownLine[];
};

type ApprovalPricingSummary = {
  forma_pagamento: string | null;
  desconto_aplicado_percentual: number | null;
  desconto_maximo_percentual: number | null;
  desconto_aplicado_valor: number | null;
  desconto_maximo_valor: number | null;
  excede_limite: boolean;
  breakdown: PriceBreakdownLine[];
};

type ApprovalDetail = {
  id: number;
  id_proposta: number;
  id_solicitante: number;
  id_aprovador: number | null;
  status: "pendente" | "aprovada" | "rejeitada" | "ajustada";
  valor_total_original: number;
  valor_total_solicitado: number;
  valor_total_aprovado: number | null;
  observacao_aprovador: string | null;
  criado_em: string;
  decidido_em: string | null;
  numero_proposta: string;
  nome_cliente: string;
  status_proposta: string;
  nome_vendedor: string;
  pagamento: string | null;
  itens: ApprovalDetailItem[];

  // resumo consolidado opcional vindo do backend
  pricing_summary?: ApprovalPricingSummary | null;
};

type EditableApprovalItem = ApprovalDetailItem & {
  preco_editavel: number;
  total_editavel: number;
};

const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const toNullableNumber = (value: unknown) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const parseInputNumber = (value: string) => {
  if (!value) return 0;

  const normalized = value
    .replace(/[R$\s]/g, "")
    .replace(/\./g, "")
    .replace(",", ".");

  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
};

const formatBRL = (value: number) =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatPercent = (value: number) =>
  `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;

const formatCurrencyText = (value?: number | null) => {
  if (value === null || value === undefined) return "-";
  return `R$ ${formatBRL(toNumber(value))}`;
};

const formatPercentText = (value?: number | null) => {
  if (value === null || value === undefined) return "-";
  return formatPercent(toNumber(value));
};

const calcPercentualDiferenca = (original: number, novo: number) => {
  const valorOriginal = toNumber(original);
  const valorNovo = toNumber(novo);

  if (valorOriginal === 0) return 0;

  return ((valorNovo - valorOriginal) / valorOriginal) * 100;
};

const formatDateTime = (value?: string | null) => {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("pt-BR");
};

const getBorderClass = (item: ApprovalDetailItem) => {
  if (item.excede_limite) {
    return "border-red-300 bg-red-50";
  }

  return item.alterado
    ? "border-amber-300 bg-amber-50"
    : "border-border bg-background";
};

const getBreakdownLineClass = (type?: PriceBreakdownLine["type"]) => {
  if (type === "discount") return "text-emerald-700";
  if (type === "markup") return "text-amber-700";
  if (type === "info") return "text-blue-700";
  return "text-foreground";
};

const Aprovacoes = () => {
  const navigate = useNavigate();
  const { loadingUsuario } = useProposal();

  const [searchQuery, setSearchQuery] = useState("");
  const [propostas, setPropostas] = useState<ApprovalListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalAberto, setModalAberto] = useState(false);
  const [propostaSelecionada, setPropostaSelecionada] =
    useState<ApprovalListItem | null>(null);

  const [detalhe, setDetalhe] = useState<ApprovalDetail | null>(null);
  const [loadingDetalhe, setLoadingDetalhe] = useState(false);

  const [acaoAtual, setAcaoAtual] = useState<
    "visualizar" | "rejeitar" | "editar"
  >("visualizar");

  const [observacaoRejeicao, setObservacaoRejeicao] = useState("");
  const [salvandoAcao, setSalvandoAcao] = useState(false);

  const [itensEditaveis, setItensEditaveis] = useState<EditableApprovalItem[]>(
    [],
  );

  const fetchPropostas = async () => {
    try {
      setLoading(true);

      const payload = await apiFetch("/api/propostas/aguardando-aprovacao");

      const lista = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.propostas)
          ? payload.propostas
          : Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload?.result)
              ? payload.result
              : Array.isArray(payload?.rows)
                ? payload.rows
                : [];

      const normalizadas: ApprovalListItem[] = lista.map((item: any) => ({
        id_aprovacao: toNumber(item.id_aprovacao),
        id_proposta: toNumber(item.id_proposta),
        status_aprovacao: String(item.status_aprovacao || "pendente"),
        valor_total_original: toNumber(item.valor_total_original),
        valor_total_solicitado: toNumber(item.valor_total_solicitado),
        valor_total_aprovado:
          item.valor_total_aprovado === null ||
          item.valor_total_aprovado === undefined
            ? null
            : toNumber(item.valor_total_aprovado),
        criado_em: String(item.criado_em || ""),
        numero_proposta: String(item.numero_proposta || ""),
        nome_cliente: String(item.nome_cliente || ""),
        status_proposta: String(item.status_proposta || ""),
        valor_total: toNumber(item.valor_total),
        nome_vendedor: String(item.nome_vendedor || "Vendedor"),
      }));

      setPropostas(normalizadas);
    } catch (error) {
      console.error("Erro ao buscar aprovações:", error);
      toast.error("Não foi possível carregar as propostas em aprovação.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (loadingUsuario) return;

    const token = localStorage.getItem("token");
    if (!token) return;

    fetchPropostas();
  }, [loadingUsuario]);

  const propostasFiltradas = useMemo(() => {
    const termo = searchQuery.trim().toLowerCase();

    if (!termo) return propostas;

    return propostas.filter((p) => {
      return (
        p.nome_vendedor.toLowerCase().includes(termo) ||
        p.nome_cliente.toLowerCase().includes(termo) ||
        p.numero_proposta.toLowerCase().includes(termo)
      );
    });
  }, [propostas, searchQuery]);

  const abrirDetalhe = async (
    proposta: ApprovalListItem,
    modo: "visualizar" | "rejeitar" | "editar" = "visualizar",
  ) => {
    try {
      setPropostaSelecionada(proposta);
      setAcaoAtual(modo);
      setObservacaoRejeicao("");
      setModalAberto(true);
      setLoadingDetalhe(true);
      setDetalhe(null);
      setItensEditaveis([]);

      const payload = await apiFetch(
        `/api/propostas/aprovacoes/${proposta.id_proposta}`,
      );

      const itens: EditableApprovalItem[] = Array.isArray(payload?.itens)
        ? payload.itens.map((item: any) => {
            const quantidade = toNumber(item.quantidade);
            const precoEditavel =
              item.preco_aprovado !== null && item.preco_aprovado !== undefined
                ? toNumber(item.preco_aprovado)
                : toNumber(item.preco_solicitado);

            const totalEditavel =
              item.total_aprovado !== null && item.total_aprovado !== undefined
                ? toNumber(item.total_aprovado)
                : quantidade * precoEditavel;

            return {
              id: toNumber(item.id),
              id_aprovacao: toNumber(item.id_aprovacao),
              id_item_proposta: toNumber(item.id_item_proposta),
              id_produto: toNumber(item.id_produto),
              descricao: String(item.descricao || ""),
              quantidade,
              part_number: String(item.part_number || item.partNumber || "-"),
              preco_original: toNumber(item.preco_original),
              preco_solicitado: toNumber(item.preco_solicitado),
              preco_aprovado:
                item.preco_aprovado === null ||
                item.preco_aprovado === undefined
                  ? null
                  : toNumber(item.preco_aprovado),
              total_original: toNumber(item.total_original),
              total_solicitado: toNumber(item.total_solicitado),
              total_aprovado:
                item.total_aprovado === null ||
                item.total_aprovado === undefined
                  ? null
                  : toNumber(item.total_aprovado),
              alterado: toNumber(item.alterado),

              desconto_aplicado_percentual: toNullableNumber(
                item.desconto_aplicado_percentual,
              ),
              desconto_aplicado_valor: toNullableNumber(
                item.desconto_aplicado_valor,
              ),
              desconto_maximo_percentual: toNullableNumber(
                item.desconto_maximo_percentual,
              ),
              desconto_maximo_valor: toNullableNumber(
                item.desconto_maximo_valor,
              ),
              excede_limite: Boolean(item.excede_limite),
              forma_pagamento: item.forma_pagamento
                ? String(item.forma_pagamento)
                : null,
              breakdown: Array.isArray(item.breakdown)
                ? item.breakdown.map((line: any) => ({
                    label: String(line.label || line.nome || "Regra"),
                    value: toNumber(line.value),
                    type: line.type || line.tipo || "neutral",
                  }))
                : [],

              preco_editavel: precoEditavel,
              total_editavel: totalEditavel,
            };
          })
        : [];

      const pricingSummary: ApprovalPricingSummary | null =
        payload?.pricing_summary
          ? {
              forma_pagamento: payload.pricing_summary?.forma_pagamento
                ? String(payload.pricing_summary.forma_pagamento)
                : null,
              desconto_aplicado_percentual: toNullableNumber(
                payload.pricing_summary?.desconto_aplicado_percentual,
              ),
              desconto_maximo_percentual: toNullableNumber(
                payload.pricing_summary?.desconto_maximo_percentual,
              ),
              desconto_aplicado_valor: toNullableNumber(
                payload.pricing_summary?.desconto_aplicado_valor,
              ),
              desconto_maximo_valor: toNullableNumber(
                payload.pricing_summary?.desconto_maximo_valor,
              ),
              excede_limite: Boolean(payload.pricing_summary?.excede_limite),
              breakdown: Array.isArray(payload.pricing_summary?.breakdown)
                ? payload.pricing_summary.breakdown.map((line: any) => ({
                    label: String(line.label || line.nome || "Regra"),
                    value: toNumber(line.value),
                    type: line.type || line.tipo || "neutral",
                  }))
                : [],
            }
          : null;

      const detalheNormalizado: ApprovalDetail = {
        id: toNumber(payload?.id),
        id_proposta: toNumber(payload?.id_proposta),
        id_solicitante: toNumber(payload?.id_solicitante),
        id_aprovador:
          payload?.id_aprovador === null || payload?.id_aprovador === undefined
            ? null
            : toNumber(payload.id_aprovador),
        status: (payload?.status || "pendente") as ApprovalDetail["status"],
        valor_total_original: toNumber(payload?.valor_total_original),
        valor_total_solicitado: toNumber(payload?.valor_total_solicitado),
        valor_total_aprovado:
          payload?.valor_total_aprovado === null ||
          payload?.valor_total_aprovado === undefined
            ? null
            : toNumber(payload.valor_total_aprovado),
        observacao_aprovador: payload?.observacao_aprovador || null,
        criado_em: String(payload?.criado_em || ""),
        decidido_em: payload?.decidido_em || null,
        numero_proposta: String(
          payload?.numero_proposta || proposta.numero_proposta,
        ),
        nome_cliente: String(payload?.nome_cliente || proposta.nome_cliente),
        status_proposta: String(
          payload?.status_proposta || proposta.status_proposta,
        ),
        nome_vendedor: String(payload?.nome_vendedor || proposta.nome_vendedor),
        pagamento: payload?.pagamento ? String(payload.pagamento) : null,
        itens,
        pricing_summary: pricingSummary,
      };

      setDetalhe(detalheNormalizado);
      setItensEditaveis(itens);
    } catch (error) {
      console.error("Erro ao buscar detalhe da aprovação:", error);
      toast.error("Não foi possível carregar o detalhe da aprovação.");
      fecharModal();
    } finally {
      setLoadingDetalhe(false);
    }
  };

  const fecharModal = () => {
    setModalAberto(false);
    setPropostaSelecionada(null);
    setDetalhe(null);
    setItensEditaveis([]);
    setObservacaoRejeicao("");
    setAcaoAtual("visualizar");
    setLoadingDetalhe(false);
    setSalvandoAcao(false);
  };

  const atualizarPrecoItem = (idItem: number, value: string) => {
    const novoPreco = parseInputNumber(value);

    setItensEditaveis((prev) =>
      prev.map((item) => {
        if (item.id !== idItem) return item;

        return {
          ...item,
          preco_editavel: novoPreco,
          total_editavel: novoPreco * toNumber(item.quantidade),
        };
      }),
    );
  };

  const totalAprovadoEditavel = useMemo(() => {
    return itensEditaveis.reduce(
      (sum, item) => sum + toNumber(item.total_editavel),
      0,
    );
  }, [itensEditaveis]);

  const aceitarProposta = async () => {
    if (!propostaSelecionada) return;

    try {
      setSalvandoAcao(true);

      await apiFetch(
        `/api/propostas/aprovacoes/${propostaSelecionada.id_proposta}/aceitar`,
        {
          method: "PUT",
        },
      );

      toast.success("Proposta aprovada com sucesso.");
      await fetchPropostas();
      fecharModal();
    } catch (error) {
      console.error("Erro ao aceitar proposta:", error);
      toast.error("Não foi possível aprovar a proposta.");
    } finally {
      setSalvandoAcao(false);
    }
  };

  const rejeitarProposta = async () => {
    if (!propostaSelecionada) return;

    try {
      setSalvandoAcao(true);

      await apiFetch(
        `/api/propostas/aprovacoes/${propostaSelecionada.id_proposta}/rejeitar`,
        {
          method: "PUT",
          body: JSON.stringify({
            observacao: observacaoRejeicao,
          }),
        },
      );

      toast.success("Proposta rejeitada com sucesso.");
      await fetchPropostas();
      fecharModal();
    } catch (error) {
      console.error("Erro ao rejeitar proposta:", error);
      toast.error("Não foi possível rejeitar a proposta.");
    } finally {
      setSalvandoAcao(false);
    }
  };

  const editarProposta = async () => {
    if (!propostaSelecionada || !detalhe) return;

    try {
      setSalvandoAcao(true);

      await apiFetch(
        `/api/propostas/aprovacoes/${propostaSelecionada.id_proposta}/editar`,
        {
          method: "PUT",
          body: JSON.stringify({
            valorTotalAprovado: totalAprovadoEditavel,
            itens: itensEditaveis.map((item) => ({
              id: item.id,
              precoAprovado: item.preco_editavel,
              totalAprovado: item.total_editavel,
            })),
          }),
        },
      );

      toast.success(
        "Proposta ajustada com sucesso. O vendedor deverá gerar o novo PDF no dashboard.",
      );
      await fetchPropostas();
      fecharModal();
    } catch (error) {
      console.error("Erro ao editar aprovação:", error);
      toast.error("Não foi possível salvar a edição da aprovação.");
    } finally {
      setSalvandoAcao(false);
    }
  };

  const renderFooter = () => {
    if (!detalhe) return null;

    if (acaoAtual === "rejeitar") {
      return (
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={fecharModal}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={rejeitarProposta}
            disabled={salvandoAcao}
          >
            {salvandoAcao ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Rejeitando...
              </>
            ) : (
              "Confirmar rejeição"
            )}
          </Button>
        </DialogFooter>
      );
    }

    if (acaoAtual === "editar") {
      return (
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={fecharModal}>
            Cancelar
          </Button>
          <Button onClick={editarProposta} disabled={salvandoAcao}>
            {salvandoAcao ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Salvando...
              </>
            ) : (
              "Salvar edição"
            )}
          </Button>
        </DialogFooter>
      );
    }

    return (
      <DialogFooter className="mt-4 flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setAcaoAtual("editar")}>
            <Pencil className="mr-2 h-4 w-4" />
            Editar
          </Button>
          <Button
            variant="destructive"
            onClick={() => setAcaoAtual("rejeitar")}
          >
            <X className="mr-2 h-4 w-4" />
            Rejeitar
          </Button>
        </div>

        <Button onClick={aceitarProposta} disabled={salvandoAcao}>
          {salvandoAcao ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Aprovando...
            </>
          ) : (
            <>
              <Check className="mr-2 h-4 w-4" />
              Aceitar
            </>
          )}
        </Button>
      </DialogFooter>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Aprovar Propostas</h1>
        <p className="text-muted-foreground">
          {propostasFiltradas.length}{" "}
          {propostasFiltradas.length === 1
            ? "proposta pendente"
            : "propostas pendentes"}{" "}
          de aprovação
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por vendedor, cliente ou proposta..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">
          Carregando propostas...
        </div>
      ) : propostasFiltradas.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">
          Não há propostas pendentes no momento
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {propostasFiltradas.map((proposta) => {
            const diferencaValor =
              proposta.valor_total_solicitado - proposta.valor_total_original;
            const diferencaPercentual = calcPercentualDiferenca(
              proposta.valor_total_original,
              proposta.valor_total_solicitado,
            );

            return (
              <Card key={proposta.id_proposta} className="border-border">
                <CardHeader className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle className="text-lg">
                        {proposta.numero_proposta ||
                          `Proposta #${proposta.id_proposta}`}
                      </CardTitle>
                      <CardDescription>{proposta.nome_cliente}</CardDescription>
                    </div>

                    <Badge
                      variant="outline"
                      className="border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300"
                    >
                      Em aprovação
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <User className="h-4 w-4" />
                    <span>{proposta.nome_vendedor}</span>
                  </div>

                  <div className="text-xs text-muted-foreground">
                    Solicitada em {formatDateTime(proposta.criado_em)}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div className="rounded-md border p-3">
                      <p className="text-muted-foreground">Total original</p>
                      <p className="font-semibold">
                        R$ {formatBRL(proposta.valor_total_original)}
                      </p>
                    </div>

                    <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3">
                      <p className="text-amber-800 dark:text-amber-300">Total solicitado</p>
                      <p className="font-semibold text-amber-900 dark:text-amber-200">
                        R$ {formatBRL(proposta.valor_total_solicitado)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Diferença</span>
                    <div className="text-right">
                      <p
                        className={`font-medium ${
                          proposta.valor_total_solicitado !==
                          proposta.valor_total_original
                            ? "text-amber-700"
                            : "text-foreground"
                        }`}
                      >
                        R$ {formatBRL(diferencaValor)}
                      </p>
                      <p
                        className={`text-xs ${
                          proposta.valor_total_solicitado !==
                          proposta.valor_total_original
                            ? "text-amber-700"
                            : "text-muted-foreground"
                        }`}
                      >
                        {formatPercent(diferencaPercentual)}
                      </p>
                    </div>
                  </div>

                  <Separator />

                  <div className="flex justify-end">
                    <Button
                      onClick={() =>
                        navigate(`/comercial/gestao/aprovacoes/${proposta.id_proposta}`)
                      }
                    >
                      Analisar proposta
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={modalAberto} onOpenChange={fecharModal}>
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {acaoAtual === "rejeitar"
                ? "Rejeitar proposta"
                : acaoAtual === "editar"
                  ? "Editar proposta em aprovação"
                  : "Análise da proposta"}
            </DialogTitle>

            <DialogDescription>
              {acaoAtual === "rejeitar"
                ? "Informe, se desejar, uma observação para registrar a rejeição."
                : acaoAtual === "editar"
                  ? "Ajuste os valores unitários e devolva a proposta ao vendedor para gerar um novo PDF."
                  : "Confira os valores originais, os solicitados pela equipe comercial e avalie a formação final do preço."}
            </DialogDescription>
          </DialogHeader>

          {loadingDetalhe ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Carregando detalhe...
            </div>
          ) : !detalhe ? (
            <div className="py-12 text-center text-muted-foreground">
              Não foi possível carregar o detalhe da proposta.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-3">
                <Card>
                  <CardContent className="space-y-1 pt-6">
                    <p className="text-sm text-muted-foreground">Proposta</p>
                    <p className="font-semibold">{detalhe.numero_proposta}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDateTime(detalhe.criado_em)}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="space-y-1 pt-6">
                    <p className="text-sm text-muted-foreground">Cliente</p>
                    <p className="font-semibold">{detalhe.nome_cliente}</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="space-y-1 pt-6">
                    <p className="text-sm text-muted-foreground">Vendedor</p>
                    <p className="font-semibold">{detalhe.nome_vendedor}</p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-md border p-4">
                  <p className="text-sm text-muted-foreground">
                    Total original
                  </p>
                  <p className="text-xl font-bold">
                    R$ {formatBRL(detalhe.valor_total_original)}
                  </p>
                </div>

                <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4">
                  <p className="text-sm text-amber-800 dark:text-amber-300">Total solicitado</p>
                  <p className="text-xl font-bold text-amber-900 dark:text-amber-200">
                    R$ {formatBRL(detalhe.valor_total_solicitado)}
                  </p>
                </div>

                <div className="rounded-md border border-primary/30 bg-primary/5 p-4">
                  <p className="text-sm text-muted-foreground">
                    {acaoAtual === "editar"
                      ? "Total aprovado"
                      : "Diferença solicitada"}
                  </p>

                  {acaoAtual === "editar" ? (
                    <>
                      <p className="text-xl font-bold">
                        R$ {formatBRL(totalAprovadoEditavel)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatPercent(
                          calcPercentualDiferenca(
                            detalhe.valor_total_original,
                            totalAprovadoEditavel,
                          ),
                        )}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xl font-bold">
                        R${" "}
                        {formatBRL(
                          detalhe.valor_total_solicitado -
                            detalhe.valor_total_original,
                        )}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatPercent(
                          calcPercentualDiferenca(
                            detalhe.valor_total_original,
                            detalhe.valor_total_solicitado,
                          ),
                        )}
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border bg-background p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-muted-foreground" />
                    <p className="font-medium">Forma de pagamento</p>
                  </div>

                  <p className="text-sm text-muted-foreground">
                    {detalhe.pricing_summary?.forma_pagamento ||
                      detalhe.pagamento ||
                      detalhe.itens.find((item) => item.forma_pagamento)
                        ?.forma_pagamento ||
                      "-"}
                  </p>
                </div>

                <div
                  className={`rounded-lg border p-4 ${
                    detalhe.pricing_summary?.excede_limite
                      ? "border-red-300 bg-red-50 dark:bg-red-950/30"
                      : "bg-background"
                  }`}
                >
                  <div className="mb-3 flex items-center gap-2">
                    <ShieldAlert
                      className={`h-4 w-4 ${
                        detalhe.pricing_summary?.excede_limite
                          ? "text-red-600"
                          : "text-muted-foreground"
                      }`}
                    />
                    <p className="font-medium">Política comercial</p>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Desconto aplicado
                      </p>
                      <p className="font-semibold">
                        {formatPercentText(
                          detalhe.pricing_summary?.desconto_aplicado_percentual,
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatCurrencyText(
                          detalhe.pricing_summary?.desconto_aplicado_valor,
                        )}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">
                        Desconto máximo
                      </p>
                      <p className="font-semibold">
                        {formatPercentText(
                          detalhe.pricing_summary?.desconto_maximo_percentual,
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatCurrencyText(
                          detalhe.pricing_summary?.desconto_maximo_valor,
                        )}
                      </p>
                    </div>
                  </div>

                  {detalhe.pricing_summary?.excede_limite && (
                    <div className="mt-3 rounded-md border border-red-300 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-sm text-red-700 dark:text-red-400">
                      Desconto acima do padrão permitido.
                    </div>
                  )}
                </div>
              </div>

              {Array.isArray(detalhe.pricing_summary?.breakdown) &&
                detalhe.pricing_summary!.breakdown.length > 0 && (
                  <div className="rounded-lg border bg-background p-4">
                    <div className="mb-4 flex items-center gap-2">
                      <Info className="h-4 w-4 text-muted-foreground" />
                      <p className="font-medium">Composição do preço</p>
                    </div>

                    <div className="space-y-2">
                      {detalhe.pricing_summary!.breakdown.map((line, index) => (
                        <div
                          key={`${line.label}-${index}`}
                          className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                        >
                          <span className="text-muted-foreground">
                            {line.label}
                          </span>
                          <span
                            className={`font-medium ${getBreakdownLineClass(line.type)}`}
                          >
                            {line.type === "discount"
                              ? `- R$ ${formatBRL(Math.abs(toNumber(line.value)))}`
                              : line.type === "markup"
                                ? `+ R$ ${formatBRL(Math.abs(toNumber(line.value)))}`
                                : `R$ ${formatBRL(toNumber(line.value))}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-900 dark:text-amber-300">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4" />
                  <div>
                    Itens destacados sofreram alteração manual de preço e/ou
                    estão fora do padrão esperado.
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {itensEditaveis.map((item, index) => {
                  const diferencaItemValor =
                    item.total_solicitado - item.total_original;
                  const diferencaItemPercentual = calcPercentualDiferenca(
                    item.total_original,
                    item.total_solicitado,
                  );

                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-4 ${getBorderClass(item)}`}
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="flex-1 space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold">
                              Item {index + 1} — {item.descricao || "Produto"}
                            </p>

                            {item.alterado === 1 && (
                              <Badge
                                variant="outline"
                                className="border-amber-400 bg-amber-100 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300"
                              >
                                Alterado
                              </Badge>
                            )}

                            {item.excede_limite && (
                              <Badge
                                variant="outline"
                                className="border-red-400 bg-red-100 dark:bg-red-950/30 text-red-800 dark:text-red-400"
                              >
                                Fora do padrão
                              </Badge>
                            )}
                          </div>

                          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 text-sm">
                            <div className="rounded-md border bg-card p-3">
                              <p className="text-muted-foreground">
                                Quantidade
                              </p>
                              <p className="font-medium">{item.quantidade}</p>
                            </div>

                            <div className="rounded-md border bg-card p-3">
                              <div className="mb-1 flex items-center gap-1">
                                <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                                <p className="text-muted-foreground">
                                  Part number
                                </p>
                              </div>
                              <p className="font-medium">
                                {item.part_number || "-"}
                              </p>
                            </div>

                            <div className="rounded-md border bg-card p-3">
                              <p className="text-muted-foreground">
                                Preço original
                              </p>
                              <p className="font-medium">
                                R$ {formatBRL(item.preco_original)}
                              </p>
                            </div>

                            <div className="rounded-md border bg-card p-3">
                              <p className="text-muted-foreground">
                                Preço solicitado
                              </p>
                              <p
                                className={`font-medium ${
                                  item.alterado === 1 ? "text-amber-800" : ""
                                }`}
                              >
                                R$ {formatBRL(item.preco_solicitado)}
                              </p>
                            </div>

                            <div className="rounded-md border bg-card p-3">
                              <p className="text-muted-foreground">
                                Total original
                              </p>
                              <p className="font-medium">
                                R$ {formatBRL(item.total_original)}
                              </p>
                            </div>

                            <div className="rounded-md border bg-card p-3">
                              <p className="text-muted-foreground">
                                Total solicitado
                              </p>
                              <p
                                className={`font-medium ${
                                  item.alterado === 1 ? "text-amber-800" : ""
                                }`}
                              >
                                R$ {formatBRL(item.total_solicitado)}
                              </p>
                            </div>

                            <div className="rounded-md border bg-card p-3">
                              <div className="mb-1 flex items-center gap-1">
                                <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                                <p className="text-muted-foreground">
                                  Pagamento
                                </p>
                              </div>
                              <p className="font-medium">
                                {item.forma_pagamento ||
                                  detalhe.pagamento ||
                                  "-"}
                              </p>
                            </div>

                            <div className="rounded-md border bg-card p-3">
                              <div className="mb-1 flex items-center gap-1">
                                <BadgePercent className="h-3.5 w-3.5 text-muted-foreground" />
                                <p className="text-muted-foreground">
                                  Desconto aplicado
                                </p>
                              </div>
                              <p className="font-medium">
                                {formatPercentText(
                                  item.desconto_aplicado_percentual,
                                )}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatCurrencyText(
                                  item.desconto_aplicado_valor,
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="grid gap-3 md:grid-cols-2">
                            <div
                              className={`rounded-md border p-3 ${
                                item.excede_limite
                                  ? "border-red-300 bg-red-50 dark:bg-red-950/30"
                                  : "bg-card"
                              }`}
                            >
                              <p className="text-xs text-muted-foreground">
                                Desconto máximo permitido
                              </p>
                              <p className="font-semibold">
                                {formatPercentText(
                                  item.desconto_maximo_percentual,
                                )}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatCurrencyText(item.desconto_maximo_valor)}
                              </p>
                            </div>

                            <div className="rounded-md border bg-card p-3">
                              <p className="text-xs text-muted-foreground">
                                Impacto no item
                              </p>
                              <p className="font-semibold">
                                R$ {formatBRL(diferencaItemValor)}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatPercent(diferencaItemPercentual)}
                              </p>
                            </div>
                          </div>

                          {Array.isArray(item.breakdown) &&
                            item.breakdown.length > 0 && (
                              <div className="rounded-md border bg-card p-3">
                                <p className="mb-2 text-sm font-medium">
                                  Composição do preço do item
                                </p>

                                <div className="space-y-2">
                                  {item.breakdown.map((line, lineIndex) => (
                                    <div
                                      key={`${item.id}-line-${lineIndex}`}
                                      className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                                    >
                                      <span className="text-muted-foreground">
                                        {line.label}
                                      </span>
                                      <span
                                        className={`font-medium ${getBreakdownLineClass(
                                          line.type,
                                        )}`}
                                      >
                                        {line.type === "discount"
                                          ? `- R$ ${formatBRL(
                                              Math.abs(toNumber(line.value)),
                                            )}`
                                          : line.type === "markup"
                                            ? `+ R$ ${formatBRL(
                                                Math.abs(toNumber(line.value)),
                                              )}`
                                            : `R$ ${formatBRL(toNumber(line.value))}`}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                        </div>

                        {acaoAtual === "editar" ? (
                          <div className="w-full space-y-2 lg:w-64">
                            <p className="text-sm text-muted-foreground">
                              Novo valor unitário aprovado
                            </p>
                            <Input
                              value={String(item.preco_editavel).replace(
                                ".",
                                ",",
                              )}
                              onChange={(e) =>
                                atualizarPrecoItem(item.id, e.target.value)
                              }
                              placeholder="Ex.: 22000,00"
                            />
                            <p className="text-xs text-muted-foreground">
                              Total aprovado: R${" "}
                              {formatBRL(item.total_editavel)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Percentual aprovado:{" "}
                              {formatPercent(
                                calcPercentualDiferenca(
                                  item.total_original,
                                  item.total_editavel,
                                ),
                              )}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {acaoAtual === "rejeitar" && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Observação da rejeição</p>
                  <Textarea
                    placeholder="Ex.: valor fora da política comercial, margem insuficiente, etc."
                    value={observacaoRejeicao}
                    onChange={(e) => setObservacaoRejeicao(e.target.value)}
                  />
                </div>
              )}

              {renderFooter()}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Aprovacoes;
