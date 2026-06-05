import React, { useEffect, useMemo, useRef, useState } from "react";
import { Info } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import InputMask from "react-input-mask";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Header } from "@/components/Header";
import { Stepper } from "@/components/Stepper";
import { useProposal } from "@/context/ProposalContext";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch } from "@/lib/apiFetch";
import { formatCurrencyBRL } from "@/lib/formatters";
/**
 * Dados.tsx
 * ------------------------------------------------------------
 * Ajustes desta versão:
 * - Formas de pagamento agora vêm do backend
 * - Parcelas refletem o cadastro do admin
 * - A faixa de faturamento é calculada pelo total atual da proposta
 * - Inclui campo "Possui inscrição estadual?"
 * - Mantém compatibilidade com o legado em `pagamento`
 * - Salva também:
 *   - payment_method_code
 *   - billing_range_id
 *   - possui_inscricao_estadual
 *   - card_code (quando encontrado no lookup por CNPJ)
 *   - frete_status (definido | sob_cotacao)
 *
 * NOVO NESTA VERSÃO:
 * - Busca automática de cliente local por CPF/CNPJ
 * - Preenchimento automático dos campos do formulário
 * - Mantém lookup SAP separado para card_code
 */

type BillingRange = {
  id: number;
  name: string;
  min_value: number;
  max_value: number | null;
  discount_percentage: number;
  is_active: number;
};

type PaymentInstallment = {
  number: number;
  code: string;
  label: string;
  adjustment_type: "discount" | "markup";
  adjustment_percentage: number;
};

type PaymentOption = {
  label: string;
  value: string;
  type: "single" | "installment";
  adjustment_type: "discount" | "markup" | null;
  adjustment_percentage: number | null;
  installments: PaymentInstallment[];
};

type LookupClient = {
  card_code: string;
  card_name?: string;
  cpf_cnpj?: string;
  phone1?: string;
  phone2?: string;
  email?: string;
};

type LocalClientLookup = {
  id_cliente: number;
  cpf_cnpj: string;
  cpf_cnpj_normalizado: string;
  nome?: string;
  email?: string;
  telefone?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  criado_em?: string;
  atualizado_em?: string;
};

const formSchema = z.object({
  cpfCnpj: z.string().min(11, "CPF/CNPJ inválido"),
  nomeRazaoSocial: z.string().min(3, "Nome deve ter no mínimo 3 caracteres"),
  telefone: z.string().refine((value) => {
    const digits = String(value || "").replace(/\D/g, "");
    return digits.length === 10 || digits.length === 11;
  }, "Telefone inválido"),
  email: z.string().email("E-mail inválido"),
  cep: z.string().min(8, "CEP inválido"),
  endereco: z.string().min(1, "Endereço obrigatório"),
  bairro: z.string().min(1, "Bairro obrigatório"),
  cidade: z.string().min(1, "Cidade obrigatória"),
  uf: z.string().min(2, "UF obrigatório"),
  numero: z.string().min(1, "Número obrigatório"),
  complemento: z.string().optional(),

  pagamento_metodo: z.string().min(1, "Selecione um método de pagamento"),

  pagamento_parcelas: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) =>
      v === undefined || v === null || v === "" ? "" : String(v),
    ),

  possui_inscricao_estadual: z.enum(["sim", "nao"], {
    required_error: "Informe se o cliente possui inscrição estadual",
  }),

  observacoes: z.string().optional(),

  modalidade: z.string().min(1, "Selecione uma modalidade"),

  frete: z.string().min(1, "Selecione quem arca com o frete"),

  frete_status: z.enum(["definido", "sob_cotacao"], {
    required_error: "Selecione o status do frete",
  }),

 frete_valor: z
	.union([z.string(), z.number()])
	.optional()
	.transform((val) => {
		if (val === undefined || val === null || val === "") return 0;

		if (typeof val === "number") {
			return Number.isFinite(val) ? val : 0;
		}

		const str = String(val)
			.replace(/[R$\s]/g, "")
			.replace(/\./g, "")
			.replace(",", ".");

		const n = Number(str);
		return Number.isFinite(n) ? n : 0;
	})
	.refine((n) => n >= 0, "Frete não pode ser negativo"),
});

type FormValues = z.infer<typeof formSchema>;

function normalizeMetodoKey(value: string) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function inferMetodoFromPagamentoLegado(pagamento: string) {
  const raw = String(pagamento || "")
    .trim()
    .toLowerCase();

  if (raw.startsWith("debito")) return "debito";
  if (raw.startsWith("pix")) return "pix";
  if (raw.startsWith("credito")) return "credito";
  if (raw.startsWith("boleto")) return "boleto";

  return raw;
}

function normalizeCpfCnpj(value: string) {
  return String(value || "").replace(/\D/g, "");
}

