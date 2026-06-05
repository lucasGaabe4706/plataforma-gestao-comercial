// src/pages/Faturamento/FaturamentoNovo.tsx
/**
* FaturamentoNovo.tsx
 * --------------------
 * Objetivo:
 * - Página dedicada para o vendedor enviar uma proposta "P/ Faturar" para o Backoffice (Letícia)
 * - UX focada em:
 *   1) Resumo TRAVADO (readonly) do que já vem da proposta (cliente, endereço, modalidade, itens, frete)
 *   2) Campos manuais mínimos (SEM default perigoso)
 *   3) Validações (anti "clicar e enviar sem ler")
 *
 * Ajustes desta versão:
 * - Forma de Entrega com 4 opções
 * - Corrige enum inválido: "cliente_retira_escritorio" agora existe no schema
 * - Transportadora retira no escritório e no armazém => exige Nome e CNPJ
 * - Frete (pagador: cliente): NÃO pede transportadora
 * - Observações podem ser editadas antes do envio ao faturamento
 * - Se editadas, vai um alerta explícito para o backoffice
 * - Operação triangular agora deixa claro que o backoffice irá validar comprador e recebedor
 *   e que esse fluxo pode gerar 2 pedidos de venda no SAP
 */

import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

import apiFetch from "@/lib/apiFetch";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

import { toast } from "sonner";
import InputMask from "react-input-mask";
import { AlertTriangle } from "lucide-react";

/* ------------------------------------------------------------
 * Tipos locais: proposta + itens
 * ---------------------------------------------------------- */

type Modalidade = "entrega_futura" | "pronta_entrega" | string;
type FretePagador = "cliente" | "lscompany" | string;

type PropostaApi = {
  id: number | string;

  nome_cliente?: string;
  cpf_cnpj?: string;
  telefone_cliente?: string;
  email_cliente?: string;

  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;

  modalidade?: Modalidade;
  pagamento?: string;
  condicao?: string;

  frete?: FretePagador;
  frete_valor?: number;

  observacoes?: string;

  itens?: Array<{
    id?: number;
    PartNumber?: string;
    Nome?: string;
    Descricao?: string;
    quantidade?: number;
    valorUnitario?: number;
    total?: number;
  }>;

  valor_total?: number;
  totalProposta?: number;
};

/* ------------------------------------------------------------
 * Utilitários
 * ---------------------------------------------------------- */

const onlyDigits = (v: string) => String(v || "").replace(/\D/g, "");

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(v) ? v : 0
  );

const formatEndereco = (p: PropostaApi) => {
  const parts = [
    p.logradouro,
    p.numero ? `nº ${p.numero}` : "",
    p.complemento ? `(${p.complemento})` : "",
    p.bairro,
    p.cidade && p.uf ? `${p.cidade}/${p.uf}` : p.cidade || p.uf || "",
    p.cep ? `CEP ${p.cep}` : "",
  ].filter(Boolean);
  return parts.join(" • ");
};

const labelModalidade = (m?: Modalidade) => {
  if (!m) return "—";
  if (m === "entrega_futura") return "Entrega futura";
  if (m === "pronta_entrega") return "Pronta entrega";
  return String(m).replace(/_/g, " ");
};

const safeNumber = (v: any) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const normalizeObs = (v: string) => String(v || "").replace(/\r\n/g, "\n").trim();

/* ------------------------------------------------------------
 * Schema do formulário
 * ---------------------------------------------------------- */

type EntregaForma =
  | ""
  | "cliente_retira_escritorio"
  | "transportadora_retira_escritorio"
  | "cliente_retira_armazem"
  | "transportadora_retira_armazem";

