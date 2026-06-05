/**
 * PricingEngine.tsx
 * ------------------------------------------------------------
 * Página administrativa da Price Engine do Hub de Vendas.
 *
 * Objetivo:
 * - Permitir o gerenciamento das regras comerciais sem depender de código
 * - Centralizar CRUD de:
 *   1) Faixas de faturamento
 *   2) Formas de pagamento
 *   3) Promoções
 *   4) Configurações globais da engine
 *   5) Produtos
 *
 * Ajustes desta versão:
 * - Modal de forma de pagamento suporta:
 *   1) forma simples
 *   2) forma parcelada
 * - A listagem de pagamentos agora agrupa parcelas por forma base
 * - Grupos parcelados podem ser expandidos para editar/excluir cada parcela
 * - Produtos foram incorporados como aba interna
 * - Promoções agora suportam importação por planilha
 * - Configurações gerais suportam max_loyalty_discount_percentage
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Edit,
  Trash2,
  RefreshCcw,
  Percent,
  CreditCard,
  Settings2,
  Tag,
  ChevronDown,
  ChevronRight,
  Upload,
  Download,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import PricingProductsTab from "@/components/admin/PricingProductsTab";
import apiFetch from "@/lib/apiFetch";

/* ==========================================================
   TIPOS
========================================================== */

type AdminTab =
  | "billing-ranges"
  | "payment-methods"
  | "promotions"
  | "settings"
  | "products";

interface BillingRange {
  id: number;
  name: string;
  min_value: number;
  max_value: number | null;
  discount_percentage: number;
  is_active: number;
  created_at?: string;
  updated_at?: string;
}

interface PaymentMethod {
  payment_method_id: number;
  name: string;
  code: string | null;
  payment_method_active: number;

  rule_id: number | null;
  billing_range_id: number | null;
  billing_range_name: string | null;

  adjustment_type: "discount" | "markup" | null;

  discount_percentage?: number | null;
  adjustment_percentage?: number | null;

  rule_active: number | null;
  created_at?: string;
  updated_at?: string;
}

interface ProductOption {
  id_produto: number;
  nome: string;
  part_number: string | null;
}

interface Promotion {
  id_promocao: number;
  id_produto: number;
  desconto_promocional: number;
  valida_de: string;
  valida_ate: string;
  ativo: number;
  created_at?: string;
}

interface PricingSettings {
  id: number;
  ie_discount_percentage: number;
  pix_discount_percentage?: number;
  card_bv_markup_percentage?: number;
  max_loyalty_discount_percentage?: number;
  allow_loyalty_discount: number;
  allow_campaign_discount: number;
  allow_ie_discount: number;
  max_total_discount_percentage: number | null;
  created_at?: string;
  updated_at?: string;
}

interface InstallmentFormItem {
  number: number;
  adjustment_type: "discount" | "markup";
  adjustment_percentage: string;
}

interface PaymentMethodGroup {
  key: string;
  baseName: string;
  baseCode: string;
  billingRangeName: string;
  isInstallmentGroup: boolean;
  items: PaymentMethod[];
}

/* ==========================================================
   HELPERS
========================================================== */

function formatPercent(value: number | null | undefined) {
  const numeric = Number(value || 0) * 100;
  return `${numeric.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}%`;
}

function formatMoney(value: number | null | undefined) {
  const numeric = Number(value || 0);
  return numeric.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function toNumberInput(value: string) {
  const normalized = String(value || "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function yesNoLabel(value: number | boolean) {
  return Number(value) === 1 ? "Sim" : "Não";
}

function adjustmentTypeLabel(value: string | null | undefined) {
  return value === "markup" ? "Acréscimo" : "Desconto";
}

function getPaymentAdjustmentPercentage(item: PaymentMethod) {
  if (
    item.adjustment_percentage !== null &&
    item.adjustment_percentage !== undefined
  ) {
    return Number(item.adjustment_percentage);
  }

  if (
    item.discount_percentage !== null &&
    item.discount_percentage !== undefined
  ) {
    return Number(item.discount_percentage);
  }

  return null;
}

function buildInstallments(count: number): InstallmentFormItem[] {
  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    adjustment_type: "markup",
    adjustment_percentage: "",
  }));
}

function normalizeBasePaymentName(name: string) {
  return String(name || "")
    .trim()
    .toLowerCase();
}

function inferInstallmentsEnabled(name: string, code: string) {
  const normalizedName = normalizeBasePaymentName(name);
  const normalizedCode = String(code || "")
    .trim()
    .toUpperCase();

  return (
    normalizedName.includes("crédito") ||
    normalizedName.includes("credito") ||
    normalizedCode.startsWith("CREDITO")
  );
}

function extractInstallmentInfo(item: PaymentMethod) {
  const code = String(item.code || "")
    .trim()
    .toUpperCase();
  const name = String(item.name || "").trim();

  const codeMatch = code.match(/^(.*)_(\d+)X$/);
  if (!codeMatch) {
    return {
      isInstallment: false,
      baseCode: code || "SEM_CODIGO",
      baseName: name,
      installmentNumber: null as number | null,
    };
  }

  const installmentNumber = Number(codeMatch[2]);
  const baseCode = codeMatch[1];

  const nameMatch = name.match(/^(.*)\s+(\d+)x$/i);
  const baseName = nameMatch ? nameMatch[1].trim() : name;

  return {
    isInstallment: true,
    baseCode,
    baseName,
    installmentNumber,
  };
}

function getInstallmentNumber(item: PaymentMethod) {
  return extractInstallmentInfo(item).installmentNumber ?? 0;
}

function buildInstallmentSummary(items: PaymentMethod[]) {
  return [...items]
    .sort((a, b) => getInstallmentNumber(a) - getInstallmentNumber(b))
    .map((item) => {
      const installmentNumber = getInstallmentNumber(item);
      const percentage = getPaymentAdjustmentPercentage(item);
      const type = adjustmentTypeLabel(item.adjustment_type).toLowerCase();

      return `${installmentNumber}x · ${type} ${formatPercent(percentage)}`;
    })
    .join(" | ");
}

/* ==========================================================
   COMPONENTE
========================================================== */

