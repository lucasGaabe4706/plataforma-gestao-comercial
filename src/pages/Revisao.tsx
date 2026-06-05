import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Header } from "@/components/Header";
import { Stepper } from "@/components/Stepper";
import { useProposal } from "@/context/ProposalContext";
import { toast } from "sonner";
import {
  Check,
  CreditCard,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  Pencil,
  Truck,
  User,
  Building2,
  X,
} from "lucide-react";
import { formatCpfCnpj, formatPhone, formatCep } from "@/lib/formatters";
import { apiFetch } from "@/lib/apiFetch";
import { formatCurrencyBRL } from "@/lib/formatters";

const badgeColors = [
  "bg-badge-blue/10 text-badge-blue border-badge-blue/20",
  "bg-badge-green/10 text-badge-green border-badge-green/20",
  "bg-badge-orange/10 text-badge-orange border-badge-orange/20",
  "bg-badge-purple/10 text-badge-purple border-badge-purple/20",
];

const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const PLACEHOLDER = `${API}/uploads/usuarios/default-avatar.png`;

const resolveImgSrc = (img?: string) => {
  if (!img) return PLACEHOLDER;

  const clean = String(img).trim();
  if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
  if (clean.startsWith("/assets/")) return clean;

  if (clean.startsWith("/api/uploads/")) {
    return `${API}${clean.replace(/^\/api/, "")}`;
  }

  if (clean.startsWith("/uploads/")) return `${API}${clean}`;
  if (clean.startsWith("uploads/")) return `${API}/${clean}`;

  if (/_\d{10,}/.test(clean)) {
    return `${API}/uploads/fotos/${clean.replace(/^\/+/, "")}`;
  }

  return `/assets/products/${clean.replace(/^\/+/, "")}`;
};

const toNumber = (v: any) => {
  const n = Number(v);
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

const formatBRL = (n: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: 2 });

type BillingRange = {
  id: number;
  name: string;
  min_value: number;
  max_value: number | null;
  discount_percentage: number;
  is_active: boolean;
};

type SimulatedProduct = {
  id: number;
  Nome: string;
  Descricao: string;
  PartNumber: string;
  Imagem: string;
  Etiquetas?: string[];
  quantidade?: number;
  valorUnitario?: number;
  prazo?: string;
  total?: number;

  precoBase?: number;
  precoMinimo?: number;
  estoque?: number;
  emTransito?: number;
  emNegociacao?: number;
  reservados?: number;

  pricing?: {
    precoTotalBruto: number;
    descontoFaixa: number;
    bonusFidelidade: number;
    bonusCampanha: number;
    descontoFormaPagamento: number;
    acrescimoFormaPagamento: number;
    descontoIE: number;
    precoTotalFinal: number;
    precoFinalUnitario: number;
    paymentMethodCode: string;
    paymentAdjustmentType: string;
    paymentAdjustmentPercentage: number;
  };
};

type ReviewProduct = SimulatedProduct & {
  precoOriginal: number;
  precoSolicitado: number;
  totalOriginal: number;
  totalSolicitado: number;
  alterado: boolean;
  reduziuPreco: boolean;
};