const schema = z
  .object({
    contato_nome: z.string().min(2, "Informe o nome do contato comercial"),
    contato_email: z.string().email("Informe um e-mail válido"),
    contato_telefone: z
      .string()
      .min(10, "Informe um telefone válido")
      .transform((v) => onlyDigits(v)),

    fin_email: z
      .string()
      .transform((v) => (v ? v.trim() : ""))
      .refine((v) => !!v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
        message: "Informe um e-mail financeiro válido",
      }),
    fin_telefone: z
      .string()
      .min(10, "Informe um telefone financeiro válido")
      .transform((v) => onlyDigits(v)),

    entrega_forma: z.enum([
      "",
      "cliente_retira_escritorio",
      "transportadora_retira_escritorio",
      "cliente_retira_armazem",
      "transportadora_retira_armazem",
    ]),
    entrega_transp_nome: z.string().optional(),
    entrega_transp_cnpj: z
      .string()
      .optional()
      .transform((v) => (v ? onlyDigits(v) : "")),

    triangular: z.boolean(),

    rec_nome: z.string().optional(),
    rec_cpfCnpj: z.string().optional().transform((v) => (v ? onlyDigits(v) : "")),
    rec_cep: z.string().optional().transform((v) => (v ? onlyDigits(v) : "")),
    rec_logradouro: z.string().optional(),
    rec_numero: z.string().optional(),
    rec_complemento: z.string().optional(),
    rec_bairro: z.string().optional(),
    rec_cidade: z.string().optional(),
    rec_uf: z.string().optional(),
    rec_telefone: z.string().optional().transform((v) => (v ? onlyDigits(v) : "")),

    frete_forma: z.enum(["", "junto_no_pedido", "direto_transportadora"]),

    observacoes: z.string().max(3000, "Observações muito longas").optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.entrega_forma) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["entrega_forma"],
        message: "Selecione a forma de entrega",
      });
    }

    const exigeTransportadoraEntrega =
      data.entrega_forma === "transportadora_retira_escritorio" ||
      data.entrega_forma === "transportadora_retira_armazem";

    if (exigeTransportadoraEntrega) {
      if (!data.entrega_transp_nome || data.entrega_transp_nome.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entrega_transp_nome"],
          message: "Informe o nome da transportadora",
        });
      }

      if (!data.entrega_transp_cnpj || data.entrega_transp_cnpj.length !== 14) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entrega_transp_cnpj"],
          message: "CNPJ da transportadora inválido (14 dígitos)",
        });
      }
    }

    if (data.triangular) {
      const required: Array<[keyof typeof data, string]> = [
        ["rec_nome", "Informe a razão social do recebedor"],
        ["rec_cpfCnpj", "Informe o CPF/CNPJ do recebedor"],
        ["rec_cep", "Informe o CEP do recebedor"],
        ["rec_logradouro", "Informe o logradouro do recebedor"],
        ["rec_numero", "Informe o número do recebedor"],
        ["rec_bairro", "Informe o bairro do recebedor"],
        ["rec_cidade", "Informe a cidade do recebedor"],
        ["rec_uf", "Informe a UF do recebedor"],
        ["rec_telefone", "Informe o telefone do recebedor"],
      ];

      required.forEach(([k, msg]) => {
        const v = (data as any)[k];
        if (!v || String(v).trim() === "") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [k],
            message: msg,
          });
        }
      });

      if (data.rec_cpfCnpj && ![11, 14].includes(data.rec_cpfCnpj.length)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["rec_cpfCnpj"],
          message: "CPF/CNPJ do recebedor inválido",
        });
      }

      if (data.rec_cep && data.rec_cep.length !== 8) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["rec_cep"],
          message: "CEP do recebedor inválido",
        });
      }

      if (data.rec_uf && String(data.rec_uf).length !== 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["rec_uf"],
          message: "UF do recebedor inválida",
        });
      }
    }
  });

type FormValues = z.infer<typeof schema>;

/* ------------------------------------------------------------
 * Componente
 * ---------------------------------------------------------- */