const PricingEngine = () => {
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<AdminTab>("billing-ranges");
  const [loading, setLoading] = useState(true);
  const [importingPromotions, setImportingPromotions] = useState(false);

  const fileInputPromotionsRef = useRef<HTMLInputElement | null>(null);

  /* -------------------- LISTAS -------------------- */
  const [billingRanges, setBillingRanges] = useState<BillingRange[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [settings, setSettings] = useState<PricingSettings | null>(null);

  /* -------------------- BUSCAS -------------------- */
  const [searchBilling, setSearchBilling] = useState("");
  const [searchPayment, setSearchPayment] = useState("");
  const [searchPromotions, setSearchPromotions] = useState("");

  /* -------------------- DIALOGS -------------------- */
  const [billingDialogOpen, setBillingDialogOpen] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [promotionDialogOpen, setPromotionDialogOpen] = useState(false);
  const [settingsDialogOpen, setSettingsDialogOpen] = useState(false);

  /* -------------------- ESTADO DE EDIÇÃO -------------------- */
  const [editingBilling, setEditingBilling] = useState<BillingRange | null>(
    null,
  );
  const [editingPayment, setEditingPayment] = useState<PaymentMethod | null>(
    null,
  );
  const [editingPromotion, setEditingPromotion] = useState<Promotion | null>(
    null,
  );

  /* -------------------- UI AUXILIAR -------------------- */
  const [expandedPaymentGroups, setExpandedPaymentGroups] = useState<
    Record<string, boolean>
  >({});

  /* -------------------- FORM BILLING -------------------- */
  const [billingForm, setBillingForm] = useState({
    name: "",
    min_value: "",
    max_value: "",
    discount_percentage: "",
    is_active: true,
  });

  /* -------------------- FORM PAYMENT -------------------- */
  const [paymentForm, setPaymentForm] = useState({
    name: "",
    code: "",
    billing_range_id: "",
    adjustment_type: "discount" as "discount" | "markup",
    adjustment_percentage: "",
    is_active: true,
    installments_enabled: false,
    max_installments: 1,
    installments: buildInstallments(1) as InstallmentFormItem[],
  });

  /* -------------------- FORM PROMOTION -------------------- */
  const [promotionForm, setPromotionForm] = useState({
    id_produto: "",
    desconto_promocional: "",
    valida_de: "",
    valida_ate: "",
    ativo: true,
  });

  /* -------------------- FORM SETTINGS -------------------- */
  const [settingsForm, setSettingsForm] = useState({
    ie_discount_percentage: "",
    max_total_discount_percentage: "",
    max_loyalty_discount_percentage: "",
    allow_loyalty_discount: false,
    allow_campaign_discount: false,
    allow_ie_discount: false,
  });

  /* -------------------- SALVANDO -------------------- */
  const [savingBilling, setSavingBilling] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [savingPromotion, setSavingPromotion] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  /* ==========================================================
     FETCH HELPERS
  ========================================================== */

  async function getJson(url: string) {
    return apiFetch(url, {
      method: "GET",
    });
  }

  async function sendJson(
    url: string,
    method: "POST" | "PUT" | "DELETE",
    body?: any,
  ) {
    return apiFetch(url, {
      method,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  /* ==========================================================
     LOADERS
  ========================================================== */

  async function loadBillingRanges() {
    const data = await getJson("/api/admin/pricing/billing-ranges");
    setBillingRanges(Array.isArray(data) ? data : []);
  }

  async function loadPaymentMethods() {
    const data = await getJson("/api/admin/pricing/payment-methods");
    setPaymentMethods(Array.isArray(data) ? data : []);
  }

  async function loadPromotions() {
    const data = await getJson("/api/admin/pricing/promotions");
    setPromotions(Array.isArray(data) ? data : []);
  }

  async function loadProducts() {
    const data = await getJson("/api/produtos");
    const rows = Array.isArray(data?.rows)
      ? data.rows
      : Array.isArray(data)
        ? data
        : [];

    const mapped: ProductOption[] = rows
      .map((p: any) => ({
        id_produto: Number(p.id_produto ?? p.id),
        nome: String(p.nome || ""),
        part_number: p.part_number || null,
      }))
      .filter(
        (p: ProductOption) => Number.isFinite(p.id_produto) && p.id_produto > 0,
      );

    setProducts(mapped);
  }

  async function loadSettings() {
    const data = await getJson("/api/admin/pricing/settings");
    const settingsRow = Array.isArray(data) ? data[0] : data;

    if (settingsRow) {
      setSettings(settingsRow);
      setSettingsForm({
        ie_discount_percentage: String(
          Number(settingsRow.ie_discount_percentage || 0) * 100,
        ).replace(".", ","),
        max_total_discount_percentage:
          settingsRow.max_total_discount_percentage !== null &&
          settingsRow.max_total_discount_percentage !== undefined
            ? String(
                Number(settingsRow.max_total_discount_percentage) * 100,
              ).replace(".", ",")
            : "",
        max_loyalty_discount_percentage:
          settingsRow.max_loyalty_discount_percentage !== null &&
          settingsRow.max_loyalty_discount_percentage !== undefined
            ? String(
                Number(settingsRow.max_loyalty_discount_percentage) * 100,
              ).replace(".", ",")
            : "",
        allow_loyalty_discount:
          Number(settingsRow.allow_loyalty_discount) === 1,
        allow_campaign_discount:
          Number(settingsRow.allow_campaign_discount) === 1,
        allow_ie_discount: Number(settingsRow.allow_ie_discount) === 1,
      });
    }
  }

  async function loadAll() {
    try {
      setLoading(true);

      await Promise.all([
        loadBillingRanges(),
        loadPaymentMethods(),
        loadPromotions(),
        loadProducts(),
        loadSettings(),
      ]);
    } catch (error) {
      console.error(error);
      toast({
        title: "Erro ao carregar Price Engine",
        description:
          "Não foi possível carregar os dados administrativos da price engine.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  /* ==========================================================
     LABELS AUXILIARES
  ========================================================== */

  const productMap = useMemo(() => {
    const map = new Map<number, ProductOption>();
    for (const p of products) {
      map.set(p.id_produto, p);
    }
    return map;
  }, [products]);

  /* ==========================================================
     FILTROS
  ========================================================== */

  const filteredBillingRanges = useMemo(() => {
    const query = searchBilling.trim().toLowerCase();
    if (!query) return billingRanges;

    return billingRanges.filter((item) =>
      item.name.toLowerCase().includes(query),
    );
  }, [billingRanges, searchBilling]);

  const paymentGroups = useMemo(() => {
    const groups = new Map<string, PaymentMethodGroup>();

    for (const item of paymentMethods) {
      const info = extractInstallmentInfo(item);
      const billingRangeName = String(item.billing_range_name || "Sem faixa");
      const groupKey = `${info.baseCode}__${billingRangeName}`;

      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          key: groupKey,
          baseName: info.baseName || item.name,
          baseCode: info.baseCode || String(item.code || ""),
          billingRangeName,
          isInstallmentGroup: info.isInstallment,
          items: [],
        });
      }

      const group = groups.get(groupKey)!;
      group.items.push(item);
      if (info.isInstallment) {
        group.isInstallmentGroup = true;
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      return (
        a.baseName.localeCompare(b.baseName, "pt-BR") ||
        a.billingRangeName.localeCompare(b.billingRangeName, "pt-BR")
      );
    });
  }, [paymentMethods]);

  const filteredPaymentGroups = useMemo(() => {
    const query = searchPayment.trim().toLowerCase();
    if (!query) return paymentGroups;

    return paymentGroups.filter((group) => {
      const summary = buildInstallmentSummary(group.items).toLowerCase();

      return (
        group.baseName.toLowerCase().includes(query) ||
        group.baseCode.toLowerCase().includes(query) ||
        group.billingRangeName.toLowerCase().includes(query) ||
        summary.includes(query) ||
        group.items.some((item) => {
          const percentage = getPaymentAdjustmentPercentage(item);
          return (
            String(item.name || "")
              .toLowerCase()
              .includes(query) ||
            String(item.code || "")
              .toLowerCase()
              .includes(query) ||
            adjustmentTypeLabel(item.adjustment_type)
              .toLowerCase()
              .includes(query) ||
            formatPercent(percentage).toLowerCase().includes(query)
          );
        })
      );
    });
  }, [paymentGroups, searchPayment]);

  const filteredPromotions = useMemo(() => {
    const query = searchPromotions.trim().toLowerCase();
    if (!query) return promotions;

    return promotions.filter((promo) => {
      const product = productMap.get(promo.id_produto);

      return (
        String(product?.nome || "")
          .toLowerCase()
          .includes(query) ||
        String(product?.part_number || "")
          .toLowerCase()
          .includes(query)
      );
    });
  }, [promotions, searchPromotions, productMap]);

  /* ==========================================================
     FORM HELPERS PAYMENT
  ========================================================== */

  function resetPaymentForm() {
    setPaymentForm({
      name: "",
      code: "",
      billing_range_id: "",
      adjustment_type: "discount",
      adjustment_percentage: "",
      is_active: true,
      installments_enabled: false,
      max_installments: 1,
      installments: buildInstallments(1),
    });
  }

  function updateMaxInstallments(nextMax: number) {
    const safeMax = Math.min(Math.max(Number(nextMax) || 1, 1), 12);

    setPaymentForm((prev) => {
      const existingMap = new Map(
        prev.installments.map((item) => [item.number, item]),
      );

      const nextInstallments = Array.from({ length: safeMax }, (_, index) => {
        const installmentNumber = index + 1;
        const existing = existingMap.get(installmentNumber);

        return (
          existing || {
            number: installmentNumber,
            adjustment_type: "markup" as const,
            adjustment_percentage: "",
          }
        );
      });

      return {
        ...prev,
        max_installments: safeMax,
        installments: nextInstallments,
      };
    });
  }

  function updateInstallmentField(
    number: number,
    field: "adjustment_type" | "adjustment_percentage",
    value: string,
  ) {
    setPaymentForm((prev) => ({
      ...prev,
      installments: prev.installments.map((item) =>
        item.number === number ? { ...item, [field]: value } : item,
      ),
    }));
  }

  function togglePaymentGroup(groupKey: string) {
    setExpandedPaymentGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  }

  /* ==========================================================
     OPEN / RESET FORMS
  ========================================================== */

  function openNewBillingDialog() {
    setEditingBilling(null);
    setBillingForm({
      name: "",
      min_value: "",
      max_value: "",
      discount_percentage: "",
      is_active: true,
    });
    setBillingDialogOpen(true);
  }

  function openEditBillingDialog(item: BillingRange) {
    setEditingBilling(item);
    setBillingForm({
      name: item.name,
      min_value: String(item.min_value ?? 0),
      max_value: item.max_value !== null ? String(item.max_value) : "",
      discount_percentage: String(
        (item.discount_percentage || 0) * 100,
      ).replace(".", ","),
      is_active: Number(item.is_active) === 1,
    });
    setBillingDialogOpen(true);
  }

  function openNewPaymentDialog() {
    setEditingPayment(null);
    resetPaymentForm();
    setPaymentDialogOpen(true);
  }

  function openEditPaymentDialog(item: PaymentMethod) {
    const percentage = getPaymentAdjustmentPercentage(item);
    const inferredInstallmentsEnabled = inferInstallmentsEnabled(
      item.name,
      item.code || "",
    );

    setEditingPayment(item);
    setPaymentForm({
      name: item.name,
      code: item.code || "",
      billing_range_id: item.billing_range_id
        ? String(item.billing_range_id)
        : "",
      adjustment_type:
        item.adjustment_type === "markup" ? "markup" : "discount",
      adjustment_percentage:
        percentage !== null && percentage !== undefined
          ? String(Number(percentage) * 100).replace(".", ",")
          : "",
      is_active: Number(item.rule_active ?? item.payment_method_active) === 1,
      installments_enabled: inferredInstallmentsEnabled,
      max_installments: 1,
      installments: buildInstallments(1),
    });
    setPaymentDialogOpen(true);
  }

  function openNewPromotionDialog() {
    setEditingPromotion(null);
    setPromotionForm({
      id_produto: "",
      desconto_promocional: "",
      valida_de: "",
      valida_ate: "",
      ativo: true,
    });
    setPromotionDialogOpen(true);
  }

  function openEditPromotionDialog(item: Promotion) {
    setEditingPromotion(item);
    setPromotionForm({
      id_produto: String(item.id_produto),
      desconto_promocional: String(item.desconto_promocional).replace(".", ","),
      valida_de: item.valida_de,
      valida_ate: item.valida_ate,
      ativo: Number(item.ativo) === 1,
    });
    setPromotionDialogOpen(true);
  }

  /* ==========================================================
     IMPORTAÇÃO DE PROMOÇÕES
  ========================================================== */

  function handleDownloadPromotionTemplate() {
    const csv = [
      "part_number,desconto_promocional,valida_de,valida_ate,ativo",
      "62100019,10,2026-04-01,2026-04-30,1",
      "62105442,15,2026-04-05,2026-04-20,1",
      "62112192,5,2026-04-10,2026-04-25,0",
    ].join("\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "modelo-importacao-promocoes.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  function handleOpenPromotionFileSelector() {
    fileInputPromotionsRef.current?.click();
  }

  async function handleImportPromotionsPlanilha(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    try {
      setImportingPromotions(true);

      const formData = new FormData();
      formData.append("arquivo", file);

      const data = await apiFetch("/api/admin/pricing/promotions/import", {
        method: "POST",
        body: formData,
      });

      toast({
        title: "Importação concluída",
        description:
          data?.message || "As promoções foram importadas com sucesso.",
      });

      await loadPromotions();
    } catch (error: any) {
      console.error(error);
      toast({
        title: "Erro ao importar promoções",
        description: error?.message || "Não foi possível importar a planilha.",
        variant: "destructive",
      });
    } finally {
      setImportingPromotions(false);

      if (fileInputPromotionsRef.current) {
        fileInputPromotionsRef.current.value = "";
      }
    }
  }

  /* ==========================================================
     SUBMITS
  ========================================================== */

  async function handleSaveBillingRange() {
    try {
      setSavingBilling(true);

      const payload = {
        name: billingForm.name.trim(),
        min_value: toNumberInput(billingForm.min_value),
        max_value:
          billingForm.max_value.trim() === ""
            ? null
            : toNumberInput(billingForm.max_value),
        discount_percentage:
          toNumberInput(billingForm.discount_percentage) / 100,
        is_active: billingForm.is_active ? 1 : 0,
      };

      if (!payload.name) {
        throw new Error("Informe o nome da faixa.");
      }

      if (editingBilling) {
        await sendJson(
          `/api/admin/pricing/billing-ranges/${editingBilling.id}`,
          "PUT",
          payload,
        );
        toast({
          title: "Faixa atualizada",
          description: "A faixa de faturamento foi atualizada com sucesso.",
        });
      } else {
        await sendJson("/api/admin/pricing/billing-ranges", "POST", payload);
        toast({
          title: "Faixa criada",
          description: "A nova faixa de faturamento foi criada com sucesso.",
        });
      }

      setBillingDialogOpen(false);
      await loadBillingRanges();
    } catch (error: any) {
      console.error(error);
      toast({
        title: "Erro ao salvar faixa",
        description: error?.message || "Não foi possível salvar a faixa.",
        variant: "destructive",
      });
    } finally {
      setSavingBilling(false);
    }
  }

  async function handleSavePaymentMethod() {
    try {
      setSavingPayment(true);

      if (!paymentForm.name.trim()) {
        throw new Error("Informe o nome da forma de pagamento.");
      }

      if (!paymentForm.code.trim()) {
        throw new Error("Informe o código da forma de pagamento.");
      }

      if (!Number(paymentForm.billing_range_id)) {
        throw new Error("Selecione a faixa de faturamento.");
      }

      if (editingPayment?.rule_id) {
        const payload = {
          name: paymentForm.name.trim(),
          code: paymentForm.code.trim() || null,
          billing_range_id: Number(paymentForm.billing_range_id),
          adjustment_type: paymentForm.adjustment_type,
          adjustment_percentage:
            toNumberInput(paymentForm.adjustment_percentage) / 100,
          is_active: paymentForm.is_active ? 1 : 0,
        };

        if (payload.adjustment_percentage < 0) {
          throw new Error("O percentual não pode ser negativo.");
        }

        await sendJson(
          `/api/admin/pricing/payment-methods/${editingPayment.rule_id}`,
          "PUT",
          payload,
        );

        toast({
          title: "Forma de pagamento atualizada",
          description: "A forma de pagamento foi atualizada com sucesso.",
        });

        setPaymentDialogOpen(false);
        await loadPaymentMethods();
        return;
      }

      if (!paymentForm.installments_enabled) {
        const payload = {
          name: paymentForm.name.trim(),
          code: paymentForm.code.trim() || null,
          billing_range_id: Number(paymentForm.billing_range_id),
          adjustment_type: paymentForm.adjustment_type,
          adjustment_percentage:
            toNumberInput(paymentForm.adjustment_percentage) / 100,
          is_active: paymentForm.is_active ? 1 : 0,
          installments_enabled: false,
        };

        if (payload.adjustment_percentage < 0) {
          throw new Error("O percentual não pode ser negativo.");
        }

        await sendJson("/api/admin/pricing/payment-methods", "POST", payload);

        toast({
          title: "Forma de pagamento criada",
          description: "A nova forma de pagamento foi criada com sucesso.",
        });

        setPaymentDialogOpen(false);
        await loadPaymentMethods();
        return;
      }

      if (paymentForm.max_installments < 1) {
        throw new Error("Informe uma quantidade válida de parcelas.");
      }

      if (paymentForm.installments.length === 0) {
        throw new Error("Configure ao menos uma parcela.");
      }

      const installmentsPayload = paymentForm.installments.map((item) => {
        const parsedPercentage =
          toNumberInput(item.adjustment_percentage || "0") / 100;

        if (parsedPercentage < 0) {
          throw new Error(
            `O percentual da parcela ${item.number}x não pode ser negativo.`,
          );
        }

        return {
          number: item.number,
          adjustment_type: item.adjustment_type,
          adjustment_percentage: parsedPercentage,
        };
      });

      const payload = {
        name: paymentForm.name.trim(),
        code: paymentForm.code.trim() || null,
        billing_range_id: Number(paymentForm.billing_range_id),
        is_active: paymentForm.is_active ? 1 : 0,
        installments_enabled: true,
        installments: installmentsPayload,
      };

      await sendJson("/api/admin/pricing/payment-methods", "POST", payload);

      toast({
        title: "Forma parcelada criada",
        description: "As parcelas foram criadas com sucesso.",
      });

      setPaymentDialogOpen(false);
      await loadPaymentMethods();
    } catch (error: any) {
      console.error(error);
      toast({
        title: "Erro ao salvar forma de pagamento",
        description:
          error?.message || "Não foi possível salvar a forma de pagamento.",
        variant: "destructive",
      });
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleSavePromotion() {
    try {
      setSavingPromotion(true);

      const payload = {
        id_produto: Number(promotionForm.id_produto),
        desconto_promocional:
          toNumberInput(promotionForm.desconto_promocional) / 100,
        valida_de: promotionForm.valida_de,
        valida_ate: promotionForm.valida_ate,
        ativo: promotionForm.ativo ? 1 : 0,
      };

      if (!payload.id_produto) throw new Error("Selecione o produto.");
      if (!payload.valida_de) throw new Error("Informe a data inicial.");
      if (!payload.valida_ate) throw new Error("Informe a data final.");

      if (editingPromotion) {
        await sendJson(
          `/api/admin/pricing/promotions/${editingPromotion.id_promocao}`,
          "PUT",
          payload,
        );
        toast({
          title: "Promoção atualizada",
          description: "A promoção foi atualizada com sucesso.",
        });
      } else {
        await sendJson("/api/admin/pricing/promotions", "POST", payload);
        toast({
          title: "Promoção criada",
          description: "A nova promoção foi criada com sucesso.",
        });
      }

      setPromotionDialogOpen(false);
      await loadPromotions();
    } catch (error: any) {
      console.error(error);
      toast({
        title: "Erro ao salvar promoção",
        description: error?.message || "Não foi possível salvar a promoção.",
        variant: "destructive",
      });
    } finally {
      setSavingPromotion(false);
    }
  }

  async function handleSaveSettings() {
    try {
      if (!settings?.id) throw new Error("Configurações não carregadas.");

      setSavingSettings(true);

      const payload = {
        ie_discount_percentage:
          settingsForm.ie_discount_percentage.trim() === ""
            ? 0
            : toNumberInput(settingsForm.ie_discount_percentage) / 100,

        max_total_discount_percentage:
          settingsForm.max_total_discount_percentage.trim() === ""
            ? null
            : toNumberInput(settingsForm.max_total_discount_percentage) / 100,

        max_loyalty_discount_percentage:
          settingsForm.max_loyalty_discount_percentage.trim() === ""
            ? 0
            : toNumberInput(settingsForm.max_loyalty_discount_percentage) / 100,

        allow_loyalty_discount: settingsForm.allow_loyalty_discount ? 1 : 0,
        allow_campaign_discount: settingsForm.allow_campaign_discount ? 1 : 0,
        allow_ie_discount: settingsForm.allow_ie_discount ? 1 : 0,
      };

      await sendJson(
        `/api/admin/pricing/settings/${settings.id}`,
        "PUT",
        payload,
      );

      toast({
        title: "Configurações atualizadas",
        description:
          "As configurações gerais da engine foram salvas com sucesso.",
      });

      setSettingsDialogOpen(false);
      await loadSettings();
    } catch (error: any) {
      console.error(error);
      toast({
        title: "Erro ao salvar configurações",
        description:
          error?.message || "Não foi possível salvar as configurações gerais.",
        variant: "destructive",
      });
    } finally {
      setSavingSettings(false);
    }
  }

  /* ==========================================================
     DELETES
  ========================================================== */

  async function handleDeleteBillingRange(item: BillingRange) {
    const confirmed = window.confirm(`Deseja remover a faixa "${item.name}"?`);
    if (!confirmed) return;

    try {
      await sendJson(`/api/admin/pricing/billing-ranges/${item.id}`, "DELETE");
      toast({
        title: "Faixa removida",
        description: "A faixa de faturamento foi removida com sucesso.",
      });
      await loadBillingRanges();
    } catch (error) {
      console.error(error);
      toast({
        title: "Erro ao remover faixa",
        description: "Não foi possível remover a faixa.",
        variant: "destructive",
      });
    }
  }

  async function handleDeletePaymentMethod(item: PaymentMethod) {
    const confirmed = window.confirm(
      `Deseja remover a regra da forma de pagamento "${item.name}"?`,
    );
    if (!confirmed) return;

    if (!item.rule_id) {
      toast({
        title: "Erro ao remover forma de pagamento",
        description: "Regra de pagamento inválida.",
        variant: "destructive",
      });
      return;
    }

    try {
      await sendJson(
        `/api/admin/pricing/payment-methods/${item.rule_id}`,
        "DELETE",
      );
      toast({
        title: "Forma de pagamento removida",
        description: "A forma de pagamento foi removida com sucesso.",
      });
      await loadPaymentMethods();
    } catch (error) {
      console.error(error);
      toast({
        title: "Erro ao remover forma de pagamento",
        description: "Não foi possível remover a forma de pagamento.",
        variant: "destructive",
      });
    }
  }

  async function handleDeletePromotion(item: Promotion) {
    const confirmed = window.confirm("Deseja remover esta promoção?");
    if (!confirmed) return;

    try {
      await sendJson(
        `/api/admin/pricing/promotions/${item.id_promocao}`,
        "DELETE",
      );
      toast({
        title: "Promoção removida",
        description: "A promoção foi removida com sucesso.",
      });
      await loadPromotions();
    } catch (error) {
      console.error(error);
      toast({
        title: "Erro ao remover promoção",
        description: "Não foi possível remover a promoção.",
        variant: "destructive",
      });
    }
  }

  /* ==========================================================
     UI LOADING
  ========================================================== */

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="animate-pulse text-muted-foreground">
          Carregando administração da Price Engine...
        </p>
      </div>
    );
  }

  /* ==========================================================
     RENDER
  ========================================================== */

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold">Price Engine</h1>
        <p className="text-muted-foreground">
          Gerencie as regras comerciais que alimentam a formação automática de
          preços.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Percent className="h-4 w-4" />
              Faixas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{billingRanges.length}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              Pagamentos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{paymentMethods.length}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Tag className="h-4 w-4" />
              Promoções
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{promotions.length}</p>
          </CardContent>
        </Card>

        <Card className="border-dashed">
          <CardContent className="h-full flex items-center justify-center p-6">
            <Button variant="outline" className="w-full" onClick={loadAll}>
              <RefreshCcw className="mr-2 h-4 w-4" />
              Atualizar
            </Button>
          </CardContent>
        </Card>
      </section>

      <section className="flex flex-wrap gap-2">
        <Button
          variant={activeTab === "products" ? "default" : "outline"}
          onClick={() => setActiveTab("products")}
        >
          Produtos
        </Button>

        <Button
          variant={activeTab === "billing-ranges" ? "default" : "outline"}
          onClick={() => setActiveTab("billing-ranges")}
        >
          Faixas de Faturamento
        </Button>

        <Button
          variant={activeTab === "payment-methods" ? "default" : "outline"}
          onClick={() => setActiveTab("payment-methods")}
        >
          Formas de Pagamento
        </Button>

        <Button
          variant={activeTab === "promotions" ? "default" : "outline"}
          onClick={() => setActiveTab("promotions")}
        >
          Promoções
        </Button>

        <Button
          variant={activeTab === "settings" ? "default" : "outline"}
          onClick={() => setActiveTab("settings")}
        >
          Configurações Gerais
        </Button>
      </section>

      {activeTab === "products" && <PricingProductsTab />}

      {activeTab === "billing-ranges" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Faixas de Faturamento</CardTitle>
              <p className="text-sm text-muted-foreground">
                Defina as faixas de volume e seus respectivos descontos por
                faturamento.
              </p>
            </div>

            <div className="flex gap-2">
              <div className="w-72">
                <Input
                  placeholder="Buscar faixa..."
                  value={searchBilling}
                  onChange={(e) => setSearchBilling(e.target.value)}
                />
              </div>

              <Button onClick={openNewBillingDialog}>
                <Plus className="mr-2 h-4 w-4" />
                Nova Faixa
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-3 pr-4 font-medium">Nome</th>
                    <th className="py-3 pr-4 font-medium">Mínimo</th>
                    <th className="py-3 pr-4 font-medium">Máximo</th>
                    <th className="py-3 pr-4 font-medium">Desconto</th>
                    <th className="py-3 pr-4 font-medium">Ativa</th>
                    <th className="py-3 pr-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBillingRanges.map((item) => (
                    <tr key={item.id} className="border-b align-middle">
                      <td className="py-3 pr-4 font-medium">{item.name}</td>
                      <td className="py-3 pr-4">
                        {formatMoney(item.min_value)}
                      </td>
                      <td className="py-3 pr-4">
                        {item.max_value !== null
                          ? formatMoney(item.max_value)
                          : "Sem teto"}
                      </td>
                      <td className="py-3 pr-4">
                        {formatPercent(item.discount_percentage)}
                      </td>
                      <td className="py-3 pr-4">
                        {yesNoLabel(item.is_active)}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditBillingDialog(item)}
                          >
                            <Edit className="mr-2 h-3 w-3" />
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleDeleteBillingRange(item)}
                          >
                            <Trash2 className="mr-2 h-3 w-3" />
                            Excluir
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredBillingRanges.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Nenhuma faixa encontrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === "payment-methods" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Formas de Pagamento</CardTitle>
              <p className="text-sm text-muted-foreground">
                Gerencie as formas de pagamento e suas regras por faixa.
              </p>
            </div>

            <div className="flex gap-2">
              <div className="w-72">
                <Input
                  placeholder="Buscar forma de pagamento..."
                  value={searchPayment}
                  onChange={(e) => setSearchPayment(e.target.value)}
                />
              </div>

              <Button onClick={openNewPaymentDialog}>
                <Plus className="mr-2 h-4 w-4" />
                Nova Forma
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1200px] text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-3 pr-4 font-medium">Nome</th>
                    <th className="py-3 pr-4 font-medium">Código base</th>
                    <th className="py-3 pr-4 font-medium">Faixa</th>
                    <th className="py-3 pr-4 font-medium">Resumo</th>
                    <th className="py-3 pr-4 font-medium">Ativa</th>
                    <th className="py-3 pr-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPaymentGroups.map((group) => {
                    const isExpanded = Boolean(expandedPaymentGroups[group.key]);
                    const isGroupActive = group.items.every(
                      (item) =>
                        Number(item.rule_active ?? item.payment_method_active) === 1,
                    );

                    if (!group.isInstallmentGroup) {
                      const item = group.items[0];
                      const percentage = getPaymentAdjustmentPercentage(item);

                      return (
                        <tr key={group.key} className="border-b align-middle">
                          <td className="py-3 pr-4 font-medium">
                            {group.baseName}
                          </td>
                          <td className="py-3 pr-4">{group.baseCode || "—"}</td>
                          <td className="py-3 pr-4">{group.billingRangeName}</td>
                          <td className="py-3 pr-4">
                            {adjustmentTypeLabel(item.adjustment_type)} ·{" "}
                            {formatPercent(percentage)}
                          </td>
                          <td className="py-3 pr-4">
                            {yesNoLabel(isGroupActive)}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditPaymentDialog(item)}
                              >
                                <Edit className="mr-2 h-3 w-3" />
                                Editar
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleDeletePaymentMethod(item)}
                              >
                                <Trash2 className="mr-2 h-3 w-3" />
                                Excluir
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <>
                        <tr
                          key={group.key}
                          className="border-b align-middle bg-muted/20"
                        >
                          <td className="py-3 pr-4 font-medium">
                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2"
                                onClick={() => togglePaymentGroup(group.key)}
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-4 w-4" />
                                ) : (
                                  <ChevronRight className="h-4 w-4" />
                                )}
                              </Button>
                              <div>
                                <p className="font-medium">{group.baseName}</p>
                                <p className="text-xs text-muted-foreground">
                                  {group.items.length} parcelas configuradas
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-4">{group.baseCode || "—"}</td>
                          <td className="py-3 pr-4">{group.billingRangeName}</td>
                          <td className="py-3 pr-4">
                            <div className="text-sm">
                              {buildInstallmentSummary(group.items)}
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            {yesNoLabel(isGroupActive)}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex justify-end">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => togglePaymentGroup(group.key)}
                              >
                                {isExpanded ? "Recolher" : "Gerenciar"}
                              </Button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="border-b bg-background">
                            <td colSpan={6} className="p-0">
                              <div className="px-4 py-4">
                                <div className="rounded-md border overflow-hidden">
                                  <table className="w-full text-sm">
                                    <thead className="bg-muted/40">
                                      <tr className="text-left">
                                        <th className="py-3 px-4 font-medium">
                                          Parcela
                                        </th>
                                        <th className="py-3 px-4 font-medium">
                                          Código
                                        </th>
                                        <th className="py-3 px-4 font-medium">
                                          Tipo
                                        </th>
                                        <th className="py-3 px-4 font-medium">
                                          Percentual
                                        </th>
                                        <th className="py-3 px-4 font-medium">
                                          Ativa
                                        </th>
                                        <th className="py-3 px-4 font-medium text-right">
                                          Ações
                                        </th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {[...group.items]
                                        .sort(
                                          (a, b) =>
                                            getInstallmentNumber(a) -
                                            getInstallmentNumber(b),
                                        )
                                        .map((item) => {
                                          const percentage =
                                            getPaymentAdjustmentPercentage(item);

                                          return (
                                            <tr
                                              key={
                                                item.rule_id ??
                                                item.payment_method_id
                                              }
                                              className="border-t"
                                            >
                                              <td className="py-3 px-4 font-medium">
                                                {getInstallmentNumber(item)}x
                                              </td>
                                              <td className="py-3 px-4">
                                                {item.code || "—"}
                                              </td>
                                              <td className="py-3 px-4">
                                                {adjustmentTypeLabel(
                                                  item.adjustment_type,
                                                )}
                                              </td>
                                              <td className="py-3 px-4">
                                                {formatPercent(percentage)}
                                              </td>
                                              <td className="py-3 px-4">
                                                {yesNoLabel(
                                                  item.rule_active ??
                                                    item.payment_method_active,
                                                )}
                                              </td>
                                              <td className="py-3 px-4">
                                                <div className="flex justify-end gap-2">
                                                  <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                      openEditPaymentDialog(item)
                                                    }
                                                  >
                                                    <Edit className="mr-2 h-3 w-3" />
                                                    Editar
                                                  </Button>
                                                  <Button
                                                    size="sm"
                                                    variant="destructive"
                                                    onClick={() =>
                                                      handleDeletePaymentMethod(
                                                        item,
                                                      )
                                                    }
                                                  >
                                                    <Trash2 className="mr-2 h-3 w-3" />
                                                    Excluir
                                                  </Button>
                                                </div>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}

                  {filteredPaymentGroups.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Nenhuma forma de pagamento encontrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === "promotions" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Promoções e Campanhas</CardTitle>
              <p className="text-sm text-muted-foreground">
                Gerencie descontos temporários por produto.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="w-72">
                <Input
                  placeholder="Buscar promoção..."
                  value={searchPromotions}
                  onChange={(e) => setSearchPromotions(e.target.value)}
                />
              </div>

              <Button
                variant="outline"
                onClick={handleDownloadPromotionTemplate}
              >
                <Download className="mr-2 h-4 w-4" />
                Baixar modelo
              </Button>

              <Button
                variant="outline"
                onClick={handleOpenPromotionFileSelector}
                disabled={importingPromotions}
              >
                <Upload className="mr-2 h-4 w-4" />
                {importingPromotions ? "Importando..." : "Importar planilha"}
              </Button>

              <Button onClick={openNewPromotionDialog}>
                <Plus className="mr-2 h-4 w-4" />
                Nova Promoção
              </Button>

              <input
                ref={fileInputPromotionsRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={handleImportPromotionsPlanilha}
              />
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-900 dark:text-amber-300">
              <p className="font-medium">Formato esperado da planilha</p>
              <p className="mt-1">
                A planilha deve conter as colunas:
                <strong>
                  {" "}
                  part_number, desconto_promocional, valida_de, valida_ate,
                  ativo
                </strong>
              </p>
              <p className="mt-1">
                O sistema fará o vínculo pelo <strong>part_number</strong>.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-3 pr-4 font-medium">Produto</th>
                    <th className="py-3 pr-4 font-medium">Part Number</th>
                    <th className="py-3 pr-4 font-medium">Desconto</th>
                    <th className="py-3 pr-4 font-medium">De</th>
                    <th className="py-3 pr-4 font-medium">Até</th>
                    <th className="py-3 pr-4 font-medium">Ativa</th>
                    <th className="py-3 pr-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPromotions.map((item) => {
                    const product = productMap.get(item.id_produto);

                    return (
                      <tr
                        key={item.id_promocao}
                        className="border-b align-middle"
                      >
                        <td className="py-3 pr-4 font-medium">
                          {product?.nome || "Produto não encontrado"}
                        </td>
                        <td className="py-3 pr-4">
                          {product?.part_number || "—"}
                        </td>
                        <td className="py-3 pr-4">
                          {formatPercent(item.desconto_promocional)}
                        </td>
                        <td className="py-3 pr-4">{item.valida_de}</td>
                        <td className="py-3 pr-4">{item.valida_ate}</td>
                        <td className="py-3 pr-4">{yesNoLabel(item.ativo)}</td>
                        <td className="py-3 pr-4">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditPromotionDialog(item)}
                            >
                              <Edit className="mr-2 h-3 w-3" />
                              Editar
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleDeletePromotion(item)}
                            >
                              <Trash2 className="mr-2 h-3 w-3" />
                              Excluir
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredPromotions.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-muted-foreground"
                      >
                        Nenhuma promoção encontrada.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === "settings" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Configurações Gerais</CardTitle>
              <p className="text-sm text-muted-foreground">
                Defina regras globais da price engine.
              </p>
            </div>

            <Button onClick={() => setSettingsDialogOpen(true)}>
              <Settings2 className="mr-2 h-4 w-4" />
              Editar Configurações
            </Button>
          </CardHeader>

          <CardContent>
            {settings ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Desconto IE</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">
                      {formatPercent(settings.ie_discount_percentage)}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Fidelidade Máxima</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">
                      {formatPercent(settings.max_loyalty_discount_percentage)}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">
                      Permite Fidelidade
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">
                      {yesNoLabel(settings.allow_loyalty_discount)}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Permite Campanha</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">
                      {yesNoLabel(settings.allow_campaign_discount)}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Permite IE</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">
                      {yesNoLabel(settings.allow_ie_discount)}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Desconto Máximo</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold">
                      {settings.max_total_discount_percentage !== null
                        ? formatPercent(settings.max_total_discount_percentage)
                        : "—"}
                    </p>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div className="py-10 text-center text-muted-foreground">
                Configurações ainda não carregadas.
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={billingDialogOpen} onOpenChange={setBillingDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingBilling ? "Editar Faixa" : "Nova Faixa"}
            </DialogTitle>
            <DialogDescription>
              Cadastre ou ajuste uma faixa de faturamento da engine.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="billing_name">Nome</Label>
              <Input
                id="billing_name"
                value={billingForm.name}
                onChange={(e) =>
                  setBillingForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Ex.: Acima de R$ 300 mil"
              />
            </div>

            <div className="grid gap-2 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="billing_min">Valor mínimo</Label>
                <Input
                  id="billing_min"
                  type="number"
                  step="0.01"
                  value={billingForm.min_value}
                  onChange={(e) =>
                    setBillingForm((prev) => ({
                      ...prev,
                      min_value: e.target.value,
                    }))
                  }
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="billing_max">Valor máximo</Label>
                <Input
                  id="billing_max"
                  type="number"
                  step="0.01"
                  value={billingForm.max_value}
                  onChange={(e) =>
                    setBillingForm((prev) => ({
                      ...prev,
                      max_value: e.target.value,
                    }))
                  }
                  placeholder="Deixe vazio para sem teto"
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="billing_discount">Desconto (%)</Label>
              <Input
                id="billing_discount"
                type="text"
                value={billingForm.discount_percentage}
                onChange={(e) =>
                  setBillingForm((prev) => ({
                    ...prev,
                    discount_percentage: e.target.value,
                  }))
                }
                placeholder="Ex.: 10"
              />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={billingForm.is_active}
                onChange={(e) =>
                  setBillingForm((prev) => ({
                    ...prev,
                    is_active: e.target.checked,
                  }))
                }
              />
              Faixa ativa
            </label>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBillingDialogOpen(false)}
            >
              Cancelar
            </Button>
            <Button onClick={handleSaveBillingRange} disabled={savingBilling}>
              {savingBilling ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen}>
        <DialogContent className="w-[96vw] max-w-4xl h-[90vh] p-0 overflow-hidden flex flex-col">
          <div className="shrink-0 border-b bg-background px-6 py-4">
            <DialogHeader>
              <DialogTitle>
                {editingPayment
                  ? "Editar Forma de Pagamento"
                  : "Nova Forma de Pagamento"}
              </DialogTitle>
              <DialogDescription>
                Cadastre ou ajuste uma forma de pagamento e sua regra por faixa.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="grid gap-6">
              <div className="rounded-lg border p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold">Dados básicos</h3>
                  <p className="text-xs text-muted-foreground">
                    Defina o identificador principal da forma de pagamento.
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="payment_name">Nome</Label>
                    <Input
                      id="payment_name"
                      value={paymentForm.name}
                      onChange={(e) =>
                        setPaymentForm((prev) => ({
                          ...prev,
                          name: e.target.value,
                        }))
                      }
                      placeholder="Ex.: Cartão de crédito"
                    />
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="payment_code">Código base</Label>
                    <Input
                      id="payment_code"
                      value={paymentForm.code}
                      onChange={(e) =>
                        setPaymentForm((prev) => ({
                          ...prev,
                          code: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="Ex.: CREDITO"
                    />
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label>Faixa de Faturamento</Label>
                  <select
                    className="border rounded-md px-3 py-2 bg-background"
                    value={paymentForm.billing_range_id}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        billing_range_id: e.target.value,
                      }))
                    }
                  >
                    <option value="">Selecione</option>
                    {billingRanges
                      .filter((range) => Number(range.is_active) === 1)
                      .map((range) => (
                        <option key={range.id} value={String(range.id)}>
                          {range.name}
                        </option>
                      ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={paymentForm.is_active}
                    onChange={(e) =>
                      setPaymentForm((prev) => ({
                        ...prev,
                        is_active: e.target.checked,
                      }))
                    }
                  />
                  Forma ativa
                </label>
              </div>

              <div className="rounded-lg border p-4 space-y-4">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Estratégia de cobrança
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Escolha se a forma será simples ou parcelada.
                    </p>
                  </div>

                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={paymentForm.installments_enabled}
                      disabled={Boolean(editingPayment)}
                      onChange={(e) => {
                        const checked = e.target.checked;

                        setPaymentForm((prev) => ({
                          ...prev,
                          installments_enabled: checked,
                          max_installments: checked
                            ? Math.max(prev.max_installments, 2)
                            : 1,
                          installments: checked
                            ? buildInstallments(
                                Math.max(prev.max_installments, 2),
                              )
                            : buildInstallments(1),
                        }));
                      }}
                    />
                    Habilitar parcelas
                  </label>
                </div>

                {editingPayment && (
                  <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    Na edição, o modo parcelado/simples fica travado para evitar
                    conflito com regras já cadastradas.
                  </div>
                )}

                {!paymentForm.installments_enabled ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="grid gap-2">
                      <Label>Tipo de ajuste</Label>
                      <select
                        className="border rounded-md px-3 py-2 bg-background"
                        value={paymentForm.adjustment_type}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            adjustment_type: e.target.value as
                              | "discount"
                              | "markup",
                          }))
                        }
                      >
                        <option value="discount">Desconto</option>
                        <option value="markup">Acréscimo</option>
                      </select>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="payment_adjustment_percentage">
                        Percentual (%)
                      </Label>
                      <Input
                        id="payment_adjustment_percentage"
                        type="text"
                        value={paymentForm.adjustment_percentage}
                        onChange={(e) =>
                          setPaymentForm((prev) => ({
                            ...prev,
                            adjustment_percentage: e.target.value,
                          }))
                        }
                        placeholder="Ex.: 5"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    <div className="grid gap-4 md:grid-cols-[220px_1fr] md:items-end">
                      <div className="grid gap-2">
                        <Label htmlFor="payment_max_installments">
                          Quantidade máxima de parcelas
                        </Label>
                        <Input
                          id="payment_max_installments"
                          type="number"
                          min="1"
                          max="12"
                          value={paymentForm.max_installments}
                          onChange={(e) =>
                            updateMaxInstallments(Number(e.target.value))
                          }
                        />
                      </div>

                      <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                        Dica: mantenha a progressão visualmente coerente.
                        Exemplo: 1x e 2x sem taxa, 3x em diante com acréscimo
                        progressivo.
                      </div>
                    </div>

                    <div className="rounded-lg border overflow-hidden">
                      <div className="grid grid-cols-[90px_160px_1fr] gap-3 border-b bg-muted/40 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <div>Parcela</div>
                        <div>Tipo</div>
                        <div>Percentual</div>
                      </div>

                      <div className="max-h-[320px] overflow-y-auto">
                        <div className="divide-y">
                          {paymentForm.installments.map((item) => (
                            <div
                              key={item.number}
                              className="grid grid-cols-[90px_160px_1fr] gap-3 px-4 py-3 items-center"
                            >
                              <div className="font-medium">{item.number}x</div>

                              <div>
                                <select
                                  className="w-full border rounded-md px-3 py-2 bg-background text-sm"
                                  value={item.adjustment_type}
                                  onChange={(e) =>
                                    updateInstallmentField(
                                      item.number,
                                      "adjustment_type",
                                      e.target.value,
                                    )
                                  }
                                >
                                  <option value="markup">Acréscimo</option>
                                  <option value="discount">Desconto</option>
                                </select>
                              </div>

                              <div>
                                <Input
                                  type="text"
                                  value={item.adjustment_percentage}
                                  onChange={(e) =>
                                    updateInstallmentField(
                                      item.number,
                                      "adjustment_percentage",
                                      e.target.value,
                                    )
                                  }
                                  placeholder="Ex.: 3"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      O sistema vai gerar automaticamente os códigos derivados
                      por parcela, como por exemplo: <strong>CREDITO_1X</strong>,
                      <strong> CREDITO_2X</strong>, <strong>CREDITO_3X</strong>.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="shrink-0 border-t bg-background px-6 py-4">
            <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={() => setPaymentDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                onClick={handleSavePaymentMethod}
                disabled={savingPayment}
              >
                {savingPayment ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={promotionDialogOpen} onOpenChange={setPromotionDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingPromotion ? "Editar Promoção" : "Nova Promoção"}
            </DialogTitle>
            <DialogDescription>
              Cadastre descontos promocionais temporários por produto.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label>Produto</Label>
              <select
                className="border rounded-md px-3 py-2 bg-background"
                value={promotionForm.id_produto}
                onChange={(e) =>
                  setPromotionForm((prev) => ({
                    ...prev,
                    id_produto: e.target.value,
                  }))
                }
              >
                <option value="">Selecione</option>
                {products.map((product) => (
                  <option
                    key={product.id_produto}
                    value={String(product.id_produto)}
                  >
                    {product.nome}{" "}
                    {product.part_number ? `- ${product.part_number}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="promotion_discount">Desconto (%)</Label>
              <Input
                id="promotion_discount"
                type="text"
                value={promotionForm.desconto_promocional}
                onChange={(e) =>
                  setPromotionForm((prev) => ({
                    ...prev,
                    desconto_promocional: e.target.value,
                  }))
                }
                placeholder="Ex.: 10"
              />
            </div>

            <div className="grid gap-2 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="promotion_start">Data inicial</Label>
                <Input
                  id="promotion_start"
                  type="date"
                  value={promotionForm.valida_de}
                  onChange={(e) =>
                    setPromotionForm((prev) => ({
                      ...prev,
                      valida_de: e.target.value,
                    }))
                  }
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="promotion_end">Data final</Label>
                <Input
                  id="promotion_end"
                  type="date"
                  value={promotionForm.valida_ate}
                  onChange={(e) =>
                    setPromotionForm((prev) => ({
                      ...prev,
                      valida_ate: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={promotionForm.ativo}
                onChange={(e) =>
                  setPromotionForm((prev) => ({
                    ...prev,
                    ativo: e.target.checked,
                  }))
                }
              />
              Promoção ativa
            </label>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPromotionDialogOpen(false)}
            >
              Cancelar
            </Button>
            <Button onClick={handleSavePromotion} disabled={savingPromotion}>
              {savingPromotion ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={settingsDialogOpen} onOpenChange={setSettingsDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Configurações Gerais</DialogTitle>
            <DialogDescription>
              Defina as regras globais da Price Engine e os limites usados na
              análise comercial.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 py-2">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="settings_ie_discount">Desconto IE (%)</Label>
                <Input
                  id="settings_ie_discount"
                  type="text"
                  value={settingsForm.ie_discount_percentage}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      ie_discount_percentage: e.target.value,
                    }))
                  }
                  placeholder="Ex.: 5"
                />
                <p className="text-xs text-muted-foreground">
                  Percentual global usado para desconto por inscrição estadual.
                </p>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="settings_max_loyalty_discount">
                  Fidelidade máxima (%)
                </Label>
                <Input
                  id="settings_max_loyalty_discount"
                  type="text"
                  value={settingsForm.max_loyalty_discount_percentage}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      max_loyalty_discount_percentage: e.target.value,
                    }))
                  }
                  placeholder="Ex.: 4"
                />
                <p className="text-xs text-muted-foreground">
                  Limite máximo usado na simulação do menor preço aplicável.
                </p>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="settings_max_discount">
                Desconto máximo total (%)
              </Label>
              <Input
                id="settings_max_discount"
                type="text"
                value={settingsForm.max_total_discount_percentage}
                onChange={(e) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    max_total_discount_percentage: e.target.value,
                  }))
                }
                placeholder="Ex.: 30"
              />
              <p className="text-xs text-muted-foreground">
                Teto global permitido pela política comercial, considerando a
                composição final dos descontos.
              </p>
            </div>

            <Separator />

            <div className="grid gap-3">
              <p className="text-sm font-medium">Regras habilitadas</p>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settingsForm.allow_loyalty_discount}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      allow_loyalty_discount: e.target.checked,
                    }))
                  }
                />
                Permitir desconto de fidelidade
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settingsForm.allow_campaign_discount}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      allow_campaign_discount: e.target.checked,
                    }))
                  }
                />
                Permitir desconto de campanha
              </label>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settingsForm.allow_ie_discount}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      allow_ie_discount: e.target.checked,
                    }))
                  }
                />
                Permitir desconto por inscrição estadual
              </label>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSettingsDialogOpen(false)}
            >
              Cancelar
            </Button>
            <Button onClick={handleSaveSettings} disabled={savingSettings}>
              {savingSettings ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PricingEngine;