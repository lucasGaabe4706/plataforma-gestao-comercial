import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Loader2,
  User,
  CreditCard,
  ShieldAlert,
  BadgePercent,
  Hash,
  AlertTriangle,
  Check,
  X,
  Pencil,
  FileText,
} from "lucide-react";

import apiFetch from "@/lib/apiFetch";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

type PriceBreakdownLine = {
  label: string;
  value: number;
  type?: "discount" | "markup" | "info" | "neutral";
};

type PricingDecisionRow = {
  ordem?: number;
  etapa: string;
  tipo?:
    | "base"
    | "faixa"
    | "fidelidade"
    | "campanha"
    | "pagamento"
    | "ie"
    | "limite"
    | "resultado"
    | "solicitado"
    | "outro";
  percentual?: number | null;
  valor: number;
  direcao?: "desconto" | "markup" | "neutro";
  aplicavel?: boolean;
  aplicado?: boolean;
  observacao?: string | null;
};

type ApprovalDetailItem = {
  id: number;
  id_aprovacao: number;
  id_item_proposta: number;
  id_produto: number;
  descricao: string;
  quantidade: number;
  part_number: string;
  imagem?: string | null;
  preco_original: number;
  preco_solicitado: number;
  preco_aprovado: number | null;
  total_original: number;
  total_solicitado: number;
  total_aprovado: number | null;
  alterado: number;

  desconto_aplicado_percentual?: number | null;
  desconto_aplicado_valor?: number | null;
  desconto_maximo_percentual?: number | null;
  desconto_maximo_valor?: number | null;
  menor_preco_aplicavel?: number | null;
  excede_limite?: boolean;
  forma_pagamento?: string | null;
  breakdown?: PriceBreakdownLine[];
  pricing_decision_table?: PricingDecisionRow[];
};

type ApprovalPricingSummary = {
  forma_pagamento: string | null;
  desconto_aplicado_percentual: number | null;
  desconto_maximo_percentual: number | null;
  desconto_aplicado_valor: number | null;
  desconto_maximo_valor: number | null;
  menor_preco_aplicavel?: number | null;
  excede_limite: boolean;
  breakdown: PriceBreakdownLine[];
};

type ClienteSummary = {
  nome_cliente: string | null;
  cpf_cnpj: string | null;
  card_code: string | null;
  card_name: string | null;
  fidelidade_percentual: number;
  fidelidade_origem: string;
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
  observacoes: string | null;
  criado_em: string;
  decidido_em: string | null;
  numero_proposta: string;
  nome_cliente: string;
  status_proposta: string;
  nome_vendedor: string;
  pagamento: string | null;
  itens: ApprovalDetailItem[];
  pricing_summary?: ApprovalPricingSummary | null;
  cliente_summary?: ClienteSummary | null;
};

type EditableApprovalItem = ApprovalDetailItem & {
  preco_editavel: number;
  total_editavel: number;
};

const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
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

const formatCurrency = (value?: number | null) => {
  if (value === null || value === undefined) return "-";

  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(toNumber(value));
};

