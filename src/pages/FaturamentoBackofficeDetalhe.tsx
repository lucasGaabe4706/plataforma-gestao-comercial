// src/pages/FaturamentoBackofficeDetalhe.tsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import apiFetch from "@/lib/apiFetch";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  FileText,
  MapPin,
  RefreshCcw,
  Send,
  Truck,
  User,
  XCircle,
} from "lucide-react";

type PedidoStatus =
  | "pendente_validacao"
  | "aprovado"
  | "reprovado"
  | "enviado_sap"
  | "erro_sap";

type EntregaForma =
  | "retira_escritorio"
  | "cliente_retira_armazem"
  | "transportadora_retira_armazem";

type PNStatus = "unknown" | "found" | "not_found";

type SalesPersonOption = {
  value: string;
  label: string;
};

type PNBlock = {
  status?: PNStatus;
  cardCode?: string;
  paymentMethods?: Array<{ code: string; desc: string; isDefault?: boolean }>;
};

type PessoaDocumento = {
  nome?: string;
  documento?: string;
};

type PedidoDetalhe = {
  id: number;
  id_proposta: number;
  vendedor_nome?: string;
  vendedor_foto?: string | null;
  cliente: string;
  cnpj?: string;
  modalidade?: "pronta_entrega" | "entrega_futura" | string;
  total: number;
  created_at: string;
  status: PedidoStatus;
  triangular?: boolean;

  pagamento?: string;
  frete_pagador?: "cliente" | "lscompany" | string;

  contato: { nome: string; email: string; telefone: string };
  financeiro: { email: string; telefone: string };

  observacoes?: string;
  observacoes_editadas?: boolean;
  observacoes_alerta_backoffice?: string;

  comprador?: PessoaDocumento;
  recebedor?: PessoaDocumento | null;

  entrega: {
    forma: EntregaForma;
    transportadora_nome?: string;
    transportadora_cnpj?: string;
  };

  endereco_cadastro?: {
    cep?: string;
    logradouro?: string;
    numero?: string;
    complemento?: string;
    bairro?: string;
    cidade?: string;
    uf?: string;
  };

  endereco_entrega?: {
    nome?: string;
    cep?: string;
    logradouro?: string;
    numero?: string;
    complemento?: string;
    bairro?: string;
    cidade?: string;
    uf?: string;
  };

  itens: Array<{
    partNumber?: string;
    nome?: string;
    descricao?: string;
    qtd: number;
    unit: number;
    total: number;
  }>;

  pn?: {
    status?: PNStatus;
    cardCode?: string;
    paymentMethods?: Array<{ code: string; desc: string; isDefault?: boolean }>;
    triangular?: boolean;
    comprador?: PNBlock;
    recebedor?: PNBlock | null;
  };

  proposta_pdf_path?: string | null;

  sap?: {
    docEntry?: string;
    mensagem?: string;
    last_try_at?: string;
  };
};

const statusUI: Record<
  PedidoStatus,
  {
    label: string;
    variant: "default" | "secondary" | "destructive" | "outline";
  }
> = {
  pendente_validacao: { label: "Pendente", variant: "secondary" },
  aprovado: { label: "Aprovado", variant: "default" },
  reprovado: { label: "Reprovado", variant: "destructive" },
  enviado_sap: { label: "Enviado SAP", variant: "outline" },
  erro_sap: { label: "Erro SAP", variant: "destructive" },
};

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(v) ? v : 0,
  );

const formatDateTimeBR = (iso?: string) => {
  const d = new Date(String(iso || ""));
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR");
};

const getFotoVendedorUrl = (foto?: string | null) => {
  if (!foto) return null;

  if (foto.startsWith("http")) return foto;
  if (foto.startsWith("/uploads")) return `/api${foto}`;

  return `/api/uploads/${foto}`;
};

const labelModalidade = (m?: string) => {
  if (!m) return "—";
  if (m === "entrega_futura") return "Entrega futura";
  if (m === "pronta_entrega") return "Pronta entrega";
  return String(m).replace(/_/g, " ");
};

const entregaLabel = (f?: EntregaForma) => {
  if (!f) return "—";
  if (f === "retira_escritorio") return "Retira no escritório";
  if (f === "cliente_retira_armazem") return "Cliente retira no armazém";
  if (f === "transportadora_retira_armazem") {
    return "Transportadora retira no armazém";
  }
  return "—";
};