export default function FaturamentoNovo() {
  const { idProposta } = useParams<{ idProposta: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [proposta, setProposta] = useState<PropostaApi | null>(null);
  const [loadingCepRec, setLoadingCepRec] = useState(false);
  const [observacoesOriginais, setObservacoesOriginais] = useState("");

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      contato_nome: "",
      contato_email: "",
      contato_telefone: "",
      fin_email: "",
      fin_telefone: "",

      entrega_forma: "",
      entrega_transp_nome: "",
      entrega_transp_cnpj: "",

      triangular: false,

      rec_nome: "",
      rec_cpfCnpj: "",
      rec_cep: "",
      rec_logradouro: "",
      rec_numero: "",
      rec_complemento: "",
      rec_bairro: "",
      rec_cidade: "",
      rec_uf: "",
      rec_telefone: "",

      frete_forma: "",
      observacoes: "",
    },
    mode: "onChange",
  });

  const triangular = form.watch("triangular");
  const freteForma = form.watch("frete_forma");
  const entregaForma = form.watch("entrega_forma") as EntregaForma;
  const observacoesAtuais = form.watch("observacoes") || "";

  const fretePagador: FretePagador = proposta?.frete ?? "";
  const freteEhDoCliente = fretePagador === "cliente";

  const itens = proposta?.itens ?? [];
  const totalItens = useMemo(() => {
    const sum = itens.reduce((acc, it) => {
      const totalLinha =
        safeNumber(it.total) || safeNumber(it.quantidade) * safeNumber(it.valorUnitario);
      return acc + totalLinha;
    }, 0);

    const totalBackend = safeNumber(proposta?.totalProposta ?? proposta?.valor_total);
    return totalBackend > 0 ? totalBackend : sum;
  }, [itens, proposta]);

  const observacoesForamEditadas =
    normalizeObs(observacoesAtuais) !== normalizeObs(observacoesOriginais);

  /* -----------------------------
   * Carregar proposta
   * --------------------------- */

  useEffect(() => {
    const run = async () => {
      if (!idProposta) {
        toast.error("ID da proposta não informado.");
        navigate("/comercial/propostas");
        return;
      }

      try {
        setLoading(true);
        const data = await apiFetch(`/api/propostas/${idProposta}`);

        const p: PropostaApi = {
          id: data?.id ?? idProposta,
          nome_cliente: data?.nome_cliente ?? data?.clienteNome ?? "",
          cpf_cnpj: data?.cpf_cnpj ?? data?.cpfCnpj ?? "",
          telefone_cliente: data?.telefone_cliente ?? data?.telefone ?? "",
          email_cliente: data?.email_cliente ?? data?.email ?? "",

          cep: data?.cep ?? "",
          logradouro: data?.logradouro ?? data?.endereco ?? "",
          numero: data?.numero ?? "",
          complemento: data?.complemento ?? "",
          bairro: data?.bairro ?? "",
          cidade: data?.cidade ?? "",
          uf: data?.uf ?? "",

          modalidade: data?.modalidade ?? "",
          pagamento: data?.pagamento ?? "",
          condicao: data?.condicao ?? "",

          frete: data?.frete ?? "",
          frete_valor: safeNumber(data?.frete_valor ?? 0),

          observacoes: data?.observacoes ?? data?.observacao ?? "",

          itens: Array.isArray(data?.itens) ? data.itens : [],
          valor_total: safeNumber(data?.valor_total ?? 0),
          totalProposta: safeNumber(data?.totalProposta ?? 0),
        };

        setProposta(p);

        const obsOriginais = String(p.observacoes || "");
        setObservacoesOriginais(obsOriginais);

        form.reset({
          contato_nome: "",
          contato_email: "",
          contato_telefone: "",
          fin_email: "",
          fin_telefone: "",

          entrega_forma: "",
          entrega_transp_nome: "",
          entrega_transp_cnpj: "",

          triangular: false,

          rec_nome: "",
          rec_cpfCnpj: "",
          rec_cep: "",
          rec_logradouro: "",
          rec_numero: "",
          rec_complemento: "",
          rec_bairro: "",
          rec_cidade: "",
          rec_uf: "",
          rec_telefone: "",

          frete_forma: "",
          observacoes: obsOriginais,
        });
      } catch (err: any) {
        console.error(err);
        toast.error("Não foi possível carregar a proposta.");
      } finally {
        setLoading(false);
      }
    };

    run();
  }, [idProposta, navigate, form]);

  /* -----------------------------
   * Buscar CEP (recebedor)
   * --------------------------- */

  const buscarCepRecebedor = async (cepRaw: string) => {
    const cep = onlyDigits(cepRaw);
    if (cep.length !== 8) return;

    setLoadingCepRec(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();

      if (data?.erro) {
        toast.error("CEP do recebedor não encontrado");
        return;
      }

      form.setValue("rec_logradouro", data.logradouro || "", { shouldValidate: true });
      form.setValue("rec_bairro", data.bairro || "", { shouldValidate: true });
      form.setValue("rec_cidade", data.localidade || "", { shouldValidate: true });
      form.setValue("rec_uf", data.uf || "", { shouldValidate: true });

      toast.success("CEP do recebedor encontrado!");
    } catch (e) {
      toast.error("Erro ao buscar CEP do recebedor");
    } finally {
      setLoadingCepRec(false);
    }
  };

  /* -----------------------------
   * Sugestões
   * --------------------------- */

  const sugestaoEmail = proposta?.email_cliente || "";
  const sugestaoTel = proposta?.telefone_cliente || "";

  const usarSugestaoEmail = () => {
    if (!sugestaoEmail) return;
    form.setValue("contato_email", sugestaoEmail, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const usarSugestaoTel = () => {
    if (!sugestaoTel) return;
    form.setValue("contato_telefone", sugestaoTel, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const restaurarObservacoesOriginais = () => {
    form.setValue("observacoes", observacoesOriginais, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  /* -----------------------------
   * Submit
   * --------------------------- */

  const onSubmit = async (values: FormValues) => {
    if (!idProposta) return;

    if (freteEhDoCliente && !values.frete_forma) {
      toast.error("Selecione como o frete será pago (pagador: cliente).");
      return;
    }

    try {
      const exigeTransportadoraEntrega =
        values.entrega_forma === "transportadora_retira_escritorio" ||
        values.entrega_forma === "transportadora_retira_armazem";

      const observacoesFinais = String(values.observacoes || "");
      const obsEditadas =
        normalizeObs(observacoesFinais) !== normalizeObs(observacoesOriginais);

      const payload = {
        contato: {
          nome: values.contato_nome.trim(),
          email: values.contato_email.trim(),
          telefone: values.contato_telefone,
        },
        financeiro: {
          email: values.fin_email.trim(),
          telefone: values.fin_telefone,
        },

        entrega: {
          forma: values.entrega_forma,
          transportadora: exigeTransportadoraEntrega
            ? {
                nome: (values.entrega_transp_nome || "").trim(),
                cnpj: values.entrega_transp_cnpj || "",
              }
            : null,
        },

        triangular: values.triangular,
        recebedor: values.triangular
          ? {
              nomeRazaoSocial: (values.rec_nome || "").trim(),
              cpfCnpj: values.rec_cpfCnpj || "",
              cep: values.rec_cep || "",
              endereco: (values.rec_logradouro || "").trim(),
              numero: (values.rec_numero || "").trim(),
              complemento: (values.rec_complemento || "").trim(),
              bairro: (values.rec_bairro || "").trim(),
              cidade: (values.rec_cidade || "").trim(),
              uf: (values.rec_uf || "").toUpperCase(),
              telefone: values.rec_telefone || "",
            }
          : null,

        frete_cliente: freteEhDoCliente
          ? {
              forma_pagamento_frete: values.frete_forma,
              transportadora: null,
            }
          : null,

        observacoes: observacoesFinais,
        observacoes_originais: observacoesOriginais,
        observacoes_editadas: obsEditadas,
        observacoes_alerta_backoffice: obsEditadas
          ? "ATENÇÃO BACKOFFICE: as observações da proposta foram alteradas pelo vendedor no momento do envio para faturamento."
          : "",
      };

      await apiFetch(`/api/faturamento/from-proposta/${idProposta}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      toast.success("Enviado para faturamento com sucesso!");
      navigate("/propostas");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.error || "Não foi possível enviar para faturamento.");
    }
  };

  /* -----------------------------
   * Render
   * --------------------------- */

  const podeEnviar =
    form.formState.isValid && (!freteEhDoCliente || !!form.watch("frete_forma"));

  if (loading) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Header showUser />
        <main className="flex-1 container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle>Carregando proposta…</CardTitle>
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

  if (!proposta) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Header showUser />
        <main className="flex-1 container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle>Proposta não encontrada</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground">
                  Não conseguimos carregar os dados dessa proposta.
                </p>
                <Button variant="outline" onClick={() => navigate(-1)}>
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

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header showUser />

      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-3xl font-bold">Enviar para Faturamento</h1>
              <p className="text-muted-foreground">
                Confira o resumo da proposta e preencha apenas o necessário.
              </p>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => navigate(-1)}>
                Voltar
              </Button>

              <Button
                variant="outline"
                onClick={() => navigate(`/produtos?editar=${proposta.id}`)}
              >
                Editar proposta
              </Button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr]">
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Resumo da Proposta</CardTitle>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Cliente</p>
                      <p className="font-medium">{proposta.nome_cliente || "—"}</p>
                      <p className="text-sm text-muted-foreground">
                        {proposta.cpf_cnpj ? `CNPJ: ${proposta.cpf_cnpj}` : "Doc: —"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">Modalidade</p>
                      <p className="font-medium">
                        {labelModalidade(proposta.modalidade)}
                        {proposta.modalidade === "pronta_entrega" && (
                          <span className="ml-2 text-xs rounded px-2 py-0.5 border">
                            Pronta entrega
                          </span>
                        )}
                        {proposta.modalidade === "entrega_futura" && (
                          <span className="ml-2 text-xs rounded px-2 py-0.5 border">
                            Entrega futura
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {proposta.pagamento
                          ? `Pagamento: ${proposta.pagamento}`
                          : "Pagamento: —"}
                      </p>
                    </div>
                  </div>

                  <Separator />

                  <div>
                    <p className="text-xs text-muted-foreground">Endereço de cadastro</p>
                    <p className="text-sm">{formatEndereco(proposta) || "—"}</p>
                  </div>

                  <Separator />

                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Itens</p>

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
                          {itens.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-3 text-muted-foreground">
                                Nenhum item encontrado.
                              </td>
                            </tr>
                          ) : (
                            itens.map((it, idx) => {
                              const qtd = safeNumber(it.quantidade);
                              const unit = safeNumber(it.valorUnitario);
                              const total = safeNumber(it.total) || qtd * unit;

                              return (
                                <tr key={it.id ?? idx} className="border-b">
                                  <td className="py-2 pr-2">{it.PartNumber || "—"}</td>
                                  <td className="py-2 pr-2">
                                    {it.Nome || it.Descricao || "—"}
                                  </td>
                                  <td className="py-2 pr-2 text-right">{qtd}</td>
                                  <td className="py-2 pr-2 text-right">
                                    {formatBRL(unit)}
                                  </td>
                                  <td className="py-2 text-right">{formatBRL(total)}</td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="text-sm font-medium">Total</span>
                      <span className="text-lg font-bold">{formatBRL(totalItens)}</span>
                    </div>
                  </div>

                  <Separator />

                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Frete</p>
                      <p className="font-medium">
                        Pagador: {fretePagador ? String(fretePagador) : "—"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Valor: {formatBRL(safeNumber(proposta.frete_valor))}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">Sugestões do cadastro</p>
                      <p className="text-sm text-muted-foreground">
                        E-mail: {sugestaoEmail || "—"}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Telefone: {sugestaoTel || "—"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Observações da proposta</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Textarea
                      placeholder="Observações da proposta..."
                      className="min-h-[140px]"
                      {...form.register("observacoes")}
                    />

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-xs text-muted-foreground">
                        Você pode ajustar as observações antes de enviar para o faturamento.
                        Alterações feitas aqui irão com aviso para o backoffice.
                      </p>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={restaurarObservacoesOriginais}
                        disabled={!observacoesForamEditadas}
                      >
                        Restaurar original
                      </Button>
                    </div>

                    {observacoesForamEditadas && (
                      <div className="rounded-md border border-amber-300 bg-amber-50 text-amber-900 p-3 text-sm">
                        Atenção: as observações foram alteradas em relação à proposta
                        original. Um aviso será enviado para a Letícia no fluxo do
                        backoffice.
                      </div>
                    )}

                    {form.formState.errors.observacoes?.message && (
                      <p className="text-sm text-red-500">
                        {form.formState.errors.observacoes.message as any}
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Forma de Entrega</CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Selecione a forma de entrega *</Label>

                      <RadioGroup
                        value={entregaForma}
                        onValueChange={(v) =>
                          form.setValue("entrega_forma", v as any, {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                        }
                        className="space-y-2"
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem
                            value="cliente_retira_escritorio"
                            id="entrega-cliente-escritorio"
                          />
                          <label htmlFor="entrega-cliente-escritorio" className="cursor-pointer">
                            Cliente irá retirar no escritório
                          </label>
                        </div>

                        <div className="flex items-center space-x-2">
                          <RadioGroupItem
                            value="transportadora_retira_escritorio"
                            id="entrega-transportadora-escritorio"
                          />
                          <label
                            htmlFor="entrega-transportadora-escritorio"
                            className="cursor-pointer"
                          >
                            Transportadora irá retirar no escritório
                          </label>
                        </div>

                        <div className="flex items-center space-x-2">
                          <RadioGroupItem
                            value="cliente_retira_armazem"
                            id="entrega-cliente-armazem"
                          />
                          <label htmlFor="entrega-cliente-armazem" className="cursor-pointer">
                            Cliente irá retirar no Armazém
                          </label>
                        </div>

                        <div className="flex items-center space-x-2">
                          <RadioGroupItem
                            value="transportadora_retira_armazem"
                            id="entrega-transp-armazem"
                          />
                          <label htmlFor="entrega-transp-armazem" className="cursor-pointer">
                            Transportadora irá retirar no Armazém
                          </label>
                        </div>
                      </RadioGroup>

                      {form.formState.errors.entrega_forma?.message && (
                        <p className="text-sm text-red-500">
                          {form.formState.errors.entrega_forma.message as any}
                        </p>
                      )}
                    </div>

                    {(entregaForma === "transportadora_retira_escritorio" ||
                      entregaForma === "transportadora_retira_armazem") && (
                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Nome da Transportadora *</Label>
                          <Input
                            placeholder="Ex: Transportes XYZ"
                            {...form.register("entrega_transp_nome")}
                          />
                          {form.formState.errors.entrega_transp_nome?.message && (
                            <p className="text-sm text-red-500">
                              {form.formState.errors.entrega_transp_nome.message as any}
                            </p>
                          )}
                        </div>

                        <div className="space-y-2">
                          <Label>CNPJ da Transportadora *</Label>
                          <Input
                            placeholder="Somente números (14)"
                            {...form.register("entrega_transp_cnpj")}
                            onChange={(e) =>
                              form.setValue("entrega_transp_cnpj", e.target.value, {
                                shouldValidate: true,
                                shouldDirty: true,
                              })
                            }
                          />
                          {form.formState.errors.entrega_transp_cnpj?.message && (
                            <p className="text-sm text-red-500">
                              {form.formState.errors.entrega_transp_cnpj.message as any}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Contatos</CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Nome do contato comercial *</Label>
                        <Input
                          placeholder="Ex: João da Silva"
                          {...form.register("contato_nome")}
                        />
                        {form.formState.errors.contato_nome?.message && (
                          <p className="text-sm text-red-500">
                            {form.formState.errors.contato_nome.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label>E-mail do financeiro *</Label>
                        <Input
                          type="email"
                          placeholder="financeiro@cliente.com"
                          {...form.register("fin_email")}
                        />
                        {form.formState.errors.fin_email?.message && (
                          <p className="text-sm text-red-500">
                            {form.formState.errors.fin_email.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Label>E-mail do contato comercial *</Label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={usarSugestaoEmail}
                            disabled={!sugestaoEmail}
                          >
                            Usar sugestão
                          </Button>
                        </div>

                        <Input
                          type="email"
                          placeholder="email@cliente.com"
                          {...form.register("contato_email")}
                        />

                        {form.formState.errors.contato_email?.message && (
                          <p className="text-sm text-red-500">
                            {form.formState.errors.contato_email.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label>Telefone do financeiro *</Label>
                        <InputMask
                          mask="(99) 99999-9999"
                          value={form.watch("fin_telefone") || ""}
                          onChange={(e) =>
                            form.setValue("fin_telefone", e.target.value, {
                              shouldValidate: true,
                              shouldDirty: true,
                            })
                          }
                        >
                          {(inputProps: any) => (
                            <Input {...inputProps} placeholder="(00) 00000-0000" />
                          )}
                        </InputMask>

                        {form.formState.errors.fin_telefone?.message && (
                          <p className="text-sm text-red-500">
                            {form.formState.errors.fin_telefone.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <Label>Telefone do contato comercial *</Label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={usarSugestaoTel}
                            disabled={!sugestaoTel}
                          >
                            Usar sugestão
                          </Button>
                        </div>

                        <InputMask
                          mask="(99) 99999-9999"
                          value={form.watch("contato_telefone") || ""}
                          onChange={(e) =>
                            form.setValue("contato_telefone", e.target.value, {
                              shouldValidate: true,
                              shouldDirty: true,
                            })
                          }
                        >
                          {(inputProps: any) => (
                            <Input {...inputProps} placeholder="(00) 00000-0000" />
                          )}
                        </InputMask>

                        {form.formState.errors.contato_telefone?.message && (
                          <p className="text-sm text-red-500">
                            {form.formState.errors.contato_telefone.message}
                          </p>
                        )}
                      </div>

                      <div className="hidden md:block" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Operação triangular</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-medium">Entrega para outro CNPJ/CPF?</p>
                        <p className="text-sm text-muted-foreground">
                          Marque “Sim” apenas se o recebedor for diferente do cliente.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">Não</span>
                        <Switch
                          checked={triangular}
                          onCheckedChange={(v) =>
                            form.setValue("triangular", v, {
                              shouldValidate: true,
                              shouldDirty: true,
                            })
                          }
                        />
                        <span className="text-sm text-muted-foreground">Sim</span>
                      </div>
                    </div>

                    {triangular && (
                      <div className="space-y-4">
                        <div className="rounded-md border border-amber-300 bg-amber-50 text-amber-900 p-3 text-sm">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                            <div>
                              <p className="font-medium">Atenção na operação triangular</p>
                              <p className="mt-1">
                                O backoffice irá validar o cadastro do comprador e do
                                recebedor no SAP. Se ambos existirem, esse fluxo poderá
                                gerar dois pedidos de venda.
                              </p>
                            </div>
                          </div>
                        </div>

                        <Separator />

                        <div className="grid gap-4 md:grid-cols-2">
                          <div className="space-y-2">
                            <Label>Razão social do recebedor *</Label>
                            <Input
                              placeholder="Ex: Empresa Recebedora LTDA"
                              {...form.register("rec_nome")}
                            />
                            {form.formState.errors.rec_nome?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_nome.message as any}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2">
                            <Label>CPF/CNPJ do recebedor *</Label>
                            <Input
                              placeholder="Somente números"
                              {...form.register("rec_cpfCnpj")}
                              onChange={(e) =>
                                form.setValue("rec_cpfCnpj", e.target.value, {
                                  shouldValidate: true,
                                  shouldDirty: true,
                                })
                              }
                            />
                            {form.formState.errors.rec_cpfCnpj?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_cpfCnpj.message as any}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-4 md:grid-cols-3">
                          <div className="space-y-2">
                            <Label>CEP do recebedor *</Label>
                            <InputMask
                              mask="99999-999"
                              value={form.watch("rec_cep") || ""}
                              disabled={loadingCepRec}
                              onChange={(e) => {
                                form.setValue("rec_cep", e.target.value, {
                                  shouldValidate: true,
                                  shouldDirty: true,
                                });

                                if (onlyDigits(e.target.value).length === 8) {
                                  buscarCepRecebedor(e.target.value);
                                }
                              }}
                            >
                              {(inputProps: any) => (
                                <Input {...inputProps} placeholder="00000-000" />
                              )}
                            </InputMask>
                            {form.formState.errors.rec_cep?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_cep.message as any}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2 md:col-span-2">
                            <Label>Logradouro *</Label>
                            <Input
                              placeholder="Rua, Avenida, etc."
                              {...form.register("rec_logradouro")}
                            />
                            {form.formState.errors.rec_logradouro?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_logradouro.message as any}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-4 md:grid-cols-3">
                          <div className="space-y-2">
                            <Label>Número *</Label>
                            <Input placeholder="123" {...form.register("rec_numero")} />
                            {form.formState.errors.rec_numero?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_numero.message as any}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2">
                            <Label>Complemento</Label>
                            <Input
                              placeholder="Apto, sala, etc."
                              {...form.register("rec_complemento")}
                            />
                          </div>

                          <div className="space-y-2">
                            <Label>Bairro *</Label>
                            <Input placeholder="Bairro" {...form.register("rec_bairro")} />
                            {form.formState.errors.rec_bairro?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_bairro.message as any}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-4 md:grid-cols-3">
                          <div className="space-y-2 md:col-span-2">
                            <Label>Cidade *</Label>
                            <Input placeholder="Cidade" {...form.register("rec_cidade")} />
                            {form.formState.errors.rec_cidade?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_cidade.message as any}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2">
                            <Label>UF *</Label>
                            <Input
                              placeholder="SP"
                              maxLength={2}
                              {...form.register("rec_uf")}
                              onChange={(e) =>
                                form.setValue("rec_uf", e.target.value.toUpperCase(), {
                                  shouldValidate: true,
                                  shouldDirty: true,
                                })
                              }
                            />
                            {form.formState.errors.rec_uf?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_uf.message as any}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="grid gap-4 md:grid-cols-2">
                          <div className="space-y-2">
                            <Label>Telefone do recebedor *</Label>
                            <InputMask
                              mask="(99) 99999-9999"
                              value={form.watch("rec_telefone") || ""}
                              onChange={(e) =>
                                form.setValue("rec_telefone", e.target.value, {
                                  shouldValidate: true,
                                  shouldDirty: true,
                                })
                              }
                            >
                              {(inputProps: any) => (
                                <Input {...inputProps} placeholder="(00) 00000-0000" />
                              )}
                            </InputMask>
                            {form.formState.errors.rec_telefone?.message && (
                              <p className="text-sm text-red-500">
                                {form.formState.errors.rec_telefone.message as any}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {freteEhDoCliente && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Frete (pagador: cliente)</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <Label>Como o frete será pago? *</Label>
                        <RadioGroup
                          value={freteForma}
                          onValueChange={(v) =>
                            form.setValue("frete_forma", v as any, {
                              shouldValidate: true,
                              shouldDirty: true,
                            })
                          }
                          className="space-y-2"
                        >
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="junto_no_pedido" id="frete-junto" />
                            <label htmlFor="frete-junto" className="cursor-pointer">
                              Cliente paga o frete junto no pedido
                            </label>
                          </div>

                          <div className="flex items-center space-x-2">
                            <RadioGroupItem
                              value="direto_transportadora"
                              id="frete-direto"
                            />
                            <label htmlFor="frete-direto" className="cursor-pointer">
                              Cliente paga direto para a transportadora
                            </label>
                          </div>
                        </RadioGroup>

                        {form.formState.errors.frete_forma?.message && (
                          <p className="text-sm text-red-500">
                            {form.formState.errors.frete_forma.message as any}
                          </p>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}

                <div className="flex items-center justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => navigate(-1)}>
                    Cancelar
                  </Button>

                  <Button type="submit" disabled={!podeEnviar}>
                    Enviar para faturamento
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}