const formatCurrencyInput = (value?: number | null) => {
  if (value === null || value === undefined) return "";

  return toNumber(value).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatPercent = (value?: number | null) => {
  if (value === null || value === undefined) return "-";

  return `${toNumber(value).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
};

const formatSignedPercent = (value?: number | null) => {
  if (value === null || value === undefined) return "-";

  const numeric = toNumber(value);
  const signal = numeric > 0 ? "+" : "";
  return `${signal}${numeric.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
};

const formatInteger = (value?: number | null) => {
  if (value === null || value === undefined) return "-";

  return Math.round(toNumber(value)).toLocaleString("pt-BR");
};

const formatSignedCurrency = (value?: number | null) => {
  if (value === null || value === undefined) return "-";

  const numeric = toNumber(value);
  const signal = numeric > 0 ? "+ " : numeric < 0 ? "- " : "";
  return `${signal}${formatCurrency(Math.abs(numeric))}`;
};

const formatDateTime = (value?: string | null) => {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("pt-BR");
};

const formatCpfCnpj = (value?: string | null) => {
  if (!value) return "-";

  const digits = String(value).replace(/\D/g, "");

  if (digits.length === 11) {
    return digits.replace(
      /^(\d{3})(\d{3})(\d{3})(\d{2})$/,
      "$1.$2.$3-$4"
    );
  }

  if (digits.length === 14) {
    return digits.replace(
      /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
      "$1.$2.$3/$4-$5"
    );
  }

  return value;
};

const formatPaymentLabel = (value?: string | null) => {
  if (!value) return "-";

  const normalized = String(value).trim().toLowerCase();

  const map: Record<string, string> = {
    pix: "PIX",
    pix_avista: "PIX à vista",
    boleto: "Boleto",
    boleto_avista: "Boleto à vista",
    cartao: "Cartão",
    cartao_credito: "Cartão de crédito",
    cartao_de_credito: "Cartão de crédito",
    transferencia: "Transferência",
    transferencia_bancaria: "Transferência bancária",
    bv: "BV",
  };

  if (map[normalized]) return map[normalized];

  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const calcPercentualDiferenca = (original: number, novo: number) => {
  const valorOriginal = toNumber(original);
  const valorNovo = toNumber(novo);

  if (valorOriginal === 0) return 0;

  return ((valorNovo - valorOriginal) / valorOriginal) * 100;
};

const getBreakdownLineClass = (type?: PriceBreakdownLine["type"]) => {
  if (type === "discount") return "text-emerald-700";
  if (type === "markup") return "text-amber-700";
  if (type === "info") return "text-blue-700";
  return "text-foreground";
};

const getDecisionRowValueClass = (row: PricingDecisionRow) => {
  if (row.tipo === "resultado") return "text-blue-900 font-bold";
  if (row.tipo === "solicitado") return "text-amber-900 font-bold";
  if (row.direcao === "desconto") return "text-emerald-700";
  if (row.direcao === "markup") return "text-amber-700";
  return "text-foreground";
};

const getBorderClass = (item: ApprovalDetailItem) => {
  if (item.excede_limite) return "border-red-300 bg-red-50";
  return item.alterado
    ? "border-amber-300 bg-amber-50"
    : "border-border bg-background";
};

const buildFallbackDecisionTable = (
  item: ApprovalDetailItem,
  detalhe: ApprovalDetail
): PricingDecisionRow[] => {
  const rows: PricingDecisionRow[] = [];

  rows.push({
    ordem: 1,
    etapa: "Preço base da Price Engine",
    tipo: "base",
    percentual: null,
    valor: item.preco_original,
    direcao: "neutro",
    aplicavel: true,
    aplicado: true,
    observacao: "Preço inicial do item",
  });

  const fidelidadePercentual =
    detalhe.cliente_summary?.fidelidade_percentual ?? null;

  rows.push({
    ordem: 2,
    etapa: "Fidelidade do cliente",
    tipo: "fidelidade",
    percentual: fidelidadePercentual,
    valor: 0,
    direcao: "desconto",
    aplicavel: Boolean(fidelidadePercentual && fidelidadePercentual > 0),
    aplicado: Boolean(fidelidadePercentual && fidelidadePercentual > 0),
    observacao:
      detalhe.cliente_summary?.fidelidade_origem === "override"
        ? "Valor ajustado manualmente"
        : detalhe.cliente_summary?.fidelidade_origem === "padrao"
        ? "Regra automática do sistema"
        : "Sem fidelidade aplicada",
  });

  rows.push({
    ordem: 3,
    etapa: "Forma de pagamento",
    tipo: "pagamento",
    percentual: null,
    valor: 0,
    direcao: "desconto",
    aplicavel: Boolean(item.forma_pagamento || detalhe.pagamento),
    aplicado: Boolean(item.forma_pagamento || detalhe.pagamento),
    observacao: formatPaymentLabel(item.forma_pagamento || detalhe.pagamento),
  });

  rows.push({
    ordem: 4,
    etapa: "Limite comercial final",
    tipo: "limite",
    percentual: item.desconto_maximo_percentual ?? null,
    valor: item.desconto_maximo_valor ?? 0,
    direcao: "desconto",
    aplicavel: item.desconto_maximo_percentual !== null,
    aplicado: item.desconto_maximo_percentual !== null,
    observacao: "Teto máximo permitido",
  });

  rows.push({
    ordem: 5,
    etapa: "Menor preço aplicável",
    tipo: "resultado",
    percentual: null,
    valor:
      item.menor_preco_aplicavel ??
      (toNumber(item.preco_original) - toNumber(item.desconto_maximo_valor)),
    direcao: "neutro",
    aplicavel: true,
    aplicado: true,
    observacao: "Menor preço permitido pela política",
  });

  rows.push({
    ordem: 6,
    etapa: "Preço solicitado pelo vendedor",
    tipo: "solicitado",
    percentual: null,
    valor: item.preco_solicitado,
    direcao: "neutro",
    aplicavel: true,
    aplicado: true,
    observacao: item.excede_limite
      ? "Fora da política"
      : "Dentro da política",
  });

  return rows;
};

const formatDecisionValue = (row: PricingDecisionRow) => {
  if (row.tipo === "base" || row.tipo === "resultado" || row.tipo === "solicitado") {
    return formatCurrency(row.valor);
  }

  if (row.direcao === "desconto") {
    return `- ${formatCurrency(Math.abs(toNumber(row.valor)))}`;
  }

  if (row.direcao === "markup") {
    return `+ ${formatCurrency(Math.abs(toNumber(row.valor)))}`;
  }

  return formatCurrency(row.valor);
};

export default function AprovacaoDetalhe() {
  const navigate = useNavigate();
  const { id_proposta } = useParams();

  const [detalhe, setDetalhe] = useState<ApprovalDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvandoAcao, setSalvandoAcao] = useState(false);

  const [acaoAtual, setAcaoAtual] = useState<"visualizar" | "rejeitar" | "editar">(
    "visualizar"
  );
  const [observacaoRejeicao, setObservacaoRejeicao] = useState("");
  const [itensEditaveis, setItensEditaveis] = useState<EditableApprovalItem[]>([]);

  async function fetchDetalhe() {
    if (!id_proposta) return;

    try {
      setLoading(true);

      const payload = await apiFetch(`/api/propostas/aprovacoes/${id_proposta}`);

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
              ...item,
              part_number: String(item.part_number || "-"),
              preco_editavel: precoEditavel,
              total_editavel: totalEditavel,
            };
          })
        : [];

      setDetalhe({
        ...payload,
        itens,
      });

      setItensEditaveis(itens);
    } catch (error) {
      console.error("Erro ao carregar detalhe da aprovação:", error);
      toast.error("Não foi possível carregar a análise da proposta.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDetalhe();
  }, [id_proposta]);

  const totalAprovadoEditavel = useMemo(() => {
    return itensEditaveis.reduce(
      (sum, item) => sum + toNumber(item.total_editavel),
      0
    );
  }, [itensEditaveis]);

  function atualizarPrecoItem(idItem: number, value: string) {
    const novoPreco = parseInputNumber(value);

    setItensEditaveis((prev) =>
      prev.map((item) => {
        if (item.id !== idItem) return item;

        return {
          ...item,
          preco_editavel: novoPreco,
          total_editavel: novoPreco * toNumber(item.quantidade),
        };
      })
    );
  }

  async function aceitarProposta() {
    if (!id_proposta) return;

    try {
      setSalvandoAcao(true);

      await apiFetch(`/api/propostas/aprovacoes/${id_proposta}/aceitar`, {
        method: "PUT",
      });

      toast.success("Proposta aprovada com sucesso.");
      navigate("/comercial/gestao/aprovacoes");
    } catch (error) {
      console.error("Erro ao aceitar proposta:", error);
      toast.error("Não foi possível aprovar a proposta.");
    } finally {
      setSalvandoAcao(false);
    }
  }

  async function rejeitarProposta() {
    if (!id_proposta) return;

    try {
      setSalvandoAcao(true);

      await apiFetch(`/api/propostas/aprovacoes/${id_proposta}/rejeitar`, {
        method: "PUT",
        body: JSON.stringify({
          observacao: observacaoRejeicao,
        }),
      });

      toast.success("Proposta rejeitada com sucesso.");
      navigate("/comercial/gestao/aprovacoes");
    } catch (error) {
      console.error("Erro ao rejeitar proposta:", error);
      toast.error("Não foi possível rejeitar a proposta.");
    } finally {
      setSalvandoAcao(false);
    }
  }

  async function editarProposta() {
    if (!id_proposta) return;

    try {
      setSalvandoAcao(true);

      await apiFetch(`/api/propostas/aprovacoes/${id_proposta}/editar`, {
        method: "PUT",
        body: JSON.stringify({
          valorTotalAprovado: totalAprovadoEditavel,
          itens: itensEditaveis.map((item) => ({
            id: item.id,
            precoAprovado: item.preco_editavel,
            totalAprovado: item.total_editavel,
          })),
        }),
      });

      toast.success(
        "Proposta ajustada com sucesso. O vendedor deverá gerar o novo PDF no dashboard."
      );
      navigate("/comercial/gestao/aprovacoes");
    } catch (error) {
      console.error("Erro ao editar proposta:", error);
      toast.error("Não foi possível salvar a edição.");
    } finally {
      setSalvandoAcao(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Carregando análise...
      </div>
    );
  }

  if (!detalhe) {
    return (
      <div className="space-y-4 p-6">
        <Button variant="outline" onClick={() => navigate("/comercial/gestao/aprovacoes")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Voltar
        </Button>

        <div className="text-muted-foreground">
          Não foi possível carregar os dados da proposta.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <Button variant="outline" onClick={() => navigate("/comercial/gestao/aprovacoes")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Voltar para aprovações
          </Button>

          <div>
            <h1 className="text-3xl font-bold">
              Análise da proposta {detalhe.numero_proposta}
            </h1>
            <p className="text-muted-foreground">
              Avaliação detalhada para aprovação de diretoria
            </p>
          </div>
        </div>

        <Badge
          variant="outline"
          className="w-fit border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300"
        >
          Em aprovação
        </Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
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
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Vendedor</p>
            </div>
            <p className="font-semibold">{detalhe.nome_vendedor}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 pt-6">
            <p className="text-sm text-muted-foreground">Cliente (SAP)</p>

            <p className="font-semibold">
              {detalhe.cliente_summary?.card_name || detalhe.nome_cliente || "-"}
            </p>

            <p className="text-xs text-muted-foreground">
              {detalhe.cliente_summary?.card_code
                ? `Código: ${detalhe.cliente_summary.card_code}`
                : "Sem vínculo SAP"}
            </p>

            {detalhe.cliente_summary?.cpf_cnpj && (
              <p className="text-xs text-muted-foreground">
                CNPJ/CPF: {formatCpfCnpj(detalhe.cliente_summary.cpf_cnpj)}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 pt-6">
            <p className="text-sm text-muted-foreground">Fidelidade</p>

            <p className="text-xl font-bold">
              {formatPercent(detalhe.cliente_summary?.fidelidade_percentual)}
            </p>

            <p className="text-xs text-muted-foreground">
              {detalhe.cliente_summary?.fidelidade_origem === "override"
                ? "Valor ajustado manualmente"
                : detalhe.cliente_summary?.fidelidade_origem === "padrao"
                ? "Regra automática do sistema"
                : "Sem fidelidade aplicada"}
            </p>
          </CardContent>
        </Card>
      </div>

      {detalhe.observacoes && (
        <Card>
          <CardContent className="space-y-2 pt-6">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Observações da proposta</p>
            </div>
            <p className="whitespace-pre-wrap text-sm">{detalhe.observacoes}</p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-md border p-4">
          <p className="text-sm text-muted-foreground">Total da proposta</p>
          <p className="text-xl font-bold">
            {formatCurrency(detalhe.valor_total_original)}
          </p>
        </div>

        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4">
          <p className="text-sm text-amber-800">Total solicitado pelo vendedor</p>
          <p className="text-xl font-bold text-amber-900">
            {formatCurrency(detalhe.valor_total_solicitado)}
          </p>
        </div>

        <div className="rounded-md border border-primary/30 bg-primary/5 p-4">
          <p className="text-sm text-muted-foreground">
            {acaoAtual === "editar" ? "Total aprovado" : "Diferença solicitada"}
          </p>

          {acaoAtual === "editar" ? (
            <>
              <p className="text-xl font-bold">
                {formatCurrency(totalAprovadoEditavel)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatSignedPercent(
                  calcPercentualDiferenca(
                    detalhe.valor_total_original,
                    totalAprovadoEditavel
                  )
                )}
              </p>
            </>
          ) : (
            <>
              <p className="text-xl font-bold">
                {formatSignedCurrency(
                  detalhe.valor_total_solicitado - detalhe.valor_total_original
                )}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatSignedPercent(
                  calcPercentualDiferenca(
                    detalhe.valor_total_original,
                    detalhe.valor_total_solicitado
                  )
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
            {formatPaymentLabel(
              detalhe.pricing_summary?.forma_pagamento || detalhe.pagamento
            )}
          </p>
        </div>

        <div
          className={`rounded-lg border p-4 ${
            detalhe.pricing_summary?.excede_limite
              ? "border-red-300 bg-red-50"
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
            <p className="font-medium">Política comercial consolidada</p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center gap-1">
                <BadgePercent className="h-3.5 w-3.5 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">Desconto aplicado</p>
              </div>
              <p className="font-semibold">
                {formatPercent(
                  detalhe.pricing_summary?.desconto_aplicado_percentual
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(
                  detalhe.pricing_summary?.desconto_aplicado_valor
                )}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted-foreground">Desconto máximo</p>
              <p className="font-semibold">
                {formatPercent(
                  detalhe.pricing_summary?.desconto_maximo_percentual
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(
                  detalhe.pricing_summary?.desconto_maximo_valor
                )}
              </p>
            </div>
          </div>

          {"menor_preco_aplicavel" in (detalhe.pricing_summary || {}) && (
            <div className="mt-3 rounded-md border bg-muted/30 px-3 py-2">
              <p className="text-xs text-muted-foreground">
                Menor preço aplicável
              </p>
              <p className="font-semibold">
                {formatCurrency(detalhe.pricing_summary?.menor_preco_aplicavel)}
              </p>
            </div>
          )}

          {detalhe.pricing_summary?.excede_limite && (
            <div className="mt-3 rounded-md border border-red-300 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-sm text-red-700 dark:text-red-400">
              Desconto acima do padrão permitido.
            </div>
          )}
        </div>
      </div>

      {Array.isArray(detalhe.pricing_summary?.breakdown) &&
        detalhe.pricing_summary.breakdown.length > 0 && (
          <div className="rounded-lg border bg-background p-4">
            <p className="mb-4 font-medium">Composição consolidada do preço</p>

            <div className="space-y-2">
              {detalhe.pricing_summary.breakdown.map((line, index) => (
                <div
                  key={`${line.label}-${index}`}
                  className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                >
                  <span className="text-muted-foreground">{line.label}</span>
                  <span className={`font-medium ${getBreakdownLineClass(line.type)}`}>
                    {line.type === "discount"
                      ? `- ${formatCurrency(Math.abs(toNumber(line.value)))}`
                      : line.type === "markup"
                      ? `+ ${formatCurrency(Math.abs(toNumber(line.value)))}`
                      : line.type === "info"
                      ? formatInteger(line.value)
                      : formatCurrency(line.value)}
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
            Itens destacados sofreram alteração manual de preço e/ou estão fora do padrão esperado.
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {itensEditaveis.map((item, index) => {
          const diferencaItemValor = item.total_solicitado - item.total_original;
          const diferencaItemPercentual = calcPercentualDiferenca(
            item.total_original,
            item.total_solicitado
          );

          const pricingDecisionTable =
            Array.isArray(item.pricing_decision_table) &&
            item.pricing_decision_table.length > 0
              ? item.pricing_decision_table
              : buildFallbackDecisionTable(item, detalhe);

          return (
            <div
              key={item.id}
              className={`rounded-lg border p-4 ${getBorderClass(item)}`}
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex-1 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                      Item {index + 1} — {item.descricao || "Produto"}
                    </p>

                    {item.alterado === 1 && (
                      <Badge
                        variant="outline"
                        className="border-amber-400 bg-amber-100 text-amber-900"
                      >
                        Alterado
                      </Badge>
                    )}

                    {item.excede_limite && (
                      <Badge
                        variant="outline"
                        className="border-red-400 bg-red-100 text-red-800"
                      >
                        Fora da política
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-3 text-sm">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      <div className="rounded-md border bg-card p-3">
                        <p className="text-muted-foreground">Quantidade</p>
                        <p className="font-medium">
                          {formatInteger(item.quantidade)}
                        </p>
                      </div>

                      <div className="rounded-md border bg-card p-3">
                        <div className="mb-1 flex items-center gap-1">
                          <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                          <p className="text-muted-foreground">Part number</p>
                        </div>
                        <p className="font-medium">{item.part_number || "-"}</p>
                      </div>

                      <div className="rounded-md border bg-card p-3">
                        <p className="text-muted-foreground">Pagamento</p>
                        <p className="font-medium">
                          {formatPaymentLabel(
                            item.forma_pagamento || detalhe.pagamento
                          )}
                        </p>
                      </div>

                      <div className="rounded-md border bg-card p-3">
                        <p className="text-muted-foreground">Desconto aplicado</p>
                        <p className="font-medium">
                          {formatPercent(item.desconto_aplicado_percentual)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatCurrency(item.desconto_aplicado_valor)}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-md border border-blue-200 bg-blue-50 dark:bg-blue-950/30 p-3">
                        <p className="text-xs text-blue-700">
                          Preço da Price Engine
                        </p>
                        <p className="text-lg font-bold text-blue-900">
                          {formatCurrency(item.preco_original)}
                        </p>
                      </div>

                      <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3">
                        <p className="text-xs text-amber-800">
                          Preço solicitado pelo vendedor
                        </p>
                        <p
                          className={`text-lg font-bold ${
                            item.alterado === 1 ? "text-amber-900" : ""
                          }`}
                        >
                          {formatCurrency(item.preco_solicitado)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div
                      className={`rounded-md border p-3 ${
                        item.excede_limite
                          ? "border-red-300 bg-red-50"
                          : "bg-card"
                      }`}
                    >
                      <p className="text-xs text-muted-foreground">
                        Impacto no item
                      </p>
                      <p className="font-semibold">
                        {formatSignedCurrency(diferencaItemValor)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatSignedPercent(diferencaItemPercentual)}
                      </p>
                    </div>

                    <div className="rounded-md border bg-card p-3">
                      <p className="text-xs text-muted-foreground">
                        Menor preço aplicável
                      </p>
                      <p className="font-semibold">
                        {formatCurrency(
                          item.menor_preco_aplicavel ??
                            (toNumber(item.preco_original) -
                              toNumber(item.desconto_maximo_valor))
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Limite da política comercial
                      </p>
                    </div>
                  </div>

                  <div className="rounded-md border bg-card p-3">
                    <p className="mb-3 text-sm font-medium">
                      Memória de cálculo comercial do item
                    </p>

                    <div className="overflow-hidden rounded-md border">
                      <div className="grid grid-cols-12 border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                        <div className="col-span-4 px-3 py-2">Etapa</div>
                        <div className="col-span-2 px-3 py-2">% </div>
                        <div className="col-span-3 px-3 py-2">Valor</div>
                        <div className="col-span-3 px-3 py-2">Observação</div>
                      </div>

                      {pricingDecisionTable.map((row, rowIndex) => (
                        <div
                          key={`${item.id}-decision-${rowIndex}`}
                          className={`grid grid-cols-12 border-b last:border-b-0 text-sm ${
                            row.tipo === "resultado"
                              ? "bg-blue-50 dark:bg-blue-950/30"
                              : row.tipo === "solicitado"
                              ? "bg-amber-50 dark:bg-amber-950/30"
                              : ""
                          }`}
                        >
                          <div className="col-span-4 px-3 py-2">
                            <p className="font-medium">{row.etapa}</p>
                          </div>

                          <div className="col-span-2 px-3 py-2 text-muted-foreground">
                            {formatPercent(row.percentual)}
                          </div>

                          <div className="col-span-3 px-3 py-2">
                            <p className={getDecisionRowValueClass(row)}>
                              {formatDecisionValue(row)}
                            </p>
                          </div>

                          <div className="col-span-3 px-3 py-2 text-muted-foreground">
                            {row.observacao || "-"}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {Array.isArray(item.breakdown) && item.breakdown.length > 0 && (
                    <div className="rounded-md border bg-card p-3">
                      <p className="mb-2 text-sm font-medium">
                        Composição técnica do preço do item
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
                                line.type
                              )}`}
                            >
                              {line.type === "discount"
                                ? `- ${formatCurrency(Math.abs(toNumber(line.value)))}`
                                : line.type === "markup"
                                ? `+ ${formatCurrency(Math.abs(toNumber(line.value)))}`
                                : line.type === "info"
                                ? formatInteger(line.value)
                                : formatCurrency(line.value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {acaoAtual === "editar" && (
                  <div className="w-full space-y-2 lg:w-64">
                    <p className="text-sm text-muted-foreground">
                      Novo valor unitário aprovado
                    </p>
                    <Input
                      value={formatCurrencyInput(item.preco_editavel)}
                      onChange={(e) => atualizarPrecoItem(item.id, e.target.value)}
                      placeholder="Ex.: 22.000,00"
                    />
                    <p className="text-xs text-muted-foreground">
                      Total aprovado: {formatCurrency(item.total_editavel)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Percentual aprovado:{" "}
                      {formatSignedPercent(
                        calcPercentualDiferenca(
                          item.total_original,
                          item.total_editavel
                        )
                      )}
                    </p>
                  </div>
                )}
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

      <Separator />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setAcaoAtual("editar")}>
            <Pencil className="mr-2 h-4 w-4" />
            Editar
          </Button>

          <Button variant="destructive" onClick={() => setAcaoAtual("rejeitar")}>
            <X className="mr-2 h-4 w-4" />
            Rejeitar
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {acaoAtual === "editar" && (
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
          )}

          {acaoAtual === "rejeitar" && (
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
          )}

          {acaoAtual === "visualizar" && (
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
          )}
        </div>
      </div>
    </div>
  );
}