const formatEndereco = (end?: {
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
}) => {
  if (!end) return "—";

  const parts = [
    end.logradouro,
    end.numero ? `nº ${end.numero}` : "",
    end.complemento ? `${end.complemento}` : "",
    end.bairro,
    end.cidade && end.uf
      ? `${end.cidade}/${end.uf}`
      : end.cidade || end.uf || "",
    end.cep ? `CEP ${end.cep}` : "",
  ].filter(Boolean);

  return parts.length ? parts.join(" • ") : "—";
};

const GROUPNUM_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "-1", label: "À vista" },
  { value: "-2", label: "30 dias" },
  { value: "1", label: "À vista, 30 e 60 dias" },
  { value: "2", label: "30, 60 e 90 dias" },
  { value: "3", label: "30 e 60 dias" },
  { value: "7", label: "12x 30 a 360 dias" },
  { value: "6", label: "30, 80 e 150 dias" },
  { value: "19", label: "08x 0 a 210 dias" },
  { value: "20", label: "13x 30 a 390 dias" },
  { value: "8", label: "À vista e 30 dias" },
  { value: "10", label: "À vista e 15 dias" },
  { value: "11", label: "10x 30 a 300 dias" },
  { value: "15", label: "15 dias" },
];

function renderPnBadge(status?: PNStatus) {
  if (status === "found") return <Badge variant="default">PN encontrado</Badge>;
  if (status === "not_found")
    return <Badge variant="destructive">PN não encontrado</Badge>;
  return <Badge variant="secondary">PN não verificado</Badge>;
}