function formatPhone(value: string) {
  const digits = String(value || "")
    .replace(/\D/g, "")
    .slice(0, 11);

  if (digits.length <= 10) {
    return digits
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d)/, "$1-$2")
      .slice(0, 14);
  }

  return digits
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d)/, "$1-$2")
    .slice(0, 15);
}

function formatCpfCnpj(value: string) {
  const digits = normalizeCpfCnpj(value);

  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1-$2")
      .substring(0, 14);
  }

  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2")
    .substring(0, 18);
}

function documentoTemTamanhoValido(value: string) {
  const digits = normalizeCpfCnpj(value);
  return digits.length === 11 || digits.length === 14;
}

const Dados = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const {
    clientData,
    updateClientData,
    selectedProducts,
    setSelectedProducts,
    loadProposal,
    setEditingProposalId,
  } = useProposal();

  const [loadingCep, setLoadingCep] = useState(false);
  const [loadingPaymentOptions, setLoadingPaymentOptions] = useState(false);
  const [loadingClientLookup, setLoadingClientLookup] = useState(false);
  const [loadingLocalClientLookup, setLoadingLocalClientLookup] =
    useState(false);

  const [billingRanges, setBillingRanges] = useState<BillingRange[]>([]);
  const [paymentOptions, setPaymentOptions] = useState<PaymentOption[]>([]);
  const [currentBillingRangeId, setCurrentBillingRangeId] = useState<
    number | null
  >(null);

  const [resolvedClient, setResolvedClient] = useState<LookupClient | null>(
    (clientData as any)?.card_code
      ? {
          card_code: String((clientData as any).card_code),
          card_name: String((clientData as any)?.nomeRazaoSocial || ""),
        }
      : null,
  );

  const [resolvedLocalClient, setResolvedLocalClient] =
    useState<LocalClientLookup | null>(null);

  const [lookupStatus, setLookupStatus] = useState<
    "idle" | "found" | "not-found" | "error"
  >("idle");

  const [localLookupStatus, setLocalLookupStatus] = useState<
    "idle" | "found" | "not-found" | "error"
  >("idle");

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onChange",
    defaultValues: {
      ...(clientData as any),
      telefone: formatPhone((clientData as any)?.telefone || ""),
      pagamento_metodo: "",
      pagamento_parcelas: "",
      possui_inscricao_estadual:
        (clientData as any)?.possui_inscricao_estadual === true ||
        String(
          (clientData as any)?.possui_inscricao_estadual || "",
        ).toLowerCase() === "sim"
          ? "sim"
          : "nao",
      observacoes: (clientData as any)?.observacoes ?? "",
      frete_status: (clientData as any)?.frete_status || "definido",
      frete_valor: (clientData as any)?.frete_valor ?? 0,
    } as any,
  });

  const metodoPagamento = form.watch("pagamento_metodo");
  const parcelasRaw = form.watch("pagamento_parcelas");
  const parcelasNum = Number(parcelasRaw || 0);
  const freteStatus = form.watch("frete_status");
  const freteValorWatch = form.watch("frete_valor");
  const cpfCnpjWatch = form.watch("cpfCnpj");

  const totalProposta = useMemo(() => {
    return (selectedProducts || []).reduce((acc, item) => {
      const totalItem =
        Number(item.total ?? 0) ||
        Number(item.quantidade ?? 0) * Number(item.valorUnitario ?? 0);
      return acc + totalItem;
    }, 0);
  }, [selectedProducts]);

  const selectedPaymentOption = useMemo(() => {
    const metodoKey = normalizeMetodoKey(metodoPagamento);

    return (
      paymentOptions.find(
        (option) => normalizeMetodoKey(option.value) === metodoKey,
      ) || null
    );
  }, [paymentOptions, metodoPagamento]);

  const selectedInstallment = useMemo(() => {
    if (
      !selectedPaymentOption ||
      selectedPaymentOption.type !== "installment"
    ) {
      return null;
    }

    const parcela = Number(parcelasRaw || 0);
    if (!Number.isFinite(parcela) || parcela <= 0) return null;

    return (
      selectedPaymentOption.installments.find(
        (item) => item.number === parcela,
      ) || null
    );
  }, [selectedPaymentOption, parcelasRaw]);

  const avisoAnaliseFinanceiro =
    selectedPaymentOption?.type === "installment" &&
    Number.isFinite(parcelasNum) &&
    parcelasNum >= 2;

  useEffect(() => {
    const editarId = searchParams.get("editar");
    if (!editarId) return;

    const id = Number(editarId);
    if (Number.isNaN(id)) return;

    setEditingProposalId(String(id));

    if (!clientData?.cpfCnpj) {
      loadProposal(String(id));
    }
  }, [searchParams, clientData?.cpfCnpj, loadProposal, setEditingProposalId]);

  useEffect(() => {
    const fetchBillingRanges = async () => {
      try {
        const data = await apiFetch("/api/admin/pricing/billing-ranges");
        const rows = Array.isArray(data) ? data : [];

        setBillingRanges(
          rows
            .filter((item: any) => Number(item.is_active) === 1)
            .map((item: any) => ({
              id: Number(item.id),
              name: String(item.name || ""),
              min_value: Number(item.min_value || 0),
              max_value:
                item.max_value === null || item.max_value === undefined
                  ? null
                  : Number(item.max_value),
              discount_percentage: Number(item.discount_percentage || 0),
              is_active: Number(item.is_active || 0),
            })),
        );
      } catch (error) {
        console.error(error);
        toast.error("Não foi possível carregar as faixas de faturamento");
      }
    };

    fetchBillingRanges();
  }, []);

  useEffect(() => {
    if (!billingRanges.length) {
      setCurrentBillingRangeId(null);
      return;
    }

    const faixa =
      billingRanges.find((item) => {
        const minOk = totalProposta >= Number(item.min_value || 0);
        const maxOk =
          item.max_value === null ||
          totalProposta <= Number(item.max_value || 0);
        return minOk && maxOk;
      }) || null;

    setCurrentBillingRangeId(faixa?.id || null);
  }, [billingRanges, totalProposta]);

  useEffect(() => {
    const fetchPaymentOptions = async () => {
      if (!currentBillingRangeId) {
        setPaymentOptions([]);
        return;
      }

      try {
        setLoadingPaymentOptions(true);

        const data = await apiFetch(
          `/api/admin/pricing/payment-options/${currentBillingRangeId}`,
        );

        setPaymentOptions(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error(error);
        setPaymentOptions([]);
        toast.error("Não foi possível carregar as formas de pagamento");
      } finally {
        setLoadingPaymentOptions(false);
      }
    };

    fetchPaymentOptions();
  }, [currentBillingRangeId]);

  useEffect(() => {
    if (!clientData?.cpfCnpj) return;

    const pagamentoAntigo = String((clientData as any)?.pagamento || "");
    const paymentMethodCodeAntigo = String(
      (clientData as any)?.payment_method_code || "",
    );

    let pagamento_metodo = "";
    let pagamento_parcelas: FormValues["pagamento_parcelas"] = "";

    if (paymentMethodCodeAntigo) {
      const baseCode = paymentMethodCodeAntigo
        .replace(/_\d+X$/i, "")
        .trim()
        .toLowerCase();

      pagamento_metodo = baseCode;

      const match = paymentMethodCodeAntigo.match(/_(\d+)X$/i);
      if (match?.[1]) {
        pagamento_parcelas = match[1];
      }
    } else if (pagamentoAntigo) {
      pagamento_metodo = inferMetodoFromPagamentoLegado(pagamentoAntigo);

      const match = pagamentoAntigo.match(/_(\d+)x$/i);
      if (match?.[1]) {
        pagamento_parcelas = match[1];
      }
    }

    form.reset({
      ...(clientData as any),
      telefone: formatPhone((clientData as any)?.telefone || ""),
      pagamento_metodo,
      pagamento_parcelas,
      possui_inscricao_estadual:
        (clientData as any)?.possui_inscricao_estadual === true ||
        String(
          (clientData as any)?.possui_inscricao_estadual || "",
        ).toLowerCase() === "sim"
          ? "sim"
          : "nao",
      observacoes: (clientData as any)?.observacoes ?? "",
      frete_status: (clientData as any)?.frete_status || "definido",
      frete_valor: (clientData as any)?.frete_valor ?? 0,
    } as any);

    if ((clientData as any)?.card_code) {
      setResolvedClient({
        card_code: String((clientData as any).card_code),
        card_name: String((clientData as any)?.nomeRazaoSocial || ""),
      });
      setLookupStatus("found");
    }
  }, [clientData, form]);

  useEffect(() => {
    const metodoKey = normalizeMetodoKey(metodoPagamento);
    if (!metodoKey) return;

    const optionExists = paymentOptions.some(
      (option) => normalizeMetodoKey(option.value) === metodoKey,
    );

    if (!optionExists) {
      form.setValue("pagamento_metodo", "", {
        shouldValidate: true,
        shouldDirty: true,
      });
      form.setValue("pagamento_parcelas", "", {
        shouldValidate: true,
        shouldDirty: true,
      });
      return;
    }

    if (selectedPaymentOption?.type !== "installment") {
      form.setValue("pagamento_parcelas", "", {
        shouldValidate: true,
        shouldDirty: true,
      });
      return;
    }

    const parcelaAtual = Number(parcelasRaw || 0);
    const parcelaExiste = selectedPaymentOption.installments.some(
      (item) => item.number === parcelaAtual,
    );

    if (!parcelaExiste) {
      form.setValue("pagamento_parcelas", "", {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
  }, [
    paymentOptions,
    metodoPagamento,
    parcelasRaw,
    selectedPaymentOption,
    form,
  ]);

  const buscarCep = async (cep: string) => {
    const cepLimpo = cep.replace(/\D/g, "");
    if (cepLimpo.length !== 8) return;

    setLoadingCep(true);
    try {
      const response = await fetch(
        `https://viacep.com.br/ws/${cepLimpo}/json/`,
      );
      const data = await response.json();

      if (data.erro) {
        toast.error("CEP não encontrado");
        return;
      }

      form.setValue("endereco", data.logradouro || "", {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue("bairro", data.bairro || "", {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue("cidade", data.localidade || "", {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue("uf", data.uf || "", {
        shouldDirty: true,
        shouldValidate: true,
      });

      toast.success("CEP encontrado!");
    } catch (error) {
      toast.error("Erro ao buscar CEP");
    } finally {
      setLoadingCep(false);
    }
  };

  const aplicarClienteLocalNoFormulario = (cliente: LocalClientLookup) => {
    form.setValue("nomeRazaoSocial", cliente.nome || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("email", cliente.email || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("telefone", formatPhone(cliente.telefone || ""), {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("cep", cliente.cep || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("endereco", cliente.logradouro || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("numero", cliente.numero || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("complemento", cliente.complemento || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("bairro", cliente.bairro || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("cidade", cliente.cidade || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue("uf", cliente.uf || "", {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const buscarClienteLocalPorDocumento = async (cpfCnpjValue: string) => {
    const digits = normalizeCpfCnpj(cpfCnpjValue);

    if (!documentoTemTamanhoValido(digits)) {
      setResolvedLocalClient(null);
      setLocalLookupStatus("idle");
      return;
    }

    try {
      setLoadingLocalClientLookup(true);

      const data = await apiFetch(`/api/clientes/documento/${digits}`);

      if (data?.ok && data?.found && data?.cliente) {
        setResolvedLocalClient(data.cliente);
        setLocalLookupStatus("found");
        aplicarClienteLocalNoFormulario(data.cliente);
        return;
      }

      setResolvedLocalClient(null);
      setLocalLookupStatus("not-found");
    } catch (error) {
      console.error(error);
      setResolvedLocalClient(null);
      setLocalLookupStatus("error");
    } finally {
      setLoadingLocalClientLookup(false);
    }
  };

  const buscarClienteSapPorCpfCnpj = async (cpfCnpjValue: string) => {
    const digits = normalizeCpfCnpj(cpfCnpjValue);

    if (digits.length !== 14) {
      setResolvedClient(null);
      setLookupStatus("idle");
      return;
    }

    try {
      setLoadingClientLookup(true);

      const res = await fetch(
        `/api/admin/fidelidade/lookup-client?cpf_cnpj=${digits}`,
      );

      if (!res.ok) {
        throw new Error("Falha ao buscar cliente por CNPJ");
      }

      const data = await res.json();

      if (data?.success && data?.found && data?.client?.card_code) {
        setResolvedClient(data.client);
        setLookupStatus("found");
        return;
      }

      setResolvedClient(null);
      setLookupStatus("not-found");
    } catch (error) {
      console.error(error);
      setResolvedClient(null);
      setLookupStatus("error");
    } finally {
      setLoadingClientLookup(false);
    }
  };

  useEffect(() => {
    const digits = normalizeCpfCnpj(cpfCnpjWatch || "");

    if (!digits) {
      setResolvedLocalClient(null);
      setLocalLookupStatus("idle");
      setResolvedClient(null);
      setLookupStatus("idle");
      return;
    }

    if (!documentoTemTamanhoValido(digits)) {
      setResolvedLocalClient(null);
      setLocalLookupStatus("idle");

      if (digits.length !== 14) {
        setResolvedClient(null);
        setLookupStatus("idle");
      }

      return;
    }

    const timeout = window.setTimeout(() => {
      buscarClienteLocalPorDocumento(digits);

      if (digits.length === 14) {
        buscarClienteSapPorCpfCnpj(digits);
      } else {
        setResolvedClient(null);
        setLookupStatus("idle");
      }
    }, 500);

    return () => window.clearTimeout(timeout);
  }, [cpfCnpjWatch]);

  // ── Demo pre-fill (roda uma vez na montagem se o contexto estiver vazio) ────
  const demoFilled = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: efeito intencional de montagem única
  useEffect(() => {
    if (demoFilled.current || clientData?.cpfCnpj) { demoFilled.current = true; return; }
    demoFilled.current = true;

    if (!selectedProducts?.length) {
      setSelectedProducts([
        { id: 1, Nome: "FlowEdge Mini", PartNumber: "HOS-FE-001",  Imagem: "/assets/products/flowedge-mini.svg", Descricao: "Gateway IoT compacto",        Etiquetas: [], quantidade: 3, valorUnitario: 2400, prazo: "30 dias", total: 7200, precoBase: 2400 },
        { id: 3, Nome: "NexSense T1",   PartNumber: "HOS-NST-003", Imagem: "/assets/products/nexsense-t1.svg",   Descricao: "Sensor de temperatura inline", Etiquetas: [], quantidade: 5, valorUnitario: 480,  prazo: "30 dias", total: 2400, precoBase: 480  },
      ]);
    }

    updateClientData({
      cpfCnpj: "11.222.333/0001-44", nomeRazaoSocial: "TechSpace Coworking Ltda.",
      telefone: "11987654321",        email: "compras@techspace.com.br",
      cep: "01310-100",               endereco: "Av. Paulista",
      bairro: "Bela Vista",           cidade: "São Paulo",           uf: "SP",
      numero: "1000",                 complemento: "10º andar",
      pagamento: "",                  condicao: "",
      modalidade: "local",            frete: "cliente",
      frete_status: "definido",       frete_valor: 0,
      possui_inscricao_estadual: true,
      observacoes: "Pagamento preferencial no início do mês.",
    });

    form.reset({
      cpfCnpj: "11.222.333/0001-44", nomeRazaoSocial: "TechSpace Coworking Ltda.",
      telefone: "(11) 98765-4321",    email: "compras@techspace.com.br",
      cep: "01310-100",               endereco: "Av. Paulista",
      bairro: "Bela Vista",           cidade: "São Paulo",           uf: "SP",
      numero: "1000",                 complemento: "10º andar",
      pagamento_metodo: "",           pagamento_parcelas: "",
      possui_inscricao_estadual: "sim",
      observacoes: "Pagamento preferencial no início do mês.",
      modalidade: "local",            frete: "cliente",
      frete_status: "definido",       frete_valor: 0,
    } as any);
  }, []);

  // Auto-seleciona PIX quando as opções carregam e nenhum método está selecionado
  // biome-ignore lint/correctness/useExhaustiveDependencies: form.setValue é estável (useForm)
  useEffect(() => {
    if (!paymentOptions.length || metodoPagamento) return;
    const pix = paymentOptions.find((o) => normalizeMetodoKey(o.value) === "pix");
    const first = pix ?? paymentOptions[0];
    form.setValue("pagamento_metodo", normalizeMetodoKey(first.value), { shouldValidate: true });
  }, [paymentOptions, metodoPagamento]);

  const onSubmit = (data: FormValues) => {
    if (!selectedProducts || selectedProducts.length === 0) {
      toast.error("Adicione pelo menos um produto antes de continuar");
      return;
    }

    if (!selectedPaymentOption) {
      toast.error("Selecione um método de pagamento válido");
      return;
    }

    let pagamentoFinal = "";
    let paymentMethodCode = "";

    if (selectedPaymentOption.type === "single") {
      paymentMethodCode = selectedPaymentOption.value;

      const metodoKey = normalizeMetodoKey(selectedPaymentOption.value);

      if (metodoKey === "pix") pagamentoFinal = "pix_avista";
      else if (metodoKey === "debito") pagamentoFinal = "debito_avista";
      else pagamentoFinal = metodoKey;
    } else {
      if (!selectedInstallment) {
        toast.error("Selecione a parcela");
        return;
      }

      paymentMethodCode = selectedInstallment.code;

      const metodoKey = normalizeMetodoKey(selectedPaymentOption.value);
      pagamentoFinal = `${metodoKey}_${selectedInstallment.number}x`;
    }

    const freteValorFinal =
      data.frete_status === "sob_cotacao"
        ? 0
        : Number((data as any).frete_valor ?? 0) || 0;

    const pagamentoLabel = selectedInstallment
      ? `${selectedPaymentOption.label} – ${selectedInstallment.number}x`
      : selectedPaymentOption.label;

    const cleanedData = {
      ...(data as any),
      pagamento: pagamentoFinal,
      pagamento_label: pagamentoLabel,
      payment_method_code: paymentMethodCode,
      billing_range_id: currentBillingRangeId,
      card_code: resolvedClient?.card_code || null,
      id_cliente: resolvedLocalClient?.id_cliente || null,
      nome: data.nomeRazaoSocial,
      cpfCnpj: normalizeCpfCnpj(data.cpfCnpj),
      telefone: String(data.telefone || "").replace(/\D/g, ""),
      observacoes: (data.observacoes ?? "").toString().trim(),
      frete_status: data.frete_status,
      frete_valor: freteValorFinal,
      possui_inscricao_estadual: data.possui_inscricao_estadual === "sim",
    };

    updateClientData(cleanedData as any);

    toast.success("Dados salvos com sucesso!");
    navigate("/comercial/propostas/revisao");
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Stepper currentStep={2} />

      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 space-y-2">
            <h1 className="text-3xl font-bold">Dados da Proposta</h1>
            <p className="text-muted-foreground">
              Preencha as informações do cliente e da proposta
            </p>
          </div>

          {/* Demo notice */}
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3.5 text-sm dark:border-indigo-800/40 dark:bg-indigo-950/20">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <div className="space-y-0.5">
              <p className="font-semibold text-indigo-800 dark:text-indigo-300">
                Dados pré-preenchidos para agilizar a demo
              </p>
              <p className="leading-relaxed text-indigo-700/80 dark:text-indigo-400/80">
                Preenchemos o formulário com um cliente fictício (TechSpace Coworking) e dois
                produtos de exemplo para você não perder tempo. Fique à vontade para alterar
                qualquer campo e testar livremente.
              </p>
            </div>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Dados do Cliente</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField
                    control={form.control}
                    name="cpfCnpj"
                    render={({ field }) => {
                      const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
	const digits = e.target.value.replace(/\D/g, "").slice(0, 14); // 🔒 trava em 14

	const valorFormatado = formatCpfCnpj(digits);

	field.onChange(valorFormatado);

	if (!documentoTemTamanhoValido(digits)) {
		setResolvedLocalClient(null);
		setLocalLookupStatus("idle");
	}

	if (digits.length !== 14) {
		setResolvedClient(null);
		setLookupStatus("idle");
	}
};

                      return (
                        <FormItem>
                          <FormLabel>CPF/CNPJ</FormLabel>
                          <FormControl>
                            <Input
                              value={field.value || ""}
                              onChange={handleChange}
                              placeholder="000.000.000-00 ou 00.000.000/0000-00"
                              maxLength={18}
                            />
                          </FormControl>

                          {loadingLocalClientLookup && (
                            <p className="text-xs text-muted-foreground">
                              Buscando cliente cadastrado...
                            </p>
                          )}

                          {!loadingLocalClientLookup &&
                            localLookupStatus === "found" &&
                            resolvedLocalClient && (
                              <p className="text-xs text-emerald-600">
                                Cliente encontrado na base local. Os dados foram
                                preenchidos automaticamente.
                              </p>
                            )}

                          {!loadingLocalClientLookup &&
                            localLookupStatus === "not-found" && (
                              <p className="text-xs text-amber-600">
                                Documento não encontrado na base local. Você
                                pode seguir com o preenchimento manual.
                              </p>
                            )}

                          {!loadingLocalClientLookup &&
                            localLookupStatus === "error" && (
                              <p className="text-xs text-destructive">
                                Não foi possível consultar a base local neste
                                momento.
                              </p>
                            )}

                          {loadingClientLookup && (
                            <p className="text-xs text-muted-foreground">
                              Buscando cliente na base SAP...
                            </p>
                          )}

                          {!loadingClientLookup &&
                            lookupStatus === "found" &&
                            resolvedClient && (
                              <p className="text-xs text-emerald-600">
                                Cliente encontrado na base SAP. CardCode:{" "}
                                <strong>{resolvedClient.card_code}</strong>
                              </p>
                            )}

                          {!loadingClientLookup &&
                            lookupStatus === "not-found" && (
                              <p className="text-xs text-amber-600">
                                CNPJ não encontrado na base SAP. A proposta
                                seguirá sem card_code.
                              </p>
                            )}

                          {!loadingClientLookup && lookupStatus === "error" && (
                            <p className="text-xs text-destructive">
                              Não foi possível consultar o cliente na base SAP
                              neste momento.
                            </p>
                          )}

                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />

                  <FormField
                    control={form.control}
                    name="nomeRazaoSocial"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nome/Razão Social</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Nome completo ou razão social"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="telefone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Telefone</FormLabel>
                          <FormControl>
                            <InputMask
                              mask="(99) 99999-9999"
                              value={field.value || ""}
                              onChange={field.onChange}
                            >
                              {(inputProps: any) => (
                                <Input
                                  {...inputProps}
                                  placeholder="(00) 00000-0000"
                                />
                              )}
                            </InputMask>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>E-mail</FormLabel>
                          <FormControl>
                            <Input
                              type="email"
                              placeholder="email@exemplo.com"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <FormField
                      control={form.control}
                      name="cep"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>CEP</FormLabel>
                          <FormControl>
                            <InputMask
                              mask="99999-999"
                              value={field.value || ""}
                              disabled={loadingCep}
                              onChange={(e) => {
                                field.onChange(e);
                                if (
                                  e.target.value.replace(/\D/g, "").length === 8
                                ) {
                                  buscarCep(e.target.value);
                                }
                              }}
                            >
                              {(inputProps: any) => (
                                <Input
                                  {...inputProps}
                                  placeholder="00000-000"
                                />
                              )}
                            </InputMask>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="endereco"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Endereço</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Rua, Avenida, etc."
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="bairro"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Bairro</FormLabel>
                          <FormControl>
                            <Input placeholder="Bairro" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="cidade"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Cidade</FormLabel>
                          <FormControl>
                            <Input placeholder="Cidade" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="uf"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>UF</FormLabel>
                          <FormControl>
                            <Input placeholder="SP" maxLength={2} {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="numero"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Número</FormLabel>
                          <FormControl>
                            <Input placeholder="123" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="complemento"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Complemento</FormLabel>
                          <FormControl>
                            <Input placeholder="Apto, Sala, etc." {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Pagamento</CardTitle>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
                    <span className="font-medium">
                      Faixa atual da proposta:{" "}
                    </span>
                    <span className="text-muted-foreground">
                      {currentBillingRangeId
                        ? billingRanges.find(
                            (item) => item.id === currentBillingRangeId,
                          )?.name || "Faixa identificada"
                        : "Não foi possível identificar a faixa"}
                    </span>
                  </div>

                  <FormField
                    control={form.control}
                    name="pagamento_metodo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Método de pagamento</FormLabel>
                        <FormControl>
                          {loadingPaymentOptions ? (
                            <div className="rounded-md border p-4 text-sm text-muted-foreground">
                              Carregando formas de pagamento...
                            </div>
                          ) : paymentOptions.length === 0 ? (
                            <div className="rounded-md border p-4 text-sm text-muted-foreground">
                              Nenhuma forma de pagamento ativa encontrada para
                              esta faixa.
                            </div>
                          ) : (
                            <RadioGroup
                              value={field.value}
                              onValueChange={(v) => {
                                field.onChange(v);
                                form.setValue("pagamento_parcelas", "", {
                                  shouldValidate: true,
                                  shouldDirty: true,
                                });
                              }}
                              className="space-y-2"
                            >
                              {paymentOptions.map((option) => {
                                const metodoKey = normalizeMetodoKey(
                                  option.value,
                                );
                                const id = `metodo-${metodoKey}`;

                                return (
                                  <div
                                    key={option.value}
                                    className="flex items-center space-x-2"
                                  >
                                    <RadioGroupItem value={metodoKey} id={id} />
                                    <label
                                      htmlFor={id}
                                      className="cursor-pointer"
                                    >
                                      {option.label}
                                      {option.type === "single" ? (
                                        <span className="ml-2 text-xs text-muted-foreground">
                                          (à vista)
                                        </span>
                                      ) : null}
                                    </label>
                                  </div>
                                );
                              })}
                            </RadioGroup>
                          )}
                        </FormControl>

                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {selectedPaymentOption?.type === "installment" && (
                    <div className="rounded-md border p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="text-sm font-medium">
                          Parcelas em {selectedPaymentOption.label}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          1 a {selectedPaymentOption.installments.length}x
                        </p>
                      </div>

                      <FormField
                        control={form.control}
                        name="pagamento_parcelas"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <RadioGroup
                                value={String(field.value || "")}
                                onValueChange={field.onChange}
                                className="flex flex-col gap-2"
                              >
                                {selectedPaymentOption.installments.map(
                                  (item) => {
                                    const id = `${normalizeMetodoKey(
                                      selectedPaymentOption.value,
                                    )}-${item.number}x`;

                                    return (
                                      <div
                                        key={id}
                                        className="flex items-center space-x-2"
                                      >
                                        <RadioGroupItem
                                          value={String(item.number)}
                                          id={id}
                                        />
                                        <label
                                          htmlFor={id}
                                          className="cursor-pointer"
                                        >
                                          {item.label}
                                        </label>
                                      </div>
                                    );
                                  },
                                )}
                              </RadioGroup>
                            </FormControl>

                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {avisoAnaliseFinanceiro && (
                        <div className="rounded-md border p-3 text-sm bg-muted">
                          <p className="font-medium">Importante</p>
                          <p className="text-muted-foreground">
                            Pagamento parcelado sujeito à análise do financeiro
                            (score, limites e aprovação interna).
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Inscrição Estadual</CardTitle>
                </CardHeader>
                <CardContent>
                  <FormField
                    control={form.control}
                    name="possui_inscricao_estadual"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <RadioGroup
                            value={field.value}
                            onValueChange={field.onChange}
                            className="space-y-2"
                          >
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="sim" id="ie-sim" />
                              <label
                                htmlFor="ie-sim"
                                className="cursor-pointer"
                              >
                                Sim
                              </label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="nao" id="ie-nao" />
                              <label
                                htmlFor="ie-nao"
                                className="cursor-pointer"
                              >
                                Não
                              </label>
                            </div>
                          </RadioGroup>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Observações</CardTitle>
                </CardHeader>
                <CardContent>
                  <FormField
                    control={form.control}
                    name="observacoes"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <Textarea
                            placeholder="Adicione observações sobre a forma de pagamento (Ex: Dias de pagamento, vencimentos, etc.)"
                            className="min-h-[100px]"
                            value={field.value ?? ""}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Modalidade</CardTitle>
                </CardHeader>
                <CardContent>
                  <FormField
                    control={form.control}
                    name="modalidade"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <RadioGroup
                            value={field.value}
                            onValueChange={field.onChange}
                            className="space-y-2"
                          >
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="local" id="local" />
                              <label htmlFor="local" className="cursor-pointer">
                                Local
                              </label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="exworks" id="exworks" />
                              <label
                                htmlFor="exworks"
                                className="cursor-pointer"
                              >
                                Exworks
                              </label>
                            </div>
                          </RadioGroup>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Frete</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField
                    control={form.control}
                    name="frete"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <RadioGroup
                            value={field.value}
                            onValueChange={field.onChange}
                            className="space-y-2"
                          >
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="cliente" id="cliente" />
                              <label
                                htmlFor="cliente"
                                className="cursor-pointer"
                              >
                                Cliente
                              </label>
                            </div>
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem value="teison" id="teison" />
                              <label
                                htmlFor="teison"
                                className="cursor-pointer"
                              >
                                LS Company
                              </label>
                            </div>
                          </RadioGroup>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="frete_status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Status do frete</FormLabel>
                        <FormControl>
                          <RadioGroup
                            value={field.value}
                            onValueChange={(value) => {
                              field.onChange(value);

                              if (value === "sob_cotacao") {
                                form.setValue("frete_valor", 0, {
                                  shouldValidate: true,
                                  shouldDirty: true,
                                });
                              }
                            }}
                            className="space-y-2"
                          >
                            <div className="flex items-center space-x-2">
                              <RadioGroupItem
                                value="definido"
                                id="frete-definido"
                              />
                              <label
                                htmlFor="frete-definido"
                                className="cursor-pointer"
                              >
                                Frete definido
                              </label>
                            </div>

                            <div className="flex items-center space-x-2">
                              <RadioGroupItem
                                value="sob_cotacao"
                                id="frete-cotacao"
                              />
                              <label
                                htmlFor="frete-cotacao"
                                className="cursor-pointer"
                              >
                                Sob cotação
                              </label>
                            </div>
                          </RadioGroup>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="frete_valor"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Valor do frete (R$)</FormLabel>
                        <FormControl>
                          <Input
                            inputMode="numeric"
                            disabled={freteStatus === "sob_cotacao"}
                            placeholder={
                              freteStatus === "sob_cotacao"
                                ? "Sob cotação"
                                : "R$ 0,00"
                            }
                            value={
                              freteStatus === "sob_cotacao"
                                ? ""
                                : formatCurrencyBRL(field.value)
                            }
                            onChange={(e) => {
                              const raw = e.target.value.replace(/\D/g, ""); // só números

                              const numeric = Number(raw) / 100; // transforma em centavos

                              field.onChange(
                                Number.isFinite(numeric) ? numeric : 0,
                              );
                            }}
                          />
                        </FormControl>
                        {freteStatus === "sob_cotacao" && (
                          <p className="text-xs text-muted-foreground">
                            O valor do frete será definido posteriormente e não
                            deve ser interpretado como frete grátis.
                          </p>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              {/* Resumo da proposta */}
              <div className="rounded-xl border bg-card px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Resumo</p>
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    <div>
                      <span className="text-muted-foreground">Produtos: </span>
                      <span className="font-semibold">{formatCurrencyBRL(totalProposta)}</span>
                    </div>
                    {freteStatus === "sob_cotacao" ? (
                      <div>
                        <span className="text-muted-foreground">Frete: </span>
                        <span className="font-medium text-muted-foreground">Sob cotação</span>
                      </div>
                    ) : Number(freteValorWatch) > 0 ? (
                      <div>
                        <span className="text-muted-foreground">Frete: </span>
                        <span className="font-semibold">{formatCurrencyBRL(Number(freteValorWatch))}</span>
                      </div>
                    ) : null}
                    <div>
                      <span className="text-muted-foreground">Total: </span>
                      <span className="font-bold text-foreground">
                        {formatCurrencyBRL(
                          totalProposta + (freteStatus === "sob_cotacao" ? 0 : Number(freteValorWatch) || 0)
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {metodoPagamento && (
                  <div className="shrink-0 rounded-lg border bg-muted/40 px-4 py-2 text-sm text-right">
                    <p className="text-xs text-muted-foreground mb-0.5">Pagamento</p>
                    <p className="font-semibold leading-tight">
                      {selectedPaymentOption?.label ?? metodoPagamento}
                    </p>
                    {parcelasNum > 0 && (
                      <p className="text-xs text-muted-foreground mt-0.5">{parcelasNum}x</p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-between gap-4">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => navigate("/comercial/propostas/produtos")}
                >
                  Voltar
                </Button>
                <Button type="submit" size="lg">
                  Avançar
                </Button>
              </div>
            </form>
          </Form>
        </div>
      </main>

    </div>
  );
};

export default Dados;