const Revisao = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const substituir = searchParams.get("substituir");
  const { selectedProducts, clientData, resetProposal, usuario, origemOrcamentoId } =
    useProposal();

  const [isLoadingPDF, setIsLoadingPDF] = useState(false);
  const [isLoadingPricing, setIsLoadingPricing] = useState(false);
  const [simulatedProducts, setSimulatedProducts] = useState<
    SimulatedProduct[]
  >([]);
  const [billingRanges, setBillingRanges] = useState<BillingRange[]>([]);

  const [manualPriceOverrides, setManualPriceOverrides] = useState<
    Record<number, number>
  >({});
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [editingProductValue, setEditingProductValue] = useState("");

  const [isEditingTotal, setIsEditingTotal] = useState(false);
  const [manualTotalOverride, setManualTotalOverride] = useState<number | null>(
    null,
  );
  const [editingTotalValue, setEditingTotalValue] = useState("");

  const freteStatus = String((clientData as any)?.frete_status || "definido");
  const freteValor = toNumber((clientData as any)?.frete_valor ?? 0);
  const freteExibicao = freteStatus === "sob_cotacao" ? 0 : freteValor;
  const clientCardCode = String((clientData as any)?.card_code || "").trim();

  const valorFaturamento = useMemo(() => {
    return selectedProducts.reduce((sum, product) => {
      const quantidade = toNumber(product.quantidade || 0);
      const valorUnitario = toNumber(product.valorUnitario || 0);
      const total = toNumber(product.total || quantidade * valorUnitario);
      return sum + total;
    }, 0);
  }, [selectedProducts]);

  useEffect(() => {
    const fetchBillingRanges = async () => {
      try {
        const data = await apiFetch("/api/pricing/ranges");

        const normalized = Array.isArray(data)
          ? data
              .map((item: any) => ({
                id: Number(item.id),
                name: String(item.name || ""),
                min_value: Number(item.min_value || 0),
                max_value:
                  item.max_value === null || item.max_value === undefined
                    ? null
                    : Number(item.max_value),
                discount_percentage: Number(item.discount_percentage || 0),
                is_active: Boolean(item.is_active),
              }))
              .filter((item: BillingRange) => item.is_active)
              .sort(
                (a: BillingRange, b: BillingRange) => a.min_value - b.min_value,
              )
          : [];

        setBillingRanges(normalized);
      } catch (error) {
        console.error("Erro ao carregar billing_ranges:", error);
        setBillingRanges([]);
      }
    };

    fetchBillingRanges();
  }, []);

  const progressoFaixa = useMemo(() => {
    const valorAtual = toNumber(valorFaturamento);

    if (!billingRanges.length) {
      return {
        valorAtual,
        inicioFaixaAtual: 0,
        proximaFaixa: null as number | null,
        falta: 0,
        percentual: 0,
        label: "Não foi possível carregar as faixas de desconto.",
        jaNaUltimaFaixa: false,
        temFaixas: false,
        nomeFaixaAtual: "",
        descontoFaixaAtual: 0,
      };
    }

    const rangesOrdenadas = [...billingRanges].sort(
      (a, b) => a.min_value - b.min_value,
    );

    const faixaAtual =
      rangesOrdenadas.find((range) => {
        const min = toNumber(range.min_value);
        const max = range.max_value === null ? null : toNumber(range.max_value);

        if (max === null) {
          return valorAtual >= min;
        }

        return valorAtual >= min && valorAtual <= max;
      }) || rangesOrdenadas[0];

    const indexFaixaAtual = rangesOrdenadas.findIndex(
      (range) => range.id === faixaAtual.id,
    );

    const proximaRange =
      indexFaixaAtual >= 0 ? rangesOrdenadas[indexFaixaAtual + 1] : null;

    if (!proximaRange) {
      const inicioFaixaAtual = toNumber(faixaAtual.min_value);

      return {
        valorAtual,
        inicioFaixaAtual,
        proximaFaixa: null,
        falta: 0,
        percentual: 100,
        label: "Você já atingiu a melhor faixa de desconto disponível.",
        jaNaUltimaFaixa: true,
        temFaixas: true,
        nomeFaixaAtual: faixaAtual.name,
        descontoFaixaAtual: toNumber(faixaAtual.discount_percentage),
      };
    }

    const inicioFaixaAtual = toNumber(faixaAtual.min_value);
    const inicioProximaFaixa = toNumber(proximaRange.min_value);
    const falta = Math.max(0, inicioProximaFaixa - valorAtual);

    const tamanhoFaixa = Math.max(1, inicioProximaFaixa - inicioFaixaAtual);
    const percorrido = Math.max(0, valorAtual - inicioFaixaAtual);
    const percentual = Math.max(
      0,
      Math.min(100, (percorrido / tamanhoFaixa) * 100),
    );

    return {
      valorAtual,
      inicioFaixaAtual,
      proximaFaixa: inicioProximaFaixa,
      falta,
      percentual,
      label: `Faltam R$ ${formatBRL(
        falta,
      )} para alcançar a próxima faixa de desconto.`,
      jaNaUltimaFaixa: false,
      temFaixas: true,
      nomeFaixaAtual: faixaAtual.name,
      descontoFaixaAtual: toNumber(faixaAtual.discount_percentage),
    };
  }, [valorFaturamento, billingRanges]);

  useEffect(() => {
    const simularProdutos = async () => {
      if (!selectedProducts.length) {
        setSimulatedProducts([]);
        return;
      }

      const paymentMethodCode = String(
        (clientData as any)?.payment_method_code || "",
      ).trim();

      if (!paymentMethodCode) {
        setSimulatedProducts(
          selectedProducts.map((product) => ({
            ...product,
            total:
              toNumber(product.total) ||
              toNumber(product.quantidade) * toNumber(product.valorUnitario),
          })),
        );
        return;
      }

      try {
        setIsLoadingPricing(true);

        const possuiIE = Boolean(
          (clientData as any)?.possui_inscricao_estadual === true,
        );

        const results = await Promise.all(
          selectedProducts.map(async (product) => {
            const payload = {
              id_produto: product.id,
              quantidade: toNumber(product.quantidade || 0),
              valor_faturamento: valorFaturamento,
              card_code: clientCardCode || null,
              payment_method_code: paymentMethodCode,
              possui_inscricao_estadual: possuiIE,
            };

            const response = await apiFetch("/api/pricing/simulate", {
              method: "POST",
              body: JSON.stringify(payload),
            });

            const calculo = response?.calculo || {};

            return {
              ...product,
              valorUnitario: toNumber(calculo.precoFinalUnitario),
              total: toNumber(calculo.precoTotalFinal),
              pricing: {
                precoTotalBruto: toNumber(calculo.precoTotalBruto),
                descontoFaixa: toNumber(calculo.descontoFaixa),
                bonusFidelidade: toNumber(calculo.bonusFidelidade),
                bonusCampanha: toNumber(calculo.bonusCampanha),
                descontoFormaPagamento: toNumber(
                  calculo.descontoFormaPagamento,
                ),
                acrescimoFormaPagamento: toNumber(
                  calculo.acrescimoFormaPagamento,
                ),
                descontoIE: toNumber(calculo.descontoIE),
                precoTotalFinal: toNumber(calculo.precoTotalFinal),
                precoFinalUnitario: toNumber(calculo.precoFinalUnitario),
                paymentMethodCode: String(calculo.paymentMethodCode || ""),
                paymentAdjustmentType: String(
                  calculo.paymentAdjustmentType || "",
                ),
                paymentAdjustmentPercentage: toNumber(
                  calculo.paymentAdjustmentPercentage,
                ),
              },
            } as SimulatedProduct;
          }),
        );

        setSimulatedProducts(results);
      } catch (error: any) {
        console.error("Erro ao simular preços:", error);
        toast.error(
          error?.message || "Não foi possível simular os preços da proposta.",
        );

        setSimulatedProducts(
          selectedProducts.map((product) => ({
            ...product,
            total:
              toNumber(product.total) ||
              toNumber(product.quantidade) * toNumber(product.valorUnitario),
          })),
        );
      } finally {
        setIsLoadingPricing(false);
      }
    };

    simularProdutos();
  }, [selectedProducts, clientData, valorFaturamento, clientCardCode]);

  const reviewProducts = useMemo<ReviewProduct[]>(() => {
    return simulatedProducts.map((product) => {
      const quantidade = toNumber(product.quantidade);
      const precoOriginal = toNumber(product.valorUnitario);
      const totalOriginal =
        toNumber(product.total) || quantidade * precoOriginal;

      const override = manualPriceOverrides[product.id];
      const possuiOverride =
        override !== undefined && Math.abs(override - precoOriginal) > 0.0001;

      const precoSolicitado = possuiOverride ? override : precoOriginal;
      const totalSolicitado = quantidade * precoSolicitado;

      return {
        ...product,
        valorUnitario: precoSolicitado,
        total: totalSolicitado,
        precoOriginal,
        precoSolicitado,
        totalOriginal,
        totalSolicitado,
        alterado: possuiOverride,
        reduziuPreco: precoSolicitado < precoOriginal,
      };
    });
  }, [simulatedProducts, manualPriceOverrides]);

  const subtotalOriginal = useMemo(() => {
    return reviewProducts.reduce(
      (sum, product) => sum + toNumber(product.totalOriginal),
      0,
    );
  }, [reviewProducts]);

  const subtotalEditado = useMemo(() => {
    return reviewProducts.reduce(
      (sum, product) => sum + toNumber(product.totalSolicitado),
      0,
    );
  }, [reviewProducts]);

  const totalGeralOriginal = subtotalOriginal + freteExibicao;
  const totalCalculadoEditado = subtotalEditado + freteExibicao;

  const totalGeral = useMemo(() => {
    return manualTotalOverride !== null
      ? manualTotalOverride
      : totalCalculadoEditado;
  }, [manualTotalOverride, totalCalculadoEditado]);

  const possuiItensEditados = useMemo(() => {
    return reviewProducts.some((product) => product.alterado);
  }, [reviewProducts]);

  const totalFoiEditadoManual = useMemo(() => {
    return (
      manualTotalOverride !== null &&
      Math.abs(manualTotalOverride - totalCalculadoEditado) > 0.0001
    );
  }, [manualTotalOverride, totalCalculadoEditado]);

  const possuiReducaoPreco = useMemo(() => {
    return reviewProducts.some((product) => product.reduziuPreco);
  }, [reviewProducts]);

  const totalFoiReduzidoManual = useMemo(() => {
    return (
      manualTotalOverride !== null &&
      manualTotalOverride < totalCalculadoEditado - 0.0001
    );
  }, [manualTotalOverride, totalCalculadoEditado]);

  const possuiEdicaoManual = possuiItensEditados || totalFoiEditadoManual;
  const exigeAprovacao = possuiReducaoPreco || totalFoiReduzidoManual;

  const pagamentoLabel = useMemo(() => {
    const paymentMethodCode = String(
      (clientData as any)?.payment_method_code || "",
    ).trim();

    if (paymentMethodCode) {
      return paymentMethodCode.replace(/_/g, " ");
    }

    return String(clientData.pagamento || "");
  }, [clientData]);

  const iniciarEdicaoProduto = (product: ReviewProduct) => {
    setEditingProductId(product.id);
    setEditingProductValue(
      String(product.precoSolicitado.toFixed(2)).replace(".", ","),
    );
  };

  const cancelarEdicaoProduto = () => {
    setEditingProductId(null);
    setEditingProductValue("");
  };

  const salvarEdicaoProduto = (product: ReviewProduct) => {
    const novoValor = Number(editingProductValue || 0);

    if (novoValor <= 0) {
      toast.error("Informe um valor unitário válido.");
      return;
    }

    setManualPriceOverrides((prev) => ({
      ...prev,
      [product.id]: novoValor,
    }));

    setEditingProductId(null);
    setEditingProductValue("");
  };

  const resetarEdicaoProduto = (product: ReviewProduct) => {
    setManualPriceOverrides((prev) => {
      const clone = { ...prev };
      delete clone[product.id];
      return clone;
    });
  };

  const iniciarEdicaoTotal = () => {
    setIsEditingTotal(true);
    setEditingTotalValue(String(totalGeral.toFixed(2)).replace(".", ","));
  };

  const cancelarEdicaoTotal = () => {
    setIsEditingTotal(false);
    setEditingTotalValue("");
  };

  const salvarEdicaoTotal = () => {
    const novoValor = parseInputNumber(editingTotalValue);

    if (novoValor <= 0) {
      toast.error("Informe um total geral válido.");
      return;
    }

    setManualTotalOverride(novoValor);
    setIsEditingTotal(false);
    setEditingTotalValue("");
  };

  const resetarEdicaoTotal = () => {
    setManualTotalOverride(null);
    setIsEditingTotal(false);
    setEditingTotalValue("");
  };

  const gerarPDF = async (numero_proposta: string) => {
    try {
      setIsLoadingPDF(true);

      const urlPDF = `${window.location.origin}/print-proposta`;

      // ── MODO MOCK ── sem backend Puppeteer: preenche localStorage e abre o template
      if (import.meta.env.VITE_USE_MOCK === "true") {
        const resumoMock = {
          totalBruto: reviewProducts.reduce((a, p) => a + toNumber(p.pricing?.precoTotalBruto), 0),
          descontoFaixa: reviewProducts.reduce((a, p) => a + toNumber(p.pricing?.descontoFaixa), 0),
          bonusFidelidade: reviewProducts.reduce((a, p) => a + toNumber(p.pricing?.bonusFidelidade), 0),
          bonusCampanha: reviewProducts.reduce((a, p) => a + toNumber(p.pricing?.bonusCampanha), 0),
          descontoPagamento: reviewProducts.reduce((a, p) => a + toNumber(p.pricing?.descontoFormaPagamento), 0),
          acrescimoPagamento: reviewProducts.reduce((a, p) => a + toNumber(p.pricing?.acrescimoFormaPagamento), 0),
          descontoIE: reviewProducts.reduce((a, p) => a + toNumber(p.pricing?.descontoIE), 0),
          subtotal: subtotalEditado,
          frete: freteExibicao,
          freteStatus,
          totalGeral,
        };
        const mockLP: Record<string, string> = {
          numero_proposta: numero_proposta || "",
          nome_vendedor: usuario?.nome || JSON.parse(localStorage.getItem("usuario") || "{}")?.nome || "",
          frete_valor: String(freteValor),
          frete_status: freteStatus,
          resumoCalculos: JSON.stringify(resumoMock),
          selectedProducts: JSON.stringify(
            reviewProducts.map((p) => ({ ...p, valorUnitario: p.precoSolicitado, total: p.totalSolicitado }))
          ),
          clientData: JSON.stringify({ ...clientData, frete_valor: freteValor, frete_status: freteStatus }),
        };
        Object.entries(mockLP).forEach(([k, v]) => localStorage.setItem(k, v));
        window.open(urlPDF, "_blank");
        return true;
      }
      const resumoCalculos = {
        totalBruto: reviewProducts.reduce(
          (acc, p) => acc + toNumber(p.pricing?.precoTotalBruto),
          0,
        ),

        descontoFaixa: reviewProducts.reduce(
          (acc, p) => acc + toNumber(p.pricing?.descontoFaixa),
          0,
        ),

        bonusFidelidade: reviewProducts.reduce(
          (acc, p) => acc + toNumber(p.pricing?.bonusFidelidade),
          0,
        ),

        bonusCampanha: reviewProducts.reduce(
          (acc, p) => acc + toNumber(p.pricing?.bonusCampanha),
          0,
        ),

        descontoPagamento: reviewProducts.reduce(
          (acc, p) => acc + toNumber(p.pricing?.descontoFormaPagamento),
          0,
        ),

        acrescimoPagamento: reviewProducts.reduce(
          (acc, p) => acc + toNumber(p.pricing?.acrescimoFormaPagamento),
          0,
        ),

        descontoIE: reviewProducts.reduce(
          (acc, p) => acc + toNumber(p.pricing?.descontoIE),
          0,
        ),

        subtotal: subtotalEditado,
        frete: freteExibicao,
        freteStatus,
        totalGeral,
      };
      const localStorageData = {
        theme: localStorage.getItem("theme") || "light",
        user: localStorage.getItem("user") || JSON.stringify({}),
        numero_proposta,
        nome_vendedor:
          usuario?.nome ||
          JSON.parse(localStorage.getItem("user") || "{}")?.nome ||
          "",
        frete_valor: String(freteValor),
        frete_status: freteStatus,
        resumoCalculos: JSON.stringify(resumoCalculos),
        importacoes: JSON.stringify(
          reviewProducts.map((p) => ({
            id: p.id,
            produtos: [
              {
                id: p.id,
                nome: p.Nome,
                partNumber: p.PartNumber,
                descricao: p.Descricao,
                imagem: p.Imagem,
                quantidade: p.quantidade,
                valorUnitario: p.precoSolicitado,
                prazo: p.prazo,
                etiquetas: p.Etiquetas || [],
              },
            ],
          })),
        ),
        selectedProducts: JSON.stringify(
          reviewProducts.map((p) => ({
            ...p,
            valorUnitario: p.precoSolicitado,
            total: p.totalSolicitado,
          })),
        ),
        clientData: JSON.stringify({
          ...clientData,
          frete_valor: freteValor,
          frete_status: freteStatus,
        }),
      };

      const response = await fetch("/api/pdf/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: urlPDF,
          fileName: `Proposta-${clientData.nomeRazaoSocial || "sem-nome"}.pdf`,
          localStorageData,
        }),
      });

      if (!response.ok) {
        toast.error("Erro ao gerar PDF no servidor");
        return false;
      }

      const blob = await response.blob();

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Proposta-${clientData.nomeRazaoSocial || "sem-nome"}.pdf`;
      link.click();
      window.URL.revokeObjectURL(url);

      const formData = new FormData();
      formData.append("pdf", blob, `Proposta-${numero_proposta}.pdf`);
      formData.append("numero_proposta", numero_proposta);

      const token = localStorage.getItem("token");
      const uploadEndpoint = substituir ? "/api/propostas/replace-pdf" : "/api/propostas/upload-pdf";
      await fetch(uploadEndpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      toast.success("PDF gerado com sucesso!");

      if (substituir) {
        navigate("/comercial/propostas");
        return true;
      }
      return true;
    } catch (error) {
      console.error(error);
      toast.error("Erro inesperado ao gerar PDF");
      return false;
    } finally {
      setIsLoadingPDF(false);
    }
  };

  const handleSalvarProposta = async () => {
    try {
      const produtosPayload = reviewProducts.map((product) => ({
        id: product.id,
        Nome: product.Nome,
        Descricao: product.Descricao,
        PartNumber: product.PartNumber,
        Imagem: product.Imagem,
        Etiquetas: product.Etiquetas || [],
        quantidade: toNumber(product.quantidade),
        valorUnitario: product.precoSolicitado,
        prazo: product.prazo,
        total: product.totalSolicitado,

        precoBase: toNumber(product.precoBase ?? product.precoOriginal),
        precoOriginal: product.precoOriginal,
        precoSolicitado: product.precoSolicitado,
        totalOriginal: product.totalOriginal,
        totalSolicitado: product.totalSolicitado,
        alterado: product.alterado,
        pricing: product.pricing,
      }));

      const body = {
        id_produto_principal: reviewProducts[0]?.id || null,

        cliente: {
          nome: clientData.nomeRazaoSocial,
          cpfCnpj: clientData.cpfCnpj,
          email: clientData.email,
          telefone: clientData.telefone,
          cep: clientData.cep,
          endereco: clientData.endereco,
          numero: clientData.numero,
          complemento: clientData.complemento,
          bairro: clientData.bairro,
          cidade: clientData.cidade,
          uf: clientData.uf,
        },

        condicoes: {
          pagamento: clientData.pagamento,
          modalidade: clientData.modalidade,
          frete: clientData.frete,
          frete_status: freteStatus,
          frete_valor: freteValor,
          condicao: clientData.condicao || "",
          observacoes: (clientData as any)?.observacoes || "",
        },

        valores: {
          original: totalGeralOriginal,
          final: totalGeral,
          subtotal: subtotalEditado,
          subtotalOriginal: subtotalOriginal,
          frete_valor: freteValor,
          frete_status: freteStatus,
        },

        produtos: produtosPayload,

        possuiEdicaoManual,
        exigeAprovacao,
        valorTotalOriginal: totalGeralOriginal,
        valorTotalEditado: totalGeral,

        ...(origemOrcamentoId ? { id_orcamento_origem: origemOrcamentoId } : {}),
      };

      console.log("🔎 usuario no Revisao:", usuario);
      console.log("🔎 body final da proposta:", body);

      const result = await apiFetch("/api/propostas", {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (result?.status === "em_aprovacao") {
        toast.success("Proposta enviada para aprovação com sucesso!");
      } else {
        toast.success("Proposta salva com sucesso!");
      }

      return {
        id_proposta: result.id_proposta,
        numero_proposta: result.numero_proposta,
        status: result.status,
      };
    } catch (error: any) {
      console.error("Erro ao salvar proposta:", error);
      toast.error(error.message || "Erro inesperado ao salvar.");
      return null;
    }
  };

  const handleFinalizarProposta = async () => {
    if (isLoadingPDF || isLoadingPricing) return;

    const result = await handleSalvarProposta();
    if (!result) return;

    // 🚨 NOVA REGRA
    // Só gera PDF se NÃO estiver em aprovação
    if (result.status === "em_aprovacao") {
      toast.success("Proposta enviada para aprovação com sucesso!");
    } else {
      const ok = await gerarPDF(result.numero_proposta);
      if (!ok) return;

      toast.success("Proposta salva e PDF gerado com sucesso!");
    }

    resetProposal();
    navigate("/comercial/area-vendedor");
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Stepper currentStep={3} />

      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="space-y-2">
            <h1 className="text-3xl font-bold">Revisão da Proposta</h1>
            <p className="text-muted-foreground">
              Confira os dados antes de concluir a proposta
            </p>
          </div>

          {exigeAprovacao && (
            <Card className="border-amber-300 bg-amber-50">
              <CardContent className="pt-6">
                <p className="text-sm font-medium text-amber-900">
                  Esta proposta possui edição manual de preço.
                </p>
                <p className="mt-1 text-sm text-amber-800">
                  Ao concluir, ela será enviada para aprovação e não seguirá
                  diretamente para geração de PDF.
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="pt-6 space-y-3">
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Progresso para a próxima faixa de desconto
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {progressoFaixa.label}
                  </p>

                  {progressoFaixa.temFaixas && (
                    <p className="text-xs text-muted-foreground">
                      Faixa atual:{" "}
                      <span className="font-medium text-foreground">
                        {progressoFaixa.nomeFaixaAtual}
                      </span>{" "}
                      • Desconto atual:{" "}
                      <span className="font-medium text-foreground">
                        {(progressoFaixa.descontoFaixaAtual * 100).toFixed(0)}%
                      </span>
                    </p>
                  )}
                </div>

                <div className="text-sm text-muted-foreground">
                  Faturamento atual:{" "}
                  <span className="font-semibold text-foreground">
                    R$ {formatBRL(progressoFaixa.valorAtual)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${progressoFaixa.percentual}%` }}
                  />
                </div>

                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>R$ {formatBRL(progressoFaixa.inicioFaixaAtual)}</span>
                  <span>
                    {progressoFaixa.proximaFaixa
                      ? `Próxima faixa: R$ ${formatBRL(
                          progressoFaixa.proximaFaixa,
                        )}`
                      : "Última faixa atingida"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Produtos Selecionados
              </CardTitle>
              <CardDescription>
                {reviewProducts.length} produto(s) na proposta
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {isLoadingPricing && (
                <div className="rounded-md border bg-muted/40 p-4 text-sm flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Simulando preços pela Price Engine...
                </div>
              )}

              {reviewProducts.map((product, index) => (
                <div key={product.id || index}>
                  {index > 0 && <Separator className="my-6" />}
                  <div className="flex gap-4">
                    <div className="w-24 h-24 bg-muted rounded-md overflow-hidden flex-shrink-0">
                      <img
                        src={resolveImgSrc(product.Imagem)}
                        alt={product.Nome}
                        className="w-full h-full object-contain bg-white"
                        onError={(e) => {
                          const img = e.currentTarget;
                          img.onerror = null;
                          img.src = PLACEHOLDER;
                        }}
                      />
                    </div>

                    <div className="flex-1 space-y-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-lg">
                            {product.Nome}
                          </h3>

                          {product.alterado && (
                            <Badge
                              variant="outline"
                              className="border-amber-300 bg-amber-50 text-amber-800"
                            >
                              Preço alterado
                            </Badge>
                          )}
                        </div>

                        <p className="text-sm text-muted-foreground">
                          {product.Descricao}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          PartNumber: {product.PartNumber}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {product.Etiquetas?.map((etiqueta, idx) => (
                          <Badge
                            key={idx}
                            variant="outline"
                            className={badgeColors[idx % badgeColors.length]}
                          >
                            {etiqueta}
                          </Badge>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground">Quantidade</p>
                          <p className="font-medium">{product.quantidade}</p>
                        </div>

                        <div>
                          <p className="text-muted-foreground">
                            Valor Unitário
                          </p>

                          {editingProductId === product.id ? (
                            <div className="mt-1 space-y-2">
                              <Input
	inputMode="numeric"
	value={
		editingProductValue
			? formatCurrencyBRL(Number(editingProductValue))
			: ""
	}
	onChange={(e) => {
		const raw = e.target.value.replace(/\D/g, "");

		const numeric = Number(raw) / 100;

		setEditingProductValue(
			Number.isFinite(numeric) ? numeric.toString() : "0"
		);
	}}
	placeholder="R$ 0,00"
/>
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => salvarEdicaoProduto(product)}
                                >
                                  <Check className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={cancelarEdicaoProduto}
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-1 space-y-1">
                              <div className="flex items-center gap-2">
                                <p
                                  className={`font-medium ${
                                    product.alterado ? "text-amber-700" : ""
                                  }`}
                                >
                                  R$ {formatBRL(product.precoSolicitado)}
                                </p>

                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => iniciarEdicaoProduto(product)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>

                                {product.alterado && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                    onClick={() =>
                                      resetarEdicaoProduto(product)
                                    }
                                  >
                                    Resetar
                                  </Button>
                                )}
                              </div>

                              {product.alterado && (
                                <p className="text-xs text-muted-foreground">
                                  Original: R${" "}
                                  {formatBRL(product.precoOriginal)}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        <div>
                          <p className="text-muted-foreground">Prazo</p>
                          <p className="font-medium">{product.prazo}</p>
                        </div>

                        <div>
                          <p className="text-muted-foreground">Total</p>
                          <p
                            className={`font-semibold ${
                              product.alterado
                                ? "text-amber-700"
                                : "text-primary"
                            }`}
                          >
                            R$ {formatBRL(product.totalSolicitado)}
                          </p>

                          {product.alterado && (
                            <p className="text-xs text-muted-foreground mt-1">
                              Original: R$ {formatBRL(product.totalOriginal)}
                            </p>
                          )}
                        </div>
                      </div>

                      {product.pricing && (
                        <div className="rounded-md border bg-muted/30 p-3 text-sm space-y-1">
                          <div className="flex justify-between gap-4">
                            <span className="text-muted-foreground">
                              Total bruto
                            </span>
                            <span>
                              R$ {formatBRL(product.pricing.precoTotalBruto)}
                            </span>
                          </div>

                          {product.pricing.descontoFaixa > 0 && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">
                                Desconto faixa
                              </span>
                              <span>
                                - R$ {formatBRL(product.pricing.descontoFaixa)}
                              </span>
                            </div>
                          )}

                          {product.pricing.bonusFidelidade > 0 && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">
                                Fidelidade
                              </span>
                              <span>
                                - R${" "}
                                {formatBRL(product.pricing.bonusFidelidade)}
                              </span>
                            </div>
                          )}

                          {product.pricing.bonusCampanha > 0 && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">
                                Campanha
                              </span>
                              <span>
                                - R$ {formatBRL(product.pricing.bonusCampanha)}
                              </span>
                            </div>
                          )}

                          {product.pricing.descontoFormaPagamento > 0 && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">
                                Desconto forma pagamento
                              </span>
                              <span>
                                - R${" "}
                                {formatBRL(
                                  product.pricing.descontoFormaPagamento,
                                )}
                              </span>
                            </div>
                          )}

                          {product.pricing.acrescimoFormaPagamento > 0 && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">
                                Acréscimo forma pagamento
                              </span>
                              <span>
                                + R${" "}
                                {formatBRL(
                                  product.pricing.acrescimoFormaPagamento,
                                )}
                              </span>
                            </div>
                          )}

                          {product.pricing.descontoIE > 0 && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">
                                Desconto IE
                              </span>
                              <span>
                                - R$ {formatBRL(product.pricing.descontoIE)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              <Separator className="my-6" />

              <div className="flex justify-end">
                <div className="w-full max-w-sm space-y-2 text-right">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <div className="text-right">
                      <span className="font-medium">
                        R$ {formatBRL(subtotalEditado)}
                      </span>
                      {possuiItensEditados && (
                        <p className="text-xs text-muted-foreground">
                          Original: R$ {formatBRL(subtotalOriginal)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Frete</span>
                    <span className="font-medium">
                      {freteStatus === "sob_cotacao"
                        ? "Sob cotação"
                        : `R$ ${formatBRL(freteExibicao)}`}
                    </span>
                  </div>

                  <Separator />

                  <div className="flex justify-between items-start gap-3">
                    <span className="text-sm text-muted-foreground pt-1">
                      Total Geral
                    </span>

                    <div className="text-right">
                      {isEditingTotal ? (
                        <div className="space-y-2">
                          <Input
                            value={editingTotalValue}
                            onChange={(e) =>
                              setEditingTotalValue(e.target.value)
                            }
                            placeholder="Ex.: 95000,00"
                            className="text-right"
                          />
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={salvarEdicaoTotal}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={cancelarEdicaoTotal}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-center justify-end gap-2">
                            <span
                              className={`text-2xl font-bold ${
                                totalFoiEditadoManual
                                  ? "text-amber-700"
                                  : "text-primary"
                              }`}
                            >
                              R$ {formatBRL(totalGeral)}
                            </span>
                          </div>

                          {(possuiItensEditados || totalFoiEditadoManual) && (
                            <p className="text-xs text-muted-foreground mt-1">
                              Original: R$ {formatBRL(totalGeralOriginal)}
                            </p>
                          )}

                          {totalFoiEditadoManual && (
                            <div className="mt-2 flex justify-end">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={resetarEdicaoTotal}
                              >
                                Resetar total
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Dados do Cliente
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="flex items-start gap-3">
                    <Building2 className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Nome/Razão Social
                      </p>
                      <p className="font-medium">
                        {clientData.nomeRazaoSocial}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <FileText className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">CPF/CNPJ</p>
                      <p className="font-medium">
                        {formatCpfCnpj(clientData.cpfCnpj)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Mail className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">E-mail</p>
                      <p className="font-medium">{clientData.email}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Phone className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">Telefone</p>
                      <p className="font-medium">
                        {formatPhone(clientData.telefone)}
                      </p>
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">
                      Endereço
                    </p>
                    <p className="font-medium">
                      {clientData.endereco}, {clientData.numero}
                      {clientData.complemento && ` - ${clientData.complemento}`}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {clientData.bairro} - {clientData.cidade}/{clientData.uf}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      CEP: {formatCep(clientData.cep)}
                    </p>
                  </div>
                </div>

                <Separator />

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="flex items-start gap-3">
                    <CreditCard className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">Pagamento</p>
                      <p className="font-medium">{pagamentoLabel}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Package className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Modalidade
                      </p>
                      <p className="font-medium capitalize">
                        {clientData.modalidade}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Truck className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">Frete</p>
                      <p className="font-medium capitalize">
                        {clientData.frete}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {freteStatus === "sob_cotacao"
                          ? "Valor: Sob cotação"
                          : `Valor: R$ ${formatBRL(freteExibicao)}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <FileText className="h-5 w-5 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Inscrição Estadual
                      </p>
                      <p className="font-medium">
                        {(clientData as any)?.possui_inscricao_estadual
                          ? "Sim"
                          : "Não"}
                      </p>
                    </div>
                  </div>
                </div>

                {clientData.condicao && (
                  <>
                    <Separator />
                    <div>
                      <p className="text-sm text-muted-foreground mb-2">
                        Condição
                      </p>
                      <p className="text-sm whitespace-pre-wrap">
                        {clientData.condicao}
                      </p>
                    </div>
                  </>
                )}

                {(clientData as any)?.observacoes && (
                  <>
                    <Separator />
                    <div>
                      <p className="text-sm text-muted-foreground mb-2">
                        Observações
                      </p>
                      <p className="text-sm whitespace-pre-wrap">
                        {(clientData as any).observacoes}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-between gap-4">
            <Button
              variant="outline"
              size="lg"
              onClick={() => navigate("/comercial/propostas/dados")}
            >
              Voltar
            </Button>

            <Button
              size="lg"
              onClick={handleFinalizarProposta}
              disabled={isLoadingPDF || isLoadingPricing}
              className="gap-2"
            >
              {isLoadingPDF ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Gerando PDF...
                </>
              ) : isLoadingPricing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Calculando preços...
                </>
              ) : exigeAprovacao ? (
                <>
                  <FileText className="h-5 w-5" />
                  Enviar para Aprovação
                </>
              ) : (
                <>
                  <FileText className="h-5 w-5" />
                  Gerar PDF
                </>
              )}
            </Button>
          </div>
        </div>
      </main>

    </div>
  );
};

export default Revisao;