export default function FaturamentoBackofficeDetalhe() {
  const { idPedido } = useParams<{ idPedido: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [pedido, setPedido] = useState<PedidoDetalhe | null>(null);

  const [acaoLoading, setAcaoLoading] = useState<
    null | "reprovar" | "enviar_sap"
  >(null);
  const [motivoReprovacao, setMotivoReprovacao] = useState("");

  const [groupNum, setGroupNum] = useState<string>("");
  const [docDueDate, setDocDueDate] = useState<string>("");
  const [salesPersons, setSalesPersons] = useState<SalesPersonOption[]>([]);
  const [salesPersonsLoading, setSalesPersonsLoading] = useState(false);
  const [salesPersonCode, setSalesPersonCode] = useState<string>("");

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [refreshPNLoading, setRefreshPNLoading] = useState(false);

  const carregarSalesPersons = async () => {
    try {
      setSalesPersonsLoading(true);

      const data = await apiFetch("/api/sap/salespersons");

      const options = Array.isArray(data)
        ? data
            .map((item: any) => ({
              value: String(item?.value ?? item?.code ?? "").trim(),
              label: String(item?.label ?? item?.name ?? "").trim(),
            }))
            .filter((item) => item.value && item.label)
        : [];

      setSalesPersons(options);

      setSalesPersonCode((prev) => {
        if (prev && options.some((sp) => sp.value === prev)) return prev;
        return options[0]?.value ?? "";
      });
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível carregar os vendedores do SAP.");
      setSalesPersons([]);
      setSalesPersonCode("");
    } finally {
      setSalesPersonsLoading(false);
    }
  };

  const carregar = async () => {
    setLoading(true);

    if (!idPedido) {
      setPedido(null);
      setLoading(false);
      return;
    }

    try {
      const data = await apiFetch(`/api/faturamento/pedidos/${idPedido}`);
      setPedido(data as PedidoDetalhe);
    } catch (e: any) {
      console.error(e);
      toast.error("Não foi possível carregar o pedido.");
      setPedido(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregar();
    carregarSalesPersons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idPedido]);

  const triangular = !!pedido?.triangular;

  const pnComprador = pedido?.pn?.comprador;
  const pnRecebedor = triangular ? pedido?.pn?.recebedor : null;

  const pnCompradorStatus = (pnComprador?.status ?? "unknown") as PNStatus;
  const pnRecebedorStatus = (pnRecebedor?.status ?? "unknown") as PNStatus;

  const compradorOk = pnCompradorStatus === "found" && !!pnComprador?.cardCode;
  const recebedorOk =
    !triangular || (pnRecebedorStatus === "found" && !!pnRecebedor?.cardCode);

  const precisaAtualizarPn = useMemo(() => {
    if (!pedido) return false;
    if (!triangular) return !compradorOk;
    return !compradorOk || !recebedorOk;
  }, [pedido, triangular, compradorOk, recebedorOk]);

  const refreshPN = async () => {
    try {
      setRefreshPNLoading(true);
      toast.message("Atualizando clientes do SAP...");

      await apiFetch(`/api/sap/sync/clientes`, {
        method: "POST",
        body: JSON.stringify({
          pageSize: 200,
          concurrency: 8,
        }),
      });

      toast.success("Sync concluído. Recarregando pedido...");
      await carregar();
    } catch (e) {
      console.error(e);
      toast.error("Falha ao atualizar clientes do SAP.");
    } finally {
      setRefreshPNLoading(false);
    }
  };

  const reprovar = async () => {
    if (!pedido) return;

    if (motivoReprovacao.trim().length < 5) {
      toast.error("Informe um motivo de reprovação (mín. 5 caracteres).");
      return;
    }

    setAcaoLoading("reprovar");

    try {
      await apiFetch(`/api/faturamento/pedidos/${pedido.id}/reprovar`, {
        method: "POST",
        body: JSON.stringify({ motivo: motivoReprovacao.trim() }),
      });

      setPedido((p) => (p ? { ...p, status: "reprovado" } : p));
      toast.success("Pedido reprovado.");
    } catch (e) {
      toast.error("Falha ao reprovar.");
    } finally {
      setAcaoLoading(null);
    }
  };

  const enviarSAP = async () => {
    if (!pedido) return;

    if (!compradorOk && !triangular) {
      toast.error(
        "PN do comprador não encontrado no cache. Atualize do SAP e tente novamente.",
      );
      return;
    }

    if (triangular) {
      if (!compradorOk && !recebedorOk) {
        toast.error(
          "PN do comprador e do recebedor não encontrados no cache. Atualize do SAP e tente novamente.",
        );
        return;
      }

      if (!compradorOk) {
        toast.error(
          "PN do comprador não encontrado no cache. Atualize do SAP e tente novamente.",
        );
        return;
      }

      if (!recebedorOk) {
        toast.error(
          "PN do recebedor não encontrado no cache. Atualize do SAP e tente novamente.",
        );
        return;
      }
    }

    if (!groupNum) {
      toast.error("Selecione a condição de pagamento antes de enviar.");
      return;
    }

    if (!docDueDate) {
      toast.error("Informe a data de entrega antes de enviar.");
      return;
    }

    setAcaoLoading("enviar_sap");

    try {
      const res = await apiFetch(
        `/api/faturamento/pedidos/${pedido.id}/enviar-sap`,
        {
          method: "POST",
          body: JSON.stringify({
            groupNum: Number(groupNum),
            docDueDate,
            salesPersonCode: salesPersonCode ? Number(salesPersonCode) : null,
          }),
        },
      );

      setPedido((p) =>
        p
          ? {
              ...p,
              status: "enviado_sap",
              sap: {
                docEntry: String(res?.docEntry ?? ""),
                mensagem: String(res?.mensagem ?? ""),
                last_try_at: new Date().toISOString(),
              },
            }
          : p,
      );

      toast.success(
        triangular
          ? "Pedidos triangulares enviados ao SAP com sucesso!"
          : "Enviado ao SAP com sucesso!",
      );
      setConfirmOpen(false);
    } catch (e: any) {
      console.error(e);
      toast.error(
        "Falha ao enviar ao SAP. Verifique as condições e tente novamente.",
      );
    } finally {
      setAcaoLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Header showUser />
        <main className="flex-1 container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle>Carregando pedido…</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground">
                Aguarde um instante.
              </CardContent>
            </Card>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!pedido) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Header showUser />
        <main className="flex-1 container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle>Pedido não encontrado</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground">
                  Não conseguimos carregar os dados desse pedido.
                </p>
                <Button variant="outline" onClick={() => navigate(-1)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Voltar
                </Button>
              </CardContent>
            </Card>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const selectedGroupNumLabel =
    GROUPNUM_OPTIONS.find((x) => x.value === groupNum)?.label ?? "";

  const selectedSalesPersonLabel =
    salesPersons.find((x) => x.value === salesPersonCode)?.label ?? "";

  const canConfirmSend =
    acaoLoading !== "enviar_sap" &&
    !!groupNum &&
    !!docDueDate &&
    compradorOk &&
    recebedorOk;

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header showUser />

      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
  {getFotoVendedorUrl(pedido.vendedor_foto) ? (
    <img
      src={getFotoVendedorUrl(pedido.vendedor_foto)!}
      alt={pedido.vendedor_nome || "Vendedor"}
      className="h-14 w-14 rounded-full object-cover border"
    />
  ) : (
    <div className="h-14 w-14 rounded-full border bg-muted flex items-center justify-center text-lg font-semibold">
      {(pedido.vendedor_nome || "?").charAt(0).toUpperCase()}
    </div>
  )}

  <div className="space-y-1">
    <h1 className="text-3xl font-bold flex items-center gap-2">
      <FileText className="h-7 w-7" />
      Pedido #{pedido.id}
    </h1>

    <div className="flex items-center gap-3 flex-wrap">
      <p className="text-muted-foreground">
        Proposta #{pedido.id_proposta} • {labelModalidade(pedido.modalidade)}
      </p>
      {pedido.proposta_pdf_path ? (
        <a
          href={`/api${pedido.proposta_pdf_path}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
        >
          <FileText className="h-3.5 w-3.5" />
          Ver PDF da proposta
        </a>
      ) : (
        <span className="text-xs text-muted-foreground">PDF não disponível</span>
      )}
    </div>

    <p className="text-sm text-muted-foreground">
      Vendedor:{" "}
      <span className="font-medium text-foreground">
        {pedido.vendedor_nome || "—"}
      </span>
    </p>
  </div>
</div>

            <div className="flex gap-2 flex-wrap items-center">
              <Button
                variant="outline"
                onClick={() => navigate("/backoffice/faturamento")}
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar para lista
              </Button>

              <Badge variant={statusUI[pedido.status].variant}>
                {statusUI[pedido.status].label}
              </Badge>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Resumo</CardTitle>
                  <CardDescription>Resumo rápido</CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 text-sm">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="font-extrabold">Cliente</p>
                      <p className="font-medium">
                        Razão Social:{" "}
                        <span className="text-muted-foreground">
                          {pedido.cliente}
                        </span>
                      </p>
                      <p className="font-medium">
                        CNPJ:{" "}
                        <span className="text-muted-foreground">
                          {pedido.cnpj ?? "—"}
                        </span>
                      </p>
                      <p className="font-medium">
                        Criado em:{" "}
                        <span className="text-muted-foreground">
                          {formatDateTimeBR(pedido.created_at)}
                        </span>
                      </p>
                    </div>

                    <div>
                      <p className="font-medium">Pagamento</p>
                      <p className="text-xs text-muted-foreground">
                        {pedido.pagamento ?? "—"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-3">
                        Total
                      </p>
                      <p className="text-2xl font-bold">
                        {formatBRL(pedido.total)}
                      </p>
                    </div>
                  </div>

                  {triangular && (
                    <>
                      <Separator />
                      <div className="rounded-md border border-amber-300/50 bg-amber-50 dark:bg-amber-950/20 p-3">
                        <p className="font-medium flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4" />
                          Operação triangular
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Este envio exige validação de dois parceiros de
                          negócios e gerará dois pedidos de venda no SAP.
                        </p>
                      </div>
                    </>
                  )}

                  <Separator />

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Comprador</p>
                      <p className="font-medium mt-1">
                        {pedido.comprador?.nome || pedido.cliente || "—"}
                      </p>
                      <p className="text-muted-foreground">
                        Documento:{" "}
                        {pedido.comprador?.documento || pedido.cnpj || "—"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">Recebedor</p>
                      <p className="font-medium mt-1">
                        {triangular
                          ? pedido.recebedor?.nome ||
                            pedido.endereco_entrega?.nome ||
                            "—"
                          : "Mesmo do comprador"}
                      </p>
                      <p className="text-muted-foreground">
                        Documento:{" "}
                        {triangular
                          ? pedido.recebedor?.documento || "—"
                          : pedido.comprador?.documento || pedido.cnpj || "—"}
                      </p>
                    </div>
                  </div>

                  <Separator />

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground flex items-center gap-2">
                        <User className="h-4 w-4" /> Contatos
                      </p>

                      <p className="font-medium mt-2">
                        Contato comercial:{" "}
                        <span className="text-muted-foreground">
                          {pedido.contato.nome || "—"}
                        </span>
                      </p>
                      <p className="font-medium">
                        E-mail do comercial:{" "}
                        <span className="text-muted-foreground">
                          {pedido.contato.email || "—"}
                        </span>
                      </p>
                      <p className="font-medium">
                        Telefone do comercial:{" "}
                        <span className="text-muted-foreground">
                          {pedido.contato.telefone || "—"}
                        </span>
                      </p>

                      <Separator className="my-3" />

                      <p className="font-medium">
                        E-mail do financeiro:{" "}
                        <span className="text-muted-foreground">
                          {pedido.financeiro.email || "—"}
                        </span>
                      </p>
                      <p className="font-medium">
                        Telefone do financeiro:{" "}
                        <span className="text-muted-foreground">
                          {pedido.financeiro.telefone || "—"}
                        </span>
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground flex items-center gap-2">
                        <Truck className="h-4 w-4" /> Forma de entrega
                      </p>
                      <p className="font-medium mt-2">
                        {entregaLabel(pedido.entrega?.forma)}
                      </p>

                      {pedido.entrega?.forma ===
                        "transportadora_retira_armazem" && (
                        <div className="rounded-md border p-3 mt-3">
                          <p className="text-xs text-muted-foreground">
                            Transportadora
                          </p>
                          <p className="font-medium">
                            {pedido.entrega.transportadora_nome || "—"}
                          </p>
                          <p className="text-muted-foreground">
                            CNPJ: {pedido.entrega.transportadora_cnpj || "—"}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <Separator />

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground flex items-center gap-2">
                        <MapPin className="h-4 w-4" /> Endereço de cadastro
                      </p>
                      <p className="mt-2 text-muted-foreground">
                        {formatEndereco(pedido.endereco_cadastro)}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground flex items-center gap-2">
                        <MapPin className="h-4 w-4" /> Endereço de entrega
                      </p>
                      <div className="mt-2 text-muted-foreground">
                        {pedido.endereco_entrega?.nome ? (
                          <span className="block mb-1 font-medium text-foreground">
                            {pedido.endereco_entrega.nome}
                          </span>
                        ) : null}
                        {formatEndereco(pedido.endereco_entrega)}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    Parceiros de Negócios (SAP)
                  </CardTitle>
                  <CardDescription>
                    {triangular
                      ? "Para envio triangular, o comprador e o recebedor precisam existir como PN no SAP."
                      : "Para enviar ao SAP, o comprador precisa existir como PN."}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 text-sm">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-md border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium">Comprador</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {pedido.comprador?.nome || pedido.cliente || "—"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Documento:{" "}
                            {pedido.comprador?.documento || pedido.cnpj || "—"}
                          </p>
                        </div>
                        {renderPnBadge(pnCompradorStatus)}
                      </div>

                      <div className="mt-3 text-muted-foreground">
                        {compradorOk ? (
                          <>
                            PN encontrado. CardCode:{" "}
                            <span className="font-medium text-foreground">
                              {pnComprador?.cardCode || "—"}
                            </span>
                          </>
                        ) : pnCompradorStatus === "not_found" ? (
                          <>PN do comprador não encontrado no cache do SAP.</>
                        ) : (
                          <>Ainda não verificamos o PN do comprador.</>
                        )}
                      </div>
                    </div>

                    <div className="rounded-md border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium">Recebedor</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {triangular
                              ? pedido.recebedor?.nome ||
                                pedido.endereco_entrega?.nome ||
                                "—"
                              : "Mesmo do comprador"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Documento:{" "}
                            {triangular
                              ? pedido.recebedor?.documento || "—"
                              : pedido.comprador?.documento ||
                                pedido.cnpj ||
                                "—"}
                          </p>
                        </div>
                        {triangular ? (
                          renderPnBadge(pnRecebedorStatus)
                        ) : (
                          <Badge variant="outline">Mesmo PN</Badge>
                        )}
                      </div>

                      <div className="mt-3 text-muted-foreground">
                        {!triangular ? (
                          <>O recebedor é o mesmo do comprador neste pedido.</>
                        ) : recebedorOk ? (
                          <>
                            PN encontrado. CardCode:{" "}
                            <span className="font-medium text-foreground">
                              {pnRecebedor?.cardCode || "—"}
                            </span>
                          </>
                        ) : pnRecebedorStatus === "not_found" ? (
                          <>PN do recebedor não encontrado no cache do SAP.</>
                        ) : (
                          <>Ainda não verificamos o PN do recebedor.</>
                        )}
                      </div>
                    </div>
                  </div>

                  {precisaAtualizarPn && (
                    <div className="rounded-md border p-3 text-muted-foreground">
                      <p>
                        Há PN pendente no cache do SAP. Clique em{" "}
                        <b>Atualizar do SAP</b> para sincronizar e tentar
                        novamente.
                      </p>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <Button
                      onClick={refreshPN}
                      disabled={refreshPNLoading || acaoLoading !== null}
                    >
                      <RefreshCcw className="h-4 w-4 mr-2" />
                      {refreshPNLoading ? "Atualizando..." : "Atualizar do SAP"}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Observações do vendedor</CardTitle>
                </CardHeader>
                <CardContent className="text-sm space-y-3">
                  {pedido.observacoes_editadas ? (
                    <div className="rounded-md border border-amber-300/50 bg-amber-50 dark:bg-amber-950/20 p-3">
                      <p className="font-medium flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4" />
                        Observações alteradas pelo vendedor
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {pedido.observacoes_alerta_backoffice?.trim()
                          ? pedido.observacoes_alerta_backoffice
                          : "As observações foram alteradas no momento do envio para faturamento."}
                      </p>
                    </div>
                  ) : null}

                  <div className="whitespace-pre-wrap text-muted-foreground">
                    {pedido.observacoes?.trim() ? pedido.observacoes : "—"}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Itens</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-muted-foreground">
                        <tr className="border-b">
                          <th className="text-left py-2 pr-2">PN</th>
                          <th className="text-left py-2 pr-2">Descrição</th>
                          <th className="text-right py-2 pr-2">Qtd</th>
                          <th className="text-right py-2 pr-2">Unit.</th>
                          <th className="text-right py-2">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pedido.itens?.length ? (
                          pedido.itens.map((it, idx) => (
                            <tr key={idx} className="border-b">
                              <td className="py-2 pr-2">
                                {it.partNumber ?? "—"}
                              </td>
                              <td className="py-2 pr-2">
                                {it.nome || it.descricao || "—"}
                              </td>
                              <td className="py-2 pr-2 text-right">{it.qtd}</td>
                              <td className="py-2 pr-2 text-right">
                                {formatBRL(it.unit)}
                              </td>
                              <td className="py-2 text-right">
                                {formatBRL(it.total)}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-3 text-muted-foreground"
                            >
                              Nenhum item encontrado.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Total</span>
                    <span className="text-lg font-bold">
                      {formatBRL(pedido.total)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Reprovar</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Textarea
                    value={motivoReprovacao}
                    onChange={(e) => setMotivoReprovacao(e.target.value)}
                    placeholder="Motivo da reprovação..."
                    className="min-h-[90px]"
                  />
                </CardContent>
              </Card>
            </div>

            <aside className="space-y-6 lg:sticky lg:top-6 h-fit">
              <Card>
                <CardHeader>
                  <CardTitle>Ações</CardTitle>
                </CardHeader>

                <CardContent className="space-y-3">
                  <Button
                    className="w-full"
                    variant="destructive"
                    onClick={reprovar}
                    disabled={acaoLoading !== null}
                  >
                    <XCircle className="h-4 w-4 mr-2" />
                    {acaoLoading === "reprovar" ? "Reprovando..." : "Reprovar"}
                  </Button>

                  <Button
                    className="w-full"
                    onClick={() => setConfirmOpen(true)}
                    disabled={acaoLoading !== null}
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Enviar p/ SAP
                  </Button>

                  <div className="text-xs text-muted-foreground">
                    Segurança: o envio pede confirmação. <br />
                    Pré-requisito:{" "}
                    {triangular ? (
                      <>
                        precisam existir <b>2 PNs</b> no SAP: comprador e
                        recebedor.
                      </>
                    ) : (
                      <>
                        precisa existir <b>PN</b> no SAP para o comprador.
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Total</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {formatBRL(pedido.total)}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Confira itens e condições antes do envio.
                  </div>
                </CardContent>
              </Card>

              {pedido.sap?.mensagem ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Retorno SAP</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <p className="text-muted-foreground whitespace-pre-wrap">
                      {pedido.sap.mensagem}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Última tentativa:{" "}
                      {formatDateTimeBR(pedido.sap.last_try_at)}
                    </p>
                  </CardContent>
                </Card>
              ) : null}
            </aside>
          </div>
        </div>
      </main>

      <Footer />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar envio para o SAP</DialogTitle>
            <DialogDescription>
              Você está prestes a enviar o <b>Pedido #{pedido.id}</b> para o
              SAP.
              <br />
              {triangular ? (
                <>
                  Esta ação irá gerar <b>2 pedidos de venda</b>: um para o
                  comprador e outro para o recebedor.
                </>
              ) : (
                <>
                  Esta ação pode gerar documento no SAP e impactar o fluxo do
                  faturamento.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border p-3 text-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Cliente</span>
              <span className="font-medium">{pedido.cliente}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Total</span>
              <span className="font-medium">{formatBRL(pedido.total)}</span>
            </div>

            <Separator />

            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">PN Comprador</span>
              <span className="font-medium">
                {pnComprador?.cardCode || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">PN Recebedor</span>
              <span className="font-medium">
                {triangular
                  ? pnRecebedor?.cardCode || "—"
                  : "Mesmo do comprador"}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">Condição de pagamento</div>

            <Select value={groupNum} onValueChange={setGroupNum}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a condição de pagamento..." />
              </SelectTrigger>
              <SelectContent>
                {GROUPNUM_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="text-xs text-muted-foreground">
              Selecionado:{" "}
              <span className="font-medium text-foreground">
                {groupNum ? selectedGroupNumLabel : "—"}
              </span>
            </div>

            <Separator className="my-2" />

            <div className="text-sm font-medium">Vendedor</div>

            <Select
              value={salesPersonCode}
              onValueChange={setSalesPersonCode}
              disabled={salesPersonsLoading || !salesPersons.length}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    salesPersonsLoading
                      ? "Carregando vendedores..."
                      : salesPersons.length
                        ? "Selecione o vendedor..."
                        : "Nenhum vendedor encontrado"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {salesPersons.map((sp) => (
                  <SelectItem key={sp.value} value={sp.value}>
                    {sp.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="text-xs text-muted-foreground">
              Selecionado:{" "}
              <span className="font-medium text-foreground">
                {salesPersonCode
                  ? `${selectedSalesPersonLabel} (${salesPersonCode})`
                  : "—"}
              </span>
            </div>

            <Separator className="my-2" />

            <div className="text-sm font-medium">Data de entrega</div>
            <Input
              type="date"
              value={docDueDate}
              onChange={(e) => setDocDueDate(e.target.value)}
            />

            {triangular ? (
              <div className="rounded-md border border-amber-300/50 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-muted-foreground">
                Confirmação importante: este envio criará um pedido de venda
                para o comprador e outro para o recebedor usando a mesma
                condição comercial.
              </div>
            ) : null}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={acaoLoading === "enviar_sap"}
            >
              Cancelar
            </Button>

            <Button
              type="button"
              onClick={enviarSAP}
              disabled={!canConfirmSend}
              title={
                !groupNum
                  ? "Selecione a condição de pagamento antes de enviar."
                  : !docDueDate
                    ? "Informe a data de entrega antes de enviar."
                    : !compradorOk
                      ? "PN do comprador não encontrado."
                      : !recebedorOk
                        ? "PN do recebedor não encontrado."
                        : ""
              }
            >
              <Send className="h-4 w-4 mr-2" />
              {acaoLoading === "enviar_sap"
                ? "Enviando..."
                : triangular
                  ? "Confirmar e enviar 2 pedidos"
                  : "Confirmar e enviar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
