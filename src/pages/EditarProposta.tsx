import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiFetch } from "@/lib/apiFetch";
import { formatCpfCnpj } from "@/lib/formatters";
import { useProposal } from "@/context/ProposalContext";
import { toast } from "sonner";
import {
  Card, CardContent, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Trash2, Plus, AlertTriangle, Save, FileText, ChevronLeft } from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

interface BillingRange {
  id: number;
  name: string;
  min_value: number;
  max_value: number | null;
  discount_percentage: number;
  is_active: boolean;
}

interface PaymentInstallment {
  number: number;
  code: string;
  label: string;
  adjustment_type: "discount" | "markup";
  adjustment_percentage: number;
}

interface PaymentOption {
  label: string;
  value: string;
  type: "single" | "installment";
  adjustment_type: "discount" | "markup" | null;
  adjustment_percentage: number | null;
  installments: PaymentInstallment[];
}

interface ItemProposta {
  id_item?: number;
  id_produto: number | null;
  nome_produto: string;
  descricao: string;
  part_number: string;
  quantidade: number;
  preco_base: number;
  preco_aplicado: number;
  prazo: string;
}

interface Cliente {
  nomeRazaoSocial: string;
  cpfCnpj: string;
  email: string;
  telefone: string;
  cep: string;
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

interface Condicoes {
  pagamento: string;
  modalidade: string;
  frete: string;
  frete_status: string;
  frete_valor: number;
  observacoes: string;
}

// ─── Utilities ───────────────────────────────────────────────────────────────

const toNum = (v: any) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

function maskPhone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function maskCep(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

function maskCpfCnpj(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 14);
  return formatCpfCnpj(d);
}

const fmtBRL = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function normalizeMetodoKey(v: string): string {
  return String(v || "").trim().toLowerCase();
}

function parseMetodoFromPagamento(pagamento: string): { metodo: string; parcelas: string } {
  const raw = normalizeMetodoKey(pagamento);
  const matchParcelas = raw.match(/_(\d+)x$/i);
  const parcelas = matchParcelas?.[1] ?? "";
  const metodo = raw
    .replace(/_\d+x$/i, "")
    .replace(/_avista$/, "");
  return { metodo, parcelas };
}

const STATUS_EDITAVEL = ["ativa", "em_negociacao"];

// ─── Component ───────────────────────────────────────────────────────────────

export default function EditarProposta() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { setClientData, setSelectedProducts } = useProposal();

  // Core state
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPDF, setSavingPDF] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [proposta, setProposta] = useState<any>(null);

  // Form state
  const [cliente, setCliente] = useState<Cliente>({
    nomeRazaoSocial: "", cpfCnpj: "", email: "", telefone: "",
    cep: "", endereco: "", numero: "", complemento: "",
    bairro: "", cidade: "", uf: "",
  });
  const [condicoes, setCondicoes] = useState<Condicoes>({
    pagamento: "", modalidade: "", frete: "", frete_status: "definido",
    frete_valor: 0, observacoes: "",
  });
  const [possuiIE, setPossuiIE] = useState(false);
  const [itens, setItens] = useState<ItemProposta[]>([]);

  // Client lookup state
  const [cardCode, setCardCode] = useState<string | null>(null);
  const [idCliente, setIdCliente] = useState<number | null>(null);
  const [localLookupStatus, setLocalLookupStatus] = useState<"idle" | "found" | "not-found" | "error">("idle");
  const [sapLookupStatus, setSapLookupStatus] = useState<"idle" | "found" | "not-found" | "error">("idle");
  const [loadingCep, setLoadingCep] = useState(false);
  const [loadingLocalLookup, setLoadingLocalLookup] = useState(false);
  const [loadingSapLookup, setLoadingSapLookup] = useState(false);
  // Prevents lookup from firing when proposal data loads for the first time
  const loadedCpfCnpjRef = useRef<string | null>(null);

  // Billing ranges + payment options (same structure as Dados.tsx)
  const [billingRanges, setBillingRanges] = useState<BillingRange[]>([]);
  const [paymentOptions, setPaymentOptions] = useState<PaymentOption[]>([]);
  const [currentBillingRangeId, setCurrentBillingRangeId] = useState<number | null>(null);
  const [selectedMetodo, setSelectedMetodo] = useState("");
  const [selectedParcelas, setSelectedParcelas] = useState("");
  const [loadingPaymentOptions, setLoadingPaymentOptions] = useState(false);

  // Product modal
  const [modalProduto, setModalProduto] = useState(false);
  const [catalogo, setCatalogo] = useState<any[]>([]);
  const [loadingCatalogo, setLoadingCatalogo] = useState(false);
  const [buscaProduto, setBuscaProduto] = useState("");

  // ─── Derived values ─────────────────────────────────────────────────────────

  const temReducao = itens.some(i => toNum(i.preco_aplicado) < toNum(i.preco_base));
  const subtotal = itens.reduce((s, i) => s + toNum(i.quantidade) * toNum(i.preco_aplicado), 0);
  const freteExibido = condicoes.frete_status === "sob_cotacao" ? 0 : toNum(condicoes.frete_valor);
  const total = subtotal + freteExibido;

  const selectedPaymentOption = useMemo(
    () => paymentOptions.find(o => normalizeMetodoKey(o.value) === normalizeMetodoKey(selectedMetodo)) ?? null,
    [paymentOptions, selectedMetodo],
  );

  const selectedInstallment = useMemo(
    () => selectedPaymentOption?.type === "installment" && selectedParcelas
      ? selectedPaymentOption.installments.find(i => i.number === Number(selectedParcelas)) ?? null
      : null,
    [selectedPaymentOption, selectedParcelas],
  );

  const avisoAnaliseFinanceiro =
    selectedPaymentOption?.type === "installment" && Number(selectedParcelas) >= 2;

  const paymentMethodCode = useMemo(() => {
    if (!selectedPaymentOption) return "";
    if (selectedPaymentOption.type === "single") return selectedPaymentOption.value;
    return selectedInstallment?.code ?? "";
  }, [selectedPaymentOption, selectedInstallment]);

  const pagamentoFinal = useMemo(() => {
    if (!selectedPaymentOption) return "";
    if (selectedPaymentOption.type === "single") {
      const key = normalizeMetodoKey(selectedPaymentOption.value);
      if (key === "pix") return "pix_avista";
      if (key === "debito") return "debito_avista";
      return key;
    }
    if (!selectedInstallment) return "";
    return `${normalizeMetodoKey(selectedPaymentOption.value)}_${selectedInstallment.number}x`;
  }, [selectedPaymentOption, selectedInstallment]);

  const pagamentoLabel = useMemo(() => {
    if (!selectedPaymentOption) return "";
    if (selectedInstallment) return `${selectedPaymentOption.label} – ${selectedInstallment.number}x`;
    return selectedPaymentOption.label;
  }, [selectedPaymentOption, selectedInstallment]);

  const currentBillingRangeName = useMemo(
    () => billingRanges.find(r => r.id === currentBillingRangeId)?.name ?? null,
    [billingRanges, currentBillingRangeId],
  );

  // ─── Load proposal ──────────────────────────────────────────────────────────

  const carregarProposta = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/api/propostas/${id}`);
      setProposta(data);

      const cpfCnpjFormatado = maskCpfCnpj(data.cpf_cnpj ?? "");
      loadedCpfCnpjRef.current = cpfCnpjFormatado;

      setCliente({
        nomeRazaoSocial: data.nome_cliente ?? "",
        cpfCnpj: cpfCnpjFormatado,
        email: data.email_cliente ?? "",
        telefone: maskPhone(data.telefone_cliente ?? ""),
        cep: maskCep(data.cep ?? ""),
        endereco: data.logradouro ?? data.endereco ?? "",
        numero: data.numero ?? "",
        complemento: data.complemento ?? "",
        bairro: data.bairro ?? "",
        cidade: data.cidade ?? "",
        uf: data.uf ?? "",
      });
      setCondicoes({
        pagamento: data.pagamento ?? "",
        modalidade: data.modalidade ?? "",
        frete: data.frete ?? "",
        frete_status: data.frete_status ?? "definido",
        frete_valor: toNum(data.frete_valor),
        observacoes: data.observacoes ?? "",
      });
      setPossuiIE(Boolean(data.possui_inscricao_estadual));
      setItens(
        (data.itens ?? []).map((i: any) => ({
          id_item: i.id_item,
          id_produto: i.id ?? i.id_produto ?? null,
          nome_produto: i.Nome ?? i.nome_produto ?? "",
          descricao: i.Descricao ?? i.descricao ?? "",
          part_number: i.PartNumber ?? i.part_number ?? "",
          quantidade: toNum(i.quantidade),
          preco_base: toNum(i.precoBase ?? i.preco_base),
          preco_aplicado: toNum(i.valorUnitario ?? i.preco_aplicado),
          prazo: i.prazo ?? "",
        }))
      );

      // Silently fetch card_code from SAP for CNPJ clients
      const digits = (data.cpf_cnpj ?? "").replace(/\D/g, "");
      if (digits.length === 14) {
        try {
          const res = await fetch(`/api/admin/fidelidade/lookup-client?cpf_cnpj=${digits}`);
          if (res.ok) {
            const sapData = await res.json();
            if (sapData?.success && sapData?.found && sapData?.client?.card_code) {
              setCardCode(sapData.client.card_code);
              setSapLookupStatus("found");
            }
          }
        } catch {
          // silent — card_code is optional for pricing
        }
      }
    } catch (e: any) {
      toast.error(e.error || e.message || "Erro ao carregar proposta");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { carregarProposta(); }, [carregarProposta]);

  // ─── Billing ranges (fetched once on mount) ──────────────────────────────────

  useEffect(() => {
    apiFetch("/api/admin/pricing/billing-ranges")
      .then((data: any) => {
        const rows = Array.isArray(data) ? data : [];
        setBillingRanges(
          rows
            .filter((r: any) => Number(r.is_active) === 1)
            .map((r: any) => ({
              id: Number(r.id),
              name: String(r.name || ""),
              min_value: Number(r.min_value || 0),
              max_value: r.max_value === null || r.max_value === undefined ? null : Number(r.max_value),
              discount_percentage: Number(r.discount_percentage || 0),
              is_active: true,
            }))
        );
      })
      .catch(() => toast.error("Não foi possível carregar as faixas de faturamento"));
  }, []);

  // Compute current billing range from total
  useEffect(() => {
    if (!billingRanges.length) { setCurrentBillingRangeId(null); return; }
    const faixa = billingRanges.find(r => {
      return total >= r.min_value && (r.max_value === null || total <= r.max_value);
    }) ?? null;
    setCurrentBillingRangeId(faixa?.id ?? null);
  }, [billingRanges, total]);

  // Fetch payment options when billing range changes
  useEffect(() => {
    if (!currentBillingRangeId) { setPaymentOptions([]); return; }
    setLoadingPaymentOptions(true);
    apiFetch(`/api/admin/pricing/payment-options/${currentBillingRangeId}`)
      .then((data: any) => setPaymentOptions(Array.isArray(data) ? data : []))
      .catch(() => setPaymentOptions([]))
      .finally(() => setLoadingPaymentOptions(false));
  }, [currentBillingRangeId]);

  // Sync selectedMetodo/Parcelas from loaded proposal once paymentOptions arrive
  useEffect(() => {
    if (!proposta || !paymentOptions.length || selectedMetodo) return;
    const { metodo, parcelas } = parseMetodoFromPagamento(proposta.pagamento ?? "");
    if (!metodo) return;
    const exists = paymentOptions.some(o => normalizeMetodoKey(o.value) === metodo);
    if (exists) {
      setSelectedMetodo(metodo);
      setSelectedParcelas(parcelas);
    }
  }, [proposta, paymentOptions, selectedMetodo]);

  // Reset parcelas when selected method no longer supports current parcelas value
  useEffect(() => {
    if (!selectedMetodo || !selectedPaymentOption) { setSelectedParcelas(""); return; }
    if (selectedPaymentOption.type !== "installment") { setSelectedParcelas(""); return; }
    if (selectedParcelas) {
      const exists = selectedPaymentOption.installments.some(i => i.number === Number(selectedParcelas));
      if (!exists) setSelectedParcelas("");
    }
  }, [selectedPaymentOption, selectedParcelas, selectedMetodo]);

  // ─── CPF/CNPJ lookup (debounced, skips initial load) ───────────────────────

  useEffect(() => {
    const digits = cliente.cpfCnpj.replace(/\D/g, "");
    // Skip if this is the value that was loaded from the API
    if (cliente.cpfCnpj === loadedCpfCnpjRef.current) return;

    if (digits.length !== 11 && digits.length !== 14) {
      setLocalLookupStatus("idle");
      setIdCliente(null);
      if (digits.length !== 14) { setSapLookupStatus("idle"); setCardCode(null); }
      return;
    }

    const t = window.setTimeout(() => {
      buscarClienteLocal(digits);
      if (digits.length === 14) buscarClienteSap(digits);
    }, 500);
    return () => window.clearTimeout(t);
  }, [cliente.cpfCnpj]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── CEP lookup ──────────────────────────────────────────────────────────────

  async function buscarCep(cep: string) {
    const cepLimpo = cep.replace(/\D/g, "");
    if (cepLimpo.length !== 8) return;
    setLoadingCep(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`);
      const data = await response.json();
      if (data.erro) { toast.error("CEP não encontrado"); return; }
      setCliente(c => ({
        ...c,
        endereco: data.logradouro || c.endereco,
        bairro: data.bairro || c.bairro,
        cidade: data.localidade || c.cidade,
        uf: data.uf || c.uf,
      }));
      toast.success("CEP encontrado!");
    } catch {
      toast.error("Erro ao buscar CEP");
    } finally {
      setLoadingCep(false);
    }
  }

  // ─── Client lookup from local DB ────────────────────────────────────────────

  async function buscarClienteLocal(digits: string) {
    setLoadingLocalLookup(true);
    setLocalLookupStatus("idle");
    try {
      const data = await apiFetch(`/api/clientes/documento/${digits}`);
      if (data?.ok && data?.found && data?.cliente) {
        const c = data.cliente;
        setIdCliente(c.id_cliente ?? null);
        setCliente(prev => ({
          nomeRazaoSocial: c.nome || prev.nomeRazaoSocial,
          cpfCnpj: prev.cpfCnpj,
          email: c.email || prev.email,
          telefone: c.telefone ? maskPhone(c.telefone) : prev.telefone,
          cep: c.cep ? maskCep(c.cep) : prev.cep,
          endereco: c.logradouro || prev.endereco,
          numero: c.numero || prev.numero,
          complemento: c.complemento || prev.complemento,
          bairro: c.bairro || prev.bairro,
          cidade: c.cidade || prev.cidade,
          uf: c.uf || prev.uf,
        }));
        setLocalLookupStatus("found");
      } else {
        setLocalLookupStatus("not-found");
      }
    } catch {
      setLocalLookupStatus("error");
    } finally {
      setLoadingLocalLookup(false);
    }
  }

  // ─── SAP lookup (card_code for pricing) ──────────────────────────────────────

  async function buscarClienteSap(digits: string) {
    if (digits.length !== 14) { setCardCode(null); setSapLookupStatus("idle"); return; }
    setLoadingSapLookup(true);
    setSapLookupStatus("idle");
    try {
      const res = await fetch(`/api/admin/fidelidade/lookup-client?cpf_cnpj=${digits}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (data?.success && data?.found && data?.client?.card_code) {
        setCardCode(data.client.card_code);
        setSapLookupStatus("found");
      } else {
        setCardCode(null);
        setSapLookupStatus("not-found");
      }
    } catch {
      setCardCode(null);
      setSapLookupStatus("error");
    } finally {
      setLoadingSapLookup(false);
    }
  }

  // ─── Product catalog modal ───────────────────────────────────────────────────

  async function abrirCatalogo() {
    setModalProduto(true);
    if (catalogo.length) return;
    setLoadingCatalogo(true);
    try {
      const data = await apiFetch("/api/produtos");
      setCatalogo(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Não foi possível carregar o catálogo de produtos.");
    }
    setLoadingCatalogo(false);
  }

  async function adicionarProduto(prod: any) {
    const idProduto = prod.id_produto ?? prod.id ?? null;
    const precoBaseCatalogo = toNum(prod.preco_base ?? prod.precoBase ?? 0);
    const estoqueDisponivel = toNum(prod.disponivel ?? prod.estoque ?? 0);

    // Mirror Produtos.tsx: "Pronta entrega" → "Entrega futura" when out of stock
    let prazo = prod.prazo ?? "";
    if (prazo === "Pronta entrega" && 1 > estoqueDisponivel) {
      prazo = "Entrega futura";
    }

    const novoItem: ItemProposta = {
      id_produto: idProduto,
      nome_produto: prod.Nome ?? prod.nome_produto ?? "",
      descricao: prod.Descricao ?? prod.descricao ?? "",
      part_number: prod.PartNumber ?? prod.part_number ?? "",
      quantidade: 1,
      preco_base: precoBaseCatalogo,
      preco_aplicado: precoBaseCatalogo,
      prazo,
    };

    setItens(prev => [...prev, novoItem]);
    setModalProduto(false);
    setBuscaProduto("");

    if (!idProduto) return;

    // Simulate price for the newly added product
    const totalEstimado = subtotal + precoBaseCatalogo + freteExibido;
    try {
      const sim = await apiFetch("/api/pricing/simulate", {
        method: "POST",
        body: JSON.stringify({
          id_produto: idProduto,
          quantidade: 1,
          valor_faturamento: totalEstimado,
          payment_method_code: paymentMethodCode || null,
          card_code: cardCode || null,
          possui_inscricao_estadual: possuiIE,
        }),
      });
      const precoSimulado = toNum(sim?.calculo?.precoFinalUnitario ?? precoBaseCatalogo);
      setItens(prev =>
        prev.map((it, i) =>
          i === prev.length - 1 && it.id_produto === idProduto
            ? { ...it, preco_base: precoSimulado, preco_aplicado: precoSimulado }
            : it
        )
      );
    } catch {
      // Keep catalog price if simulation fails
    }
  }

  function removerItem(idx: number) {
    setItens(prev => prev.filter((_, i) => i !== idx));
  }

  function atualizarItem(idx: number, campo: keyof ItemProposta, valor: any) {
    setItens(prev =>
      prev.map((it, i) => (i === idx ? { ...it, [campo]: valor } : it))
    );
  }

  // ─── Pricing simulation ──────────────────────────────────────────────────────

  async function simulateAll(
    source: ItemProposta[],
    pmCode: string,
    valorFaturamento: number,
    ieAtual: boolean = possuiIE,
    cardCodeParam: string | null = cardCode,
  ): Promise<ItemProposta[]> {
    return Promise.all(
      source.map(async (item) => {
        if (!item.id_produto) return item;
        try {
          const sim = await apiFetch("/api/pricing/simulate", {
            method: "POST",
            body: JSON.stringify({
              id_produto: item.id_produto,
              quantidade: toNum(item.quantidade) || 1,
              valor_faturamento: valorFaturamento,
              payment_method_code: pmCode || null,
              card_code: cardCodeParam || null,
              possui_inscricao_estadual: ieAtual,
            }),
          });
          const precoNovo = toNum(sim?.calculo?.precoFinalUnitario ?? item.preco_base);
          return { ...item, preco_base: precoNovo, preco_aplicado: precoNovo };
        } catch {
          return item;
        }
      })
    );
  }

  // ─── Save ────────────────────────────────────────────────────────────────────

  function buildPayload(itensList: ItemProposta[]) {
    return itensList.map(i => ({
      id_produto: i.id_produto,
      nome_produto: i.nome_produto,
      descricao: i.descricao,
      part_number: i.part_number,
      quantidade: toNum(i.quantidade),
      preco_base: toNum(i.preco_base),
      preco_aplicado: toNum(i.preco_aplicado),
      prazo: i.prazo,
    }));
  }

  async function salvar(itensList = itens): Promise<{ ok: boolean; status?: string } | null> {
    if (!itensList.length) {
      toast.error("Adicione pelo menos 1 produto.");
      return null;
    }
    setSaving(true);
    try {
      const temRed = itensList.some(i => toNum(i.preco_aplicado) < toNum(i.preco_base));
      const res = await apiFetch(`/api/propostas/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          cliente,
          condicoes: {
            ...condicoes,
            pagamento: pagamentoFinal || condicoes.pagamento,
          },
          itens: buildPayload(itensList),
        }),
      });
      toast.success(temRed ? "Proposta salva e enviada para aprovação." : "Proposta salva com sucesso.");
      await carregarProposta();
      return res;
    } catch (e: any) {
      toast.error(e.error || e.message || "Erro ao salvar proposta");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function salvarEGerarPDF() {
    if (!itens.length) { toast.error("Adicione pelo menos 1 produto."); return; }
    setSavingPDF(true);
    try {
      // 1. Simulate prices with current conditions (same flow as Revisao.tsx)
      setSimulating(true);
      const itensSimulados = await simulateAll(itens, paymentMethodCode, total, possuiIE, cardCode);
      setItens(itensSimulados);
      setSimulating(false);

      // 2. Persist to DB
      const res = await salvar(itensSimulados);
      if (!res) return;

      // 3. Populate ProposalContext so Revisao has correct payment_method_code
      const numeroProposta = proposta?.numero_proposta ?? "";
      setClientData({
        cpfCnpj: cliente.cpfCnpj,
        nomeRazaoSocial: cliente.nomeRazaoSocial,
        telefone: cliente.telefone,
        email: cliente.email,
        cep: cliente.cep,
        endereco: cliente.endereco,
        bairro: cliente.bairro,
        cidade: cliente.cidade,
        uf: cliente.uf,
        numero: cliente.numero,
        complemento: cliente.complemento,
        pagamento: pagamentoFinal || condicoes.pagamento,
        condicao: "",
        modalidade: condicoes.modalidade,
        frete: condicoes.frete,
        frete_status: condicoes.frete_status as "definido" | "sob_cotacao",
        frete_valor: condicoes.frete_valor,
        payment_method_code: paymentMethodCode,
        billing_range_id: currentBillingRangeId,
        possui_inscricao_estadual: possuiIE,
        observacoes: condicoes.observacoes,
        card_code: cardCode ?? "",
        numero_proposta: numeroProposta,
      });
      setSelectedProducts(
        itensSimulados.map(i => ({
          id: i.id_produto ?? 0,
          Nome: i.nome_produto,
          Descricao: i.descricao,
          PartNumber: i.part_number,
          Imagem: "",
          Etiquetas: [],
          quantidade: toNum(i.quantidade),
          valorUnitario: toNum(i.preco_aplicado),
          prazo: i.prazo,
          total: toNum(i.quantidade) * toNum(i.preco_aplicado),
          precoBase: toNum(i.preco_base),
          precoMinimo: 0,
        }))
      );

      navigate(`/comercial/propostas/revisao?substituir=${encodeURIComponent(numeroProposta)}`);
    } finally {
      setSavingPDF(false);
      setSimulating(false);
    }
  }

  // ─── Catalog filter ──────────────────────────────────────────────────────────

  const catalogoFiltrado = catalogo.filter(p => {
    const q = buscaProduto.toLowerCase();
    return !q ||
      (p.Nome ?? "").toLowerCase().includes(q) ||
      (p.PartNumber ?? p.part_number ?? "").toLowerCase().includes(q);
  });

  const idsNaProposta = new Set(itens.map(i => i.id_produto));

  // ─── Loading / blocked states ────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-6 space-y-4">
        {[1, 2, 3].map(n => (
          <div key={n} className="h-40 rounded-xl bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  if (proposta && !STATUS_EDITAVEL.includes(proposta.status)) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <Card>
          <CardContent className="py-16 text-center space-y-3">
            <AlertTriangle className="h-10 w-10 text-yellow-500 mx-auto" />
            <p className="text-lg font-semibold">Proposta não editável</p>
            <p className="text-muted-foreground text-sm">
              Propostas com status <strong>{proposta.status}</strong> não podem ser editadas.
            </p>
            <Button variant="outline" onClick={() => navigate(-1)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Voltar
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-5xl mx-auto p-6 pb-28 space-y-6">

      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-xl font-bold">
            Editar Proposta {proposta?.numero_proposta ?? ""}
          </h1>
          <p className="text-sm text-muted-foreground">
            Status: <span className="font-medium">{proposta?.status}</span>
          </p>
        </div>
      </div>

      {/* Card 1 — Dados do cliente */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados do Cliente</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* CPF/CNPJ with lookup feedback */}
          <div>
            <Label>CPF / CNPJ</Label>
            <Input
              value={cliente.cpfCnpj}
              placeholder="000.000.000-00 ou 00.000.000/0000-00"
              maxLength={18}
              onChange={e => {
                const v = maskCpfCnpj(e.target.value);
                setCliente(c => ({ ...c, cpfCnpj: v }));
              }}
            />
            {loadingLocalLookup && (
              <p className="text-xs text-muted-foreground mt-1">Buscando cliente cadastrado…</p>
            )}
            {!loadingLocalLookup && localLookupStatus === "found" && (
              <p className="text-xs text-emerald-600 mt-1">Cliente encontrado na base local. Dados preenchidos automaticamente.</p>
            )}
            {!loadingLocalLookup && localLookupStatus === "not-found" && (
              <p className="text-xs text-amber-600 mt-1">Documento não encontrado na base local.</p>
            )}
            {loadingSapLookup && (
              <p className="text-xs text-muted-foreground mt-1">Buscando cliente na base SAP…</p>
            )}
            {!loadingSapLookup && sapLookupStatus === "found" && cardCode && (
              <p className="text-xs text-emerald-600 mt-1">CardCode SAP: <strong>{cardCode}</strong></p>
            )}
          </div>

          <div className="md:col-span-2">
            <Label>Nome / Razão Social</Label>
            <Input value={cliente.nomeRazaoSocial}
              onChange={e => setCliente(c => ({ ...c, nomeRazaoSocial: e.target.value }))} />
          </div>
          <div>
            <Label>E-mail</Label>
            <Input type="email" value={cliente.email}
              onChange={e => setCliente(c => ({ ...c, email: e.target.value }))} />
          </div>
          <div>
            <Label>Telefone</Label>
            <Input
              value={cliente.telefone}
              placeholder="(00) 00000-0000"
              maxLength={15}
              onChange={e => setCliente(c => ({ ...c, telefone: maskPhone(e.target.value) }))}
            />
          </div>

          {/* CEP with ViaCEP auto-fill */}
          <div>
            <Label>CEP</Label>
            <Input
              value={cliente.cep}
              placeholder="00000-000"
              maxLength={9}
              disabled={loadingCep}
              onChange={e => {
                const v = maskCep(e.target.value);
                setCliente(c => ({ ...c, cep: v }));
                if (v.replace(/\D/g, "").length === 8) buscarCep(v);
              }}
            />
            {loadingCep && <p className="text-xs text-muted-foreground mt-1">Buscando CEP…</p>}
          </div>

          <div>
            <Label>Logradouro</Label>
            <Input value={cliente.endereco}
              onChange={e => setCliente(c => ({ ...c, endereco: e.target.value }))} />
          </div>
          <div>
            <Label>Número</Label>
            <Input value={cliente.numero}
              onChange={e => setCliente(c => ({ ...c, numero: e.target.value }))} />
          </div>
          <div>
            <Label>Complemento</Label>
            <Input value={cliente.complemento}
              onChange={e => setCliente(c => ({ ...c, complemento: e.target.value }))} />
          </div>
          <div>
            <Label>Bairro</Label>
            <Input value={cliente.bairro}
              onChange={e => setCliente(c => ({ ...c, bairro: e.target.value }))} />
          </div>
          <div>
            <Label>Cidade</Label>
            <Input value={cliente.cidade}
              onChange={e => setCliente(c => ({ ...c, cidade: e.target.value }))} />
          </div>
          <div>
            <Label>UF</Label>
            <Input value={cliente.uf} maxLength={2}
              onChange={e => setCliente(c => ({ ...c, uf: e.target.value }))} />
          </div>
        </CardContent>
      </Card>

      {/* Card 2 — Pagamento */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pagamento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Billing range indicator */}
          {currentBillingRangeName && (
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
              <span className="font-medium">Faixa atual da proposta: </span>
              <span className="text-muted-foreground">{currentBillingRangeName}</span>
            </div>
          )}

          {loadingPaymentOptions ? (
            <p className="text-sm text-muted-foreground">Carregando formas de pagamento…</p>
          ) : paymentOptions.length === 0 ? (
            /* Fallback to free-text when no billing range matches */
            <div className="space-y-1">
              <Input
                value={condicoes.pagamento}
                placeholder="Forma de pagamento"
                onChange={e => setCondicoes(c => ({ ...c, pagamento: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Nenhuma faixa de faturamento identificada para o total atual.
              </p>
            </div>
          ) : (
            <RadioGroup
              value={selectedMetodo}
              onValueChange={async v => {
                setSelectedMetodo(v);
                setSelectedParcelas("");
                const opt = paymentOptions.find(o => normalizeMetodoKey(o.value) === v);
                if (!opt || opt.type !== "single") return;
                // For single-type methods, simulate immediately
                if (!itens.length) return;
                setSimulating(true);
                try {
                  const updated = await simulateAll(itens, opt.value, total, possuiIE, cardCode);
                  setItens(updated);
                } finally {
                  setSimulating(false);
                }
              }}
              className="space-y-2"
            >
              {paymentOptions.map(opt => {
                const metodoKey = normalizeMetodoKey(opt.value);
                return (
                  <div key={opt.value} className="flex items-center space-x-2">
                    <RadioGroupItem value={metodoKey} id={`pm-${metodoKey}`} />
                    <label htmlFor={`pm-${metodoKey}`} className="cursor-pointer text-sm">
                      {opt.label}
                      {opt.type === "single" && (
                        <span className="ml-2 text-xs text-muted-foreground">(à vista)</span>
                      )}
                    </label>
                  </div>
                );
              })}
            </RadioGroup>
          )}

          {/* Installments sub-selection */}
          {selectedPaymentOption?.type === "installment" && (
            <div className="rounded-md border p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-medium">Parcelas em {selectedPaymentOption.label}</p>
                <p className="text-xs text-muted-foreground">
                  1 a {selectedPaymentOption.installments.length}x
                </p>
              </div>
              <RadioGroup
                value={selectedParcelas}
                onValueChange={async v => {
                  setSelectedParcelas(v);
                  const inst = selectedPaymentOption.installments.find(i => i.number === Number(v));
                  if (!inst || !itens.length) return;
                  setSimulating(true);
                  try {
                    const updated = await simulateAll(itens, inst.code, total, possuiIE, cardCode);
                    setItens(updated);
                  } finally {
                    setSimulating(false);
                  }
                }}
                className="flex flex-col gap-2"
              >
                {selectedPaymentOption.installments.map(inst => {
                  const instId = `${normalizeMetodoKey(selectedPaymentOption.value)}-${inst.number}x`;
                  return (
                    <div key={instId} className="flex items-center space-x-2">
                      <RadioGroupItem value={String(inst.number)} id={instId} />
                      <label htmlFor={instId} className="cursor-pointer text-sm">{inst.label}</label>
                    </div>
                  );
                })}
              </RadioGroup>

              {avisoAnaliseFinanceiro && (
                <div className="rounded-md border p-3 text-sm bg-muted">
                  <p className="font-medium">Importante</p>
                  <p className="text-muted-foreground">
                    Pagamento parcelado sujeito à análise do financeiro (score, limites e aprovação interna).
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Card 3 — Inscrição Estadual */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Inscrição Estadual</CardTitle>
        </CardHeader>
        <CardContent>
          <RadioGroup
            value={possuiIE ? "sim" : "nao"}
            onValueChange={async v => {
              const novoIE = v === "sim";
              setPossuiIE(novoIE);
              if (!itens.length || !paymentMethodCode) return;
              setSimulating(true);
              try {
                const updated = await simulateAll(itens, paymentMethodCode, total, novoIE, cardCode);
                setItens(updated);
              } finally {
                setSimulating(false);
              }
            }}
            className="space-y-2"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="sim" id="ie-sim" />
              <label htmlFor="ie-sim" className="cursor-pointer text-sm">Sim</label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="nao" id="ie-nao" />
              <label htmlFor="ie-nao" className="cursor-pointer text-sm">Não</label>
            </div>
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Card 4 — Modalidade */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Modalidade</CardTitle>
        </CardHeader>
        <CardContent>
          <RadioGroup
            value={condicoes.modalidade}
            onValueChange={v => setCondicoes(c => ({ ...c, modalidade: v }))}
            className="space-y-2"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="local" id="modalidade-local" />
              <label htmlFor="modalidade-local" className="cursor-pointer text-sm">Local</label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="exworks" id="modalidade-exworks" />
              <label htmlFor="modalidade-exworks" className="cursor-pointer text-sm">Exworks</label>
            </div>
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Card 5 — Frete */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Frete</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <RadioGroup
            value={condicoes.frete}
            onValueChange={v => setCondicoes(c => ({ ...c, frete: v }))}
            className="space-y-2"
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="cliente" id="frete-cliente" />
              <label htmlFor="frete-cliente" className="cursor-pointer text-sm">Cliente</label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="teison" id="frete-teison" />
              <label htmlFor="frete-teison" className="cursor-pointer text-sm">LS Company</label>
            </div>
          </RadioGroup>

          <div className="space-y-2">
            <Label>Status do frete</Label>
            <RadioGroup
              value={condicoes.frete_status}
              onValueChange={v => setCondicoes(c => ({
                ...c,
                frete_status: v,
                frete_valor: v === "sob_cotacao" ? 0 : c.frete_valor,
              }))}
              className="space-y-2"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="definido" id="frete-status-definido" />
                <label htmlFor="frete-status-definido" className="cursor-pointer text-sm">Frete definido</label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="sob_cotacao" id="frete-status-cotacao" />
                <label htmlFor="frete-status-cotacao" className="cursor-pointer text-sm">Sob cotação</label>
              </div>
            </RadioGroup>
          </div>

          <div>
            <Label>Valor do frete (R$)</Label>
            <Input
              type="number"
              min={0}
              disabled={condicoes.frete_status === "sob_cotacao"}
              placeholder={condicoes.frete_status === "sob_cotacao" ? "Sob cotação" : "R$ 0,00"}
              value={condicoes.frete_status === "sob_cotacao" ? "" : condicoes.frete_valor}
              onChange={e => setCondicoes(c => ({ ...c, frete_valor: toNum(e.target.value) }))}
            />
            {condicoes.frete_status === "sob_cotacao" && (
              <p className="text-xs text-muted-foreground mt-1">
                O valor do frete será definido posteriormente e não deve ser interpretado como frete grátis.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Card 6 — Observações */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Observações</CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea
            value={condicoes.observacoes}
            placeholder="Adicione observações sobre pagamento, vencimentos, etc."
            className="min-h-[100px]"
            onChange={e => setCondicoes(c => ({ ...c, observacoes: e.target.value }))}
          />
        </CardContent>
      </Card>

      {/* Card 7 — Produtos */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Produtos</CardTitle>
          <Button size="sm" variant="outline" onClick={abrirCatalogo}>
            <Plus className="h-4 w-4 mr-1" /> Adicionar Produto
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {temReducao && (
            <div className="mx-4 mb-3 flex items-center gap-2 rounded-md bg-yellow-50 border border-yellow-200 text-yellow-800 px-3 py-2 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Esta edição possui itens com preço reduzido e precisará de aprovação.
            </div>
          )}
          {itens.length === 0 ? (
            <p className="py-10 text-center text-muted-foreground text-sm">
              Nenhum produto. Clique em "Adicionar Produto".
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-muted/50 text-left">
                    <th className="px-4 py-2 font-semibold min-w-[180px]">Produto</th>
                    <th className="px-2 py-2 font-semibold min-w-[110px]">Part Number</th>
                    <th className="px-2 py-2 font-semibold text-center min-w-[70px]">Qtd</th>
                    <th className="px-2 py-2 font-semibold text-right min-w-[110px]">Preço Base</th>
                    <th className="px-2 py-2 font-semibold text-right min-w-[120px]">Preço Aplicado</th>
                    <th className="px-2 py-2 font-semibold text-right min-w-[110px]">Total</th>
                    <th className="px-2 py-2 w-10" />
                  </tr>
                </thead>
                <tbody>
                  {itens.map((item, idx) => {
                    const reduzido = toNum(item.preco_aplicado) < toNum(item.preco_base);
                    const totalItem = toNum(item.quantidade) * toNum(item.preco_aplicado);
                    return (
                      <tr key={idx} className="border-t hover:bg-muted/10">
                        <td className="px-4 py-2">
                          <p className="font-medium leading-tight">{item.nome_produto || "—"}</p>
                          <p className="text-xs text-muted-foreground leading-tight">{item.descricao}</p>
                        </td>
                        <td className="px-2 py-2 font-mono text-xs">{item.part_number || "—"}</td>
                        <td className="px-2 py-2 text-center">
                          <Input
                            type="number" min={1}
                            value={item.quantidade}
                            onChange={e => atualizarItem(idx, "quantidade", toNum(e.target.value) || 1)}
                            className="h-8 w-16 text-center text-xs px-1 mx-auto"
                          />
                        </td>
                        <td className="px-2 py-2 text-right text-muted-foreground text-xs">
                          {fmtBRL(toNum(item.preco_base))}
                        </td>
                        <td className="px-2 py-2 text-right">
                          <div className={`relative inline-flex items-center gap-1 ${reduzido ? "rounded bg-red-50 border border-red-200 pr-1" : ""}`}>
                            <Input
                              type="number" min={0} step={0.01}
                              value={item.preco_aplicado}
                              onChange={e => atualizarItem(idx, "preco_aplicado", toNum(e.target.value))}
                              className={`h-8 w-24 text-right text-xs px-1 ${reduzido ? "border-0 bg-transparent focus-visible:ring-0" : ""}`}
                            />
                            {reduzido && (
                              <AlertTriangle className="h-3.5 w-3.5 text-red-500 shrink-0" />
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right font-medium">
                          {fmtBRL(totalItem)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <Button size="icon" variant="ghost" className="h-7 w-7"
                            onClick={() => removerItem(idx)}>
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 bg-muted/20">
                    <td colSpan={5} className="px-4 py-2 text-right font-semibold text-sm">Subtotal</td>
                    <td className="px-2 py-2 text-right font-semibold">{fmtBRL(subtotal)}</td>
                    <td />
                  </tr>
                  {condicoes.frete_status === "definido" && (
                    <tr className="bg-muted/10">
                      <td colSpan={5} className="px-4 py-1 text-right text-sm text-muted-foreground">Frete</td>
                      <td className="px-2 py-1 text-right text-sm text-muted-foreground">{fmtBRL(freteExibido)}</td>
                      <td />
                    </tr>
                  )}
                  <tr className="bg-muted/30">
                    <td colSpan={5} className="px-4 py-2 text-right font-bold">Total</td>
                    <td className="px-2 py-2 text-right font-bold">{fmtBRL(total)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Fixed footer CTA */}
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t px-6 py-3 flex items-center justify-between gap-3 z-50">
        <p className="text-sm text-muted-foreground hidden sm:block">
          {itens.length} produto{itens.length !== 1 ? "s" : ""} · Total: <strong>{fmtBRL(total)}</strong>
          {temReducao && (
            <Badge className="ml-2 bg-yellow-100 text-yellow-800 border-yellow-300 text-xs">
              Requer aprovação
            </Badge>
          )}
          {pagamentoLabel && (
            <span className="ml-3 text-xs text-muted-foreground">{pagamentoLabel}</span>
          )}
        </p>
        <div className="flex gap-2 ml-auto">
          <Button variant="outline" onClick={() => navigate(-1)} disabled={saving || savingPDF || simulating}>
            Cancelar
          </Button>
          <Button variant="secondary" onClick={() => salvar()} disabled={saving || savingPDF || simulating}>
            <Save className="h-4 w-4 mr-1" />
            {saving ? "Salvando…" : "Salvar"}
          </Button>
          <Button onClick={salvarEGerarPDF} disabled={saving || savingPDF || simulating}>
            <FileText className="h-4 w-4 mr-1" />
            {simulating ? "Calculando preços…" : savingPDF ? "Preparando…" : "Salvar e Gerar Proposta"}
          </Button>
        </div>
      </div>

      {/* Product catalog modal */}
      <Dialog open={modalProduto} onOpenChange={setModalProduto}>
        <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Adicionar Produto</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Buscar por nome ou part number…"
            value={buscaProduto}
            onChange={e => setBuscaProduto(e.target.value)}
            className="shrink-0"
          />
          <div className="overflow-y-auto flex-1 mt-2">
            {loadingCatalogo ? (
              <p className="text-center text-muted-foreground py-8 text-sm">Carregando catálogo…</p>
            ) : catalogoFiltrado.length === 0 ? (
              <p className="text-center text-muted-foreground py-8 text-sm">Nenhum produto encontrado.</p>
            ) : (
              <table className="w-full text-sm border-collapse">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b">
                    <th className="text-left px-3 py-2 font-semibold">Produto</th>
                    <th className="text-left px-2 py-2 font-semibold">Part Number</th>
                    <th className="text-right px-2 py-2 font-semibold">Preço Base</th>
                    <th className="text-right px-2 py-2 font-semibold">Estoque</th>
                    <th className="px-2 py-2 w-28" />
                  </tr>
                </thead>
                <tbody>
                  {catalogoFiltrado.slice(0, 200).map((prod: any) => {
                    const pid = prod.id_produto ?? prod.id;
                    const jaIncluido = idsNaProposta.has(pid);
                    return (
                      <tr key={pid} className="border-b hover:bg-muted/20">
                        <td className="px-3 py-2">
                          <p className="font-medium leading-tight">{prod.Nome ?? prod.nome_produto ?? "—"}</p>
                          <p className="text-xs text-muted-foreground leading-tight line-clamp-1">{prod.Descricao ?? prod.descricao ?? ""}</p>
                        </td>
                        <td className="px-2 py-2 font-mono text-xs">{prod.PartNumber ?? prod.part_number ?? "—"}</td>
                        <td className="px-2 py-2 text-right">
                          {fmtBRL(toNum(prod.preco_base ?? prod.PrecoBase ?? 0))}
                        </td>
                        <td className="px-2 py-2 text-right text-xs text-muted-foreground">
                          {toNum(prod.disponivel ?? prod.estoque ?? 0)}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {jaIncluido ? (
                            <Badge variant="outline" className="text-xs">Já incluído</Badge>
                          ) : (
                            <Button size="sm" className="h-7 text-xs"
                              onClick={() => adicionarProduto(prod)}>
                              Adicionar
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
