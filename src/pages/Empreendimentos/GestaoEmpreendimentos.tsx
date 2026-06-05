import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Header } from "@/components/Header";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import {
  Building2, MapPin, Zap, RefreshCw, Plus, Pencil, Trash2,
  ChevronDown, ChevronLeft, ChevronRight, Search, X, Upload, FileDown,
  BookmarkPlus, Users, Clock, ShieldAlert, Loader2,
} from "lucide-react";

const PAGE_SIZE = 15;
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

// ─── tipos ────────────────────────────────────────────────────────────────────

type Empreendimento = {
  id: number;
  nome: string;
  card_code: string | null;
  card_name: string | null;
  total_pontos: number;
  em_operacao: number;
  disponiveis: number;
};

type Ponto = {
  id: number;
  id_empreendimento: number;
  empreendimento_nome: string;
  codigo_sap: string | null;
  nome: string | null;
  uf: string | null;
  cidade: string | null;
  endereco: string | null;
  status_ponto: StatusPonto;
  concessionaria_energia: string | null;
  descricao_equipamento: string | null;
  cpo_card_code: string | null;
  cpo_nome: string | null;
  responsavel: string | null;
  id_vendedor: number | null;
  vendedor_nome: string | null;
  assinatura_contrato: string | null;
  inicio_operacao: string | null;
  fim_operacao: string | null;
  valor_aluguel: number | null;
  status_carregador: StatusCarregador | null;
  quantidade_carregadores: number | null;
  valor_venda_carregador: number | null;
  pv: string | null;
  data_faturamento: string | null;
  observacao: string | null;
  total_reservas: number;
};

type Vendedor = { id_user: number; nome: string };

type Reserva = {
  id: number;
  id_ponto: number;
  id_vendedor: number;
  vendedor_nome: string;
  razao_social: string | null;
  cpf_cnpj: string | null;
  endereco_responsavel: string | null;
  email_responsavel: string | null;
  testemunha: string | null;
  cpf_testemunha: string | null;
  email_testemunha: string | null;
  carregador_comprado: string | null;
  nome_ponto_reserva: string | null;
  posicao_fila: number;
  expira_em: string | null;
  criado_em: string;
};

type ReservaForm = {
  razao_social: string;
  cpf_cnpj: string;
  endereco_responsavel: string;
  email_responsavel: string;
  testemunha: string;
  cpf_testemunha: string;
  email_testemunha: string;
  carregador_comprado: string;
  nome_ponto_reserva: string;
};

function emptyReservaForm(nomePonto?: string | null): ReservaForm {
  return {
    razao_social: "", cpf_cnpj: "", endereco_responsavel: "",
    email_responsavel: "", testemunha: "", cpf_testemunha: "",
    email_testemunha: "", carregador_comprado: "",
    nome_ponto_reserva: nomePonto ?? "",
  };
}

function formatarDataExpiracao(expiraEm: string | null): string {
  if (!expiraEm) return "";
  const d = new Date(expiraEm);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function diasRestantes(expiraEm: string | null): number {
  if (!expiraEm) return 0;
  const diff = new Date(expiraEm).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

type StatusPonto =
  | "disponivel_para_venda"
  | "em_operacao"
  | "em_elaboracao_projeto"
  | "negociacao_comercial"
  | "inviabilizado"
  | "aguardando_liberacao_uc"
  | "aguardando_aprovacao_projeto"
  | "devolucao_madero";

type StatusCarregador =
  | "faturado"
  | "pendente_compra"
  | "pendente_pv"
  | "estoque_lscompany";

// ─── constantes ───────────────────────────────────────────────────────────────

const STATUS_PONTO_META: Record<StatusPonto, { label: string; color: string }> = {
  disponivel_para_venda:        { label: "Disponível para venda",         color: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300" },
  em_operacao:                  { label: "Em operação",                   color: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300" },
  em_elaboracao_projeto:        { label: "Em elaboração de projeto",      color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300" },
  negociacao_comercial:         { label: "Negociação comercial",          color: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300" },
  inviabilizado:                { label: "Inviabilizado",                 color: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300" },
  aguardando_liberacao_uc:      { label: "Aguardando liberação de UC",    color: "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300" },
  aguardando_aprovacao_projeto: { label: "Aguardando aprovação de projeto", color: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400" },
  devolucao_madero:             { label: "Devolução Madero",                color: "bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300" },
};

const STATUS_CARREGADOR_META: Record<StatusCarregador, { label: string; color: string }> = {
  faturado:       { label: "Faturado",          color: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300" },
  pendente_compra:{ label: "Pendente de compra", color: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300" },
  pendente_pv:    { label: "Pendente de PV",    color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300" },
  estoque_lscompany: { label: "Estoque LS Company",    color: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400" },
};

const UFS = [
  "AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT",
  "PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO",
];

const BRL = (v: number | null) =>
  v == null ? "—" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);

// ─── form vazio ───────────────────────────────────────────────────────────────

type FormData = Omit<Ponto, "id" | "empreendimento_nome" | "vendedor_nome" | "total_reservas">;

function emptyForm(): FormData {
  return {
    id_empreendimento: 0,
    codigo_sap: "", nome: "", uf: "", cidade: "", endereco: "",
    status_ponto: "disponivel_para_venda",
    concessionaria_energia: "", descricao_equipamento: "",
    cpo_card_code: "", cpo_nome: "", responsavel: "",
    id_vendedor: null,
    assinatura_contrato: null, inicio_operacao: null, fim_operacao: null,
    valor_aluguel: null,
    status_carregador: null, quantidade_carregadores: null,
    valor_venda_carregador: null, pv: "", data_faturamento: null, observacao: "",
  };
}

// ─── componente principal ─────────────────────────────────────────────────────

export default function GestaoEmpreendimentos() {
  const navigate = useNavigate();
  const usuario = useMemo(() => {
    try { return JSON.parse(localStorage.getItem("usuario") ?? "{}"); } catch { return {}; }
  }, []);
  const cargoBasedStaff = ["admin", "ti"].includes(usuario?.cargo ?? "");
  const [isStaff, setIsStaff] = useState(cargoBasedStaff);

  const [empreendimentos, setEmpreendimentos] = useState<Empreendimento[]>([]);
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [vendedores, setVendedores] = useState<Vendedor[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfFiltroEmpId, setPdfFiltroEmpId] = useState("__all__");
  const [pdfFiltroCidade, setPdfFiltroCidade] = useState("");
  const [gerandoPdf, setGerandoPdf] = useState(false);

  // filtros
  const [filtroEmp, setFiltroEmp]     = useState("__all__");
  const [filtroStatus, setFiltroStatus] = useState("__all__");
  const [filtroUF, setFiltroUF]       = useState("__all__");
  const [filtroVendedor, setFiltroVendedor] = useState("__all__");
  const [busca, setBusca]             = useState("");
  const [page, setPage]               = useState(1);

  // modal add/edit
  const [modalOpen, setModalOpen]     = useState(false);
  const [editingId, setEditingId]     = useState<number | null>(null);
  const [form, setForm]               = useState<FormData>(emptyForm());
  const [saving, setSaving]           = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);

  // modal reservar
  const [modalReservar, setModalReservar]     = useState(false);
  const [pontoReservando, setPontoReservando] = useState<Ponto | null>(null);
  const [reservaForm, setReservaForm]         = useState<ReservaForm>(emptyReservaForm());
  const [salvandoReserva, setSalvandoReserva] = useState(false);

  // modal fila (admin)
  const [filaModalOpen, setFilaModalOpen]   = useState(false);
  const [filaModalPonto, setFilaModalPonto] = useState<Ponto | null>(null);
  const [filaData, setFilaData]             = useState<Reserva[]>([]);
  const [loadingFila, setLoadingFila]       = useState(false);
  const [cancelandoReserva, setCancelandoReserva] = useState<number | null>(null);

  // inline editing
  const [editingCell, setEditingCell] = useState<{ id: number; field: "cpo_nome" | "valor_aluguel"; draft: string } | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // ─── carrega dados ────────────────────────────────────────────────────────

  async function carregar() {
    setLoading(true);
    try {
      const [empData, pontosData, vendsData] = await Promise.all([
        apiFetch("/api/empreendimentos"),
        apiFetch("/api/empreendimentos/pontos"),
        apiFetch("/api/metas/vendedores"),
      ]);
      if (empData?.ok)   setEmpreendimentos(empData.empreendimentos);
      if (pontosData?.ok) setPontos(pontosData.pontos);
      if (vendsData?.ok) setVendedores(vendsData.vendedores);
    } catch {
      toast.error("Erro ao carregar empreendimentos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, []);

  useEffect(() => {
    if (cargoBasedStaff || !usuario?.id_user) return;
    apiFetch(`/api/autorizacoes/usuarios/${usuario.id_user}/modulos`).then((d) => {
      const mod = d?.modules?.find((m: { module_key: string }) => m.module_key === "empreendimentos");
      setIsStaff(mod?.can_edit ?? false);
    });
  }, [cargoBasedStaff, usuario?.id_user]);

  // ─── filtros aplicados ────────────────────────────────────────────────────

  const pontosFiltrados = useMemo(() => {
    const q = busca.toLowerCase();
    return pontos.filter((p) => {
      if (filtroEmp !== "__all__" && String(p.id_empreendimento) !== filtroEmp) return false;
      if (filtroStatus !== "__all__" && p.status_ponto !== filtroStatus) return false;
      if (filtroUF !== "__all__" && p.uf !== filtroUF) return false;
      if (filtroVendedor !== "__all__" && String(p.id_vendedor) !== filtroVendedor) return false;
      if (q && !(
        p.empreendimento_nome?.toLowerCase().includes(q) ||
        p.nome?.toLowerCase().includes(q) ||
        p.cidade?.toLowerCase().includes(q) ||
        p.cpo_nome?.toLowerCase().includes(q) ||
        p.codigo_sap?.toLowerCase().includes(q)
      )) return false;
      return true;
    });
  }, [pontos, filtroEmp, filtroStatus, filtroUF, filtroVendedor, busca]);

  // reset de página quando qualquer filtro muda
  useEffect(() => { setPage(1); }, [filtroEmp, filtroStatus, filtroUF, filtroVendedor, busca]);

  const totalPages    = Math.max(1, Math.ceil(pontosFiltrados.length / PAGE_SIZE));
  const safePage      = Math.min(page, totalPages);
  const pontosPaginados = pontosFiltrados.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // ─── KPIs ─────────────────────────────────────────────────────────────────

  const kpis = useMemo(() => ({
    total:        pontos.length,
    em_operacao:  pontos.filter((p) => p.status_ponto === "em_operacao").length,
    disponiveis:  pontos.filter((p) => p.status_ponto === "disponivel_para_venda").length,
    inviabilizados: pontos.filter((p) => p.status_ponto === "inviabilizado").length,
  }), [pontos]);

  // ─── sync SAP ─────────────────────────────────────────────────────────────

  async function handleSync() {
    setSyncing(true);
    try {
      const data = await apiFetch("/api/empreendimentos/sync-sap", { method: "POST" });
      if (!data?.ok) throw new Error(data?.error ?? "Erro no sync");
      toast.success(`Sync concluído — ${data.empInserted} empreendimentos novos, ${data.pontosInserted} pontos importados.`);
      await carregar();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao sincronizar com SAP.");
    } finally {
      setSyncing(false);
    }
  }

  // ─── gerar PDF ───────────────────────────────────────────────────────────

  async function handleGerarPdf() {
    setGerandoPdf(true);
    try {
      const empSelecionado = empreendimentos.find((e) => String(e.id) === pdfFiltroEmpId);

      const localStorageData: Record<string, string> = {
        token: localStorage.getItem("token") ?? "",
        usuario: localStorage.getItem("usuario") ?? "{}",
        theme: "light",
        pdf_filtro_emp:    empSelecionado?.nome ?? "",
        pdf_filtro_emp_id: pdfFiltroEmpId === "__all__" ? "" : pdfFiltroEmpId,
        pdf_filtro_cidade: pdfFiltroCidade.trim(),
      };

      const printUrl = `${window.location.origin}/empreendimentos/print`;
      const nomePdf  = `pontos-disponiveis${empSelecionado ? `-${empSelecionado.nome.toLowerCase()}` : ""}.pdf`;

      const resp = await fetch(`${import.meta.env.VITE_API_URL ?? ""}/api/pdf/gerar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: printUrl, fileName: nomePdf, localStorageData }),
      });

      if (!resp.ok) throw new Error("Erro ao gerar PDF.");

      const blob = await resp.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = nomePdf;
      a.click();
      URL.revokeObjectURL(href);
      setPdfModalOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao gerar PDF.");
    } finally {
      setGerandoPdf(false);
    }
  }

  // ─── import CSV/XLSX ─────────────────────────────────────────────────────

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const data = await apiFetch("/api/empreendimentos/import", { method: "POST", body: fd });
      if (!data?.ok) throw new Error(data?.error ?? "Erro no import.");

      const { inserted, updated, skipped, errors } = data;
      const msg = `${inserted} inseridos, ${updated} atualizados${skipped ? `, ${skipped} ignorados` : ""}.`;
      if (errors?.length) {
        toast.warning(`Import concluído com avisos: ${msg}`, { description: errors.slice(0, 3).join(" | ") });
      } else {
        toast.success(`Import concluído: ${msg}`);
      }
      await carregar();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao importar arquivo.");
    } finally {
      setImporting(false);
    }
  }

  // ─── modal add/edit ───────────────────────────────────────────────────────

  function abrirNovo() {
    setEditingId(null);
    setForm(emptyForm());
    setModalOpen(true);
  }

  function abrirEditar(p: Ponto) {
    setEditingId(p.id);
    setForm({
      id_empreendimento: p.id_empreendimento,
      codigo_sap: p.codigo_sap ?? "",
      nome: p.nome ?? "",
      uf: p.uf ?? "",
      cidade: p.cidade ?? "",
      endereco: p.endereco ?? "",
      status_ponto: p.status_ponto,
      concessionaria_energia: p.concessionaria_energia ?? "",
      descricao_equipamento: p.descricao_equipamento ?? "",
      cpo_card_code: p.cpo_card_code ?? "",
      cpo_nome: p.cpo_nome ?? "",
      responsavel: p.responsavel ?? "",
      id_vendedor: p.id_vendedor,
      assinatura_contrato: p.assinatura_contrato ? p.assinatura_contrato.slice(0, 10) : null,
      inicio_operacao: p.inicio_operacao ? p.inicio_operacao.slice(0, 10) : null,
      fim_operacao: p.fim_operacao ? p.fim_operacao.slice(0, 10) : null,
      valor_aluguel: p.valor_aluguel,
      status_carregador: p.status_carregador,
      quantidade_carregadores: p.quantidade_carregadores,
      valor_venda_carregador: p.valor_venda_carregador,
      pv: p.pv ?? "",
      data_faturamento: p.data_faturamento ? p.data_faturamento.slice(0, 10) : null,
      observacao: p.observacao ?? "",
    });
    setModalOpen(true);
  }

  async function handleSalvar() {
    if (!form.id_empreendimento) {
      toast.error("Selecione um empreendimento.");
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        ...form,
        codigo_sap:             form.codigo_sap || null,
        nome:                   form.nome || null,
        uf:                     form.uf || null,
        cidade:                 form.cidade || null,
        endereco:               form.endereco || null,
        concessionaria_energia: form.concessionaria_energia || null,
        descricao_equipamento:  form.descricao_equipamento || null,
        cpo_card_code:          form.cpo_card_code || null,
        cpo_nome:               form.cpo_nome || null,
        responsavel:            form.responsavel || null,
        pv:                     form.pv || null,
        observacao:             form.observacao || null,
      };

      const url  = editingId ? `/api/empreendimentos/pontos/${editingId}` : "/api/empreendimentos/pontos";
      const method = editingId ? "PUT" : "POST";
      const data = await apiFetch(url, { method, body: JSON.stringify(payload) });
      if (!data?.ok) throw new Error(data?.error ?? "Erro ao salvar.");
      toast.success(editingId ? "Ponto atualizado." : "Ponto criado.");
      setModalOpen(false);
      await carregar();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar ponto.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletar(id: number) {
    try {
      const data = await apiFetch(`/api/empreendimentos/pontos/${id}`, { method: "DELETE" });
      if (!data?.ok) throw new Error(data?.error);
      toast.success("Ponto removido.");
      setConfirmDelete(null);
      await carregar();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao remover.");
    }
  }

  async function handleBulkDelete() {
    setDeletingBulk(true);
    try {
      const ids = Array.from(selectedIds);
      const data = await apiFetch("/api/empreendimentos/pontos/bulk", {
        method: "DELETE",
        body: JSON.stringify({ ids }),
      });
      if (!data?.ok) throw new Error(data?.error ?? "Erro ao excluir.");
      toast.success(`${data.deleted} ponto(s) removido(s).`);
      setSelectedIds(new Set());
      setConfirmBulkDelete(false);
      await carregar();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir.");
    } finally {
      setDeletingBulk(false);
    }
  }

  function setField<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  // ─── reserva ──────────────────────────────────────────────────────────────

  function abrirReservar(p: Ponto) {
    setPontoReservando(p);
    setReservaForm(emptyReservaForm(p.nome));
    setModalReservar(true);
  }

  async function handleReservar() {
    if (!pontoReservando) return;
    setSalvandoReserva(true);
    try {
      const data = await apiFetch(
        `/api/empreendimentos/pontos/${pontoReservando.id}/reservar`,
        { method: "POST", body: JSON.stringify(reservaForm) }
      );
      if (!data?.ok) throw new Error(data?.error ?? "Erro ao reservar.");
      const posicao = data.posicao_fila as number;
      const expira  = data.expira_em as string | null;
      if (posicao === 1 && expira) {
        toast.success(`Ponto reservado! Você tem prioridade. Janela expira em ${formatarDataExpiracao(expira)}.`);
      } else {
        toast.success(`Você está na posição ${posicao} da fila.`);
      }
      setModalReservar(false);
      await carregar();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao reservar ponto.");
    } finally {
      setSalvandoReserva(false);
    }
  }

  async function abrirFila(p: Ponto) {
    setFilaModalPonto(p);
    setFilaData([]);
    setFilaModalOpen(true);
    setLoadingFila(true);
    try {
      const data = await apiFetch(`/api/empreendimentos/pontos/${p.id}/reservas`);
      if (!data?.ok) throw new Error(data?.error);
      setFilaData(data.reservas ?? []);
    } catch {
      toast.error("Erro ao carregar fila de reservas.");
    } finally {
      setLoadingFila(false);
    }
  }

  async function cancelarReserva(reservaId: number) {
    if (!filaModalPonto) return;
    setCancelandoReserva(reservaId);
    try {
      const data = await apiFetch(
        `/api/empreendimentos/pontos/${filaModalPonto.id}/reservas/${reservaId}`,
        { method: "DELETE" }
      );
      if (!data?.ok) throw new Error(data?.error);
      toast.success("Reserva cancelada.");
      setFilaData((prev) => prev.filter((r) => r.id !== reservaId));
      await carregar();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao cancelar reserva.");
    } finally {
      setCancelandoReserva(null);
    }
  }

  function setReservaField<K extends keyof ReservaForm>(key: K, value: ReservaForm[K]) {
    setReservaForm((prev) => ({ ...prev, [key]: value }));
  }

  async function patchPonto(id: number, field: string, value: unknown) {
    setPontos((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const updates = { [field]: value } as Partial<Ponto>;
        if (field === "id_vendedor") {
          const v = vendedores.find((vd) => vd.id_user === Number(value));
          updates.vendedor_nome = v?.nome ?? null;
        }
        return { ...p, ...updates };
      })
    );
    setEditingCell(null);
    const key = `${id}-${field}`;
    setSavingKey(key);
    try {
      const data = await apiFetch(`/api/empreendimentos/pontos/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ [field]: value }),
      });
      if (!data?.ok) throw new Error(data?.error ?? "Erro ao salvar.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar.");
      await carregar();
    } finally {
      setSavingKey(null);
    }
  }

  // ─── render ───────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header showUser />

      <main className="flex-1 mx-auto w-full max-w-[1400px] px-4 py-8 space-y-6">

        {/* Header da página */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
              <Building2 className="h-6 w-6 text-teal-500" />
              Gestão de Pontos
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Pontos, CPOs e carregadores por localidade
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPdfModalOpen(true)}>
              <FileDown className="h-4 w-4 mr-2" />
              Exportar PDF
            </Button>
            {isStaff && (
              <>
                <Button variant="outline" size="sm" onClick={() => navigate("/empreendimentos/reservas")}>
                  <BookmarkPlus className="h-4 w-4 mr-2" />
                  Ver reservas
                </Button>
                <Button variant="outline" size="sm" onClick={handleSync} disabled={syncing}>
                  <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? "animate-spin" : ""}`} />
                  Sync SAP
                </Button>
                <Button
                  variant="outline" size="sm"
                  onClick={() => importInputRef.current?.click()}
                  disabled={importing}
                >
                  <Upload className={`h-4 w-4 mr-2 ${importing ? "animate-pulse" : ""}`} />
                  {importing ? "Importando..." : "Importar planilha"}
                </Button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleImport}
                />
                <Button size="sm" onClick={abrirNovo}>
                  <Plus className="h-4 w-4 mr-2" />
                  Novo ponto
                </Button>
              </>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <KpiCard label="Total de pontos"  value={kpis.total}          color="text-foreground"   icon={<MapPin className="h-4 w-4" />} />
          <KpiCard label="Em operação"      value={kpis.em_operacao}    color="text-green-600"    icon={<Zap className="h-4 w-4 text-green-500" />} />
          <KpiCard label="Disponíveis"      value={kpis.disponiveis}    color="text-blue-600"     icon={<Building2 className="h-4 w-4 text-blue-500" />} />
          <KpiCard label="Inviabilizados"   value={kpis.inviabilizados} color="text-red-600"      icon={<X className="h-4 w-4 text-red-500" />} />
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-8 h-9 w-52"
            />
          </div>

          <Select value={filtroEmp} onValueChange={setFiltroEmp}>
            <SelectTrigger className="h-9 w-52">
              <SelectValue placeholder="Empreendimento" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os empreendimentos</SelectItem>
              {empreendimentos.map((e) => (
                <SelectItem key={e.id} value={String(e.id)}>{e.nome}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={filtroStatus} onValueChange={setFiltroStatus}>
            <SelectTrigger className="h-9 w-52">
              <SelectValue placeholder="Status do ponto" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todos os status</SelectItem>
              {(Object.entries(STATUS_PONTO_META) as [StatusPonto, { label: string }][]).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={filtroUF} onValueChange={setFiltroUF}>
            <SelectTrigger className="h-9 w-28">
              <SelectValue placeholder="UF" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Todas</SelectItem>
              {UFS.map((uf) => <SelectItem key={uf} value={uf}>{uf}</SelectItem>)}
            </SelectContent>
          </Select>

          {(filtroEmp !== "__all__" || filtroStatus !== "__all__" || filtroUF !== "__all__" || filtroVendedor !== "__all__" || busca) && (
            <Button variant="ghost" size="sm" className="h-9 text-muted-foreground" onClick={() => {
              setFiltroEmp("__all__"); setFiltroStatus("__all__"); setFiltroUF("__all__");
              setFiltroVendedor("__all__"); setBusca("");
            }}>
              <X className="h-3.5 w-3.5 mr-1.5" />
              Limpar
            </Button>
          )}

          <span className="text-xs text-muted-foreground ml-auto">
            {pontosFiltrados.length} de {pontos.length} pontos
          </span>
        </div>

        {/* Barra de seleção em massa */}
        {selectedIds.size > 0 && (
          <div className="flex items-center justify-between rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5">
            <span className="text-sm font-medium">
              {selectedIds.size} ponto{selectedIds.size > 1 ? "s" : ""} selecionado{selectedIds.size > 1 ? "s" : ""}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setSelectedIds(new Set())}>
                Limpar seleção
              </Button>
              <Button variant="destructive" size="sm" className="h-8 text-xs gap-1.5" onClick={() => setConfirmBulkDelete(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Excluir {selectedIds.size} ponto{selectedIds.size > 1 ? "s" : ""}
              </Button>
            </div>
          </div>
        )}

        {/* Tabela */}
        {loading ? (
          <div className="space-y-2">
            {[1,2,3,4,5].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-muted animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-border overflow-x-auto">
            <Table className="min-w-[1300px]">
              <TableHeader>
                <TableRow className="text-xs uppercase tracking-wide text-muted-foreground">
                  {isStaff && (
                    <TableHead className="w-10 pl-4">
                      <Checkbox
                        checked={
                          pontosPaginados.length > 0 &&
                          pontosPaginados.every((p) => selectedIds.has(p.id))
                            ? true
                            : pontosPaginados.some((p) => selectedIds.has(p.id))
                            ? "indeterminate"
                            : false
                        }
                        onCheckedChange={(checked) => {
                          if (checked === true) {
                            setSelectedIds(new Set(pontosPaginados.map((p) => p.id)));
                          } else {
                            setSelectedIds(new Set());
                          }
                        }}
                        aria-label="Selecionar todos"
                      />
                    </TableHead>
                  )}
                  <TableHead className="min-w-[130px]">Emp.</TableHead>
                  <TableHead className="min-w-[110px]">Código SAP</TableHead>
                  <TableHead className="min-w-[120px]">Cidade / UF</TableHead>
                  <TableHead className="min-w-[180px]">Status do ponto</TableHead>
                  <TableHead className="min-w-[130px]">CPO</TableHead>
                  <TableHead className="min-w-[140px]">Carregador</TableHead>
                  <TableHead className="min-w-[110px]">Aluguel</TableHead>
                  <TableHead className="min-w-[140px]">Vendedor</TableHead>
                  <TableHead className="sticky right-0 bg-card text-right whitespace-nowrap shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.06)]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pontosPaginados.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={isStaff ? 10 : 9} className="text-center py-12 text-muted-foreground text-sm">
                      Nenhum ponto encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  pontosPaginados.map((p) => {
                    const spMeta = STATUS_PONTO_META[p.status_ponto];
                    const scMeta = p.status_carregador ? STATUS_CARREGADOR_META[p.status_carregador] : null;
                    const isSelected = selectedIds.has(p.id);
                    return (
                      <TableRow key={p.id} className={`text-sm ${isSelected ? "bg-primary/5" : ""}`}>
                        {isStaff && (
                          <TableCell className="w-10 pl-4">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={(checked) => {
                                setSelectedIds((prev) => {
                                  const next = new Set(prev);
                                  if (checked) next.add(p.id); else next.delete(p.id);
                                  return next;
                                });
                              }}
                              aria-label={`Selecionar ${p.nome ?? p.codigo_sap ?? String(p.id)}`}
                            />
                          </TableCell>
                        )}
                        <TableCell className="font-medium whitespace-nowrap">{p.empreendimento_nome}</TableCell>
                        <TableCell className="text-muted-foreground text-xs font-mono">{p.codigo_sap ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {p.cidade ? `${p.cidade}${p.uf ? ` / ${p.uf}` : ""}` : p.uf ?? "—"}
                        </TableCell>
                        {/* Status do Ponto */}
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            {isStaff ? (
                              <Select
                                value={p.status_ponto}
                                onValueChange={(v) => patchPonto(p.id, "status_ponto", v)}
                              >
                                <SelectTrigger className="h-auto w-auto border-0 bg-transparent shadow-none !p-0 focus:ring-0 focus-visible:ring-0 [&>svg]:hidden">
                                  <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium cursor-pointer ${spMeta.color}`}>
                                    {savingKey === `${p.id}-status_ponto`
                                      ? <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                      : null}
                                    {spMeta.label}
                                    <ChevronDown className="h-2.5 w-2.5 opacity-50" />
                                  </div>
                                </SelectTrigger>
                                <SelectContent>
                                  {(Object.entries(STATUS_PONTO_META) as [StatusPonto, { label: string }][]).map(([k, v]) => (
                                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${spMeta.color}`}>
                                {spMeta.label}
                              </span>
                            )}
                            {p.total_reservas > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-xs text-orange-600 font-medium">
                                <Users className="h-3 w-3" />
                                {p.total_reservas}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        {/* CPO */}
                        <TableCell>
                          {isStaff && editingCell?.id === p.id && editingCell?.field === "cpo_nome" ? (
                            <Input
                              autoFocus
                              className="h-7 text-xs w-40 px-2"
                              value={editingCell.draft}
                              onChange={(e) => setEditingCell((prev) => prev ? { ...prev, draft: e.target.value } : null)}
                              onBlur={() => patchPonto(p.id, "cpo_nome", editingCell.draft || null)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") patchPonto(p.id, "cpo_nome", editingCell.draft || null);
                                if (e.key === "Escape") setEditingCell(null);
                              }}
                            />
                          ) : (
                            <span
                              className={isStaff ? "cursor-pointer hover:underline decoration-dotted underline-offset-2" : ""}
                              onClick={isStaff ? () => setEditingCell({ id: p.id, field: "cpo_nome", draft: p.cpo_nome ?? "" }) : undefined}
                            >
                              {savingKey === `${p.id}-cpo_nome` && <Loader2 className="h-3 w-3 animate-spin inline mr-1" />}
                              {p.cpo_nome ?? "—"}
                            </span>
                          )}
                        </TableCell>

                        {/* Carregador */}
                        <TableCell>
                          {isStaff ? (
                            <Select
                              value={p.status_carregador ?? "__none__"}
                              onValueChange={(v) => patchPonto(p.id, "status_carregador", v === "__none__" ? null : v)}
                            >
                              <SelectTrigger className="h-auto w-auto border-0 bg-transparent shadow-none !p-0 focus:ring-0 focus-visible:ring-0 [&>svg]:hidden">
                                {scMeta ? (
                                  <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium cursor-pointer ${scMeta.color}`}>
                                    {savingKey === `${p.id}-status_carregador`
                                      ? <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                      : null}
                                    {scMeta.label}
                                    <ChevronDown className="h-2.5 w-2.5 opacity-50" />
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1 text-muted-foreground text-xs cursor-pointer">
                                    {savingKey === `${p.id}-status_carregador`
                                      ? <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                      : null}
                                    —
                                    <ChevronDown className="h-2.5 w-2.5 opacity-50" />
                                  </div>
                                )}
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">—</SelectItem>
                                {(Object.entries(STATUS_CARREGADOR_META) as [StatusCarregador, { label: string }][]).map(([k, v]) => (
                                  <SelectItem key={k} value={k}>{v.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            scMeta ? (
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${scMeta.color}`}>
                                {scMeta.label}
                              </span>
                            ) : "—"
                          )}
                        </TableCell>

                        {/* Aluguel */}
                        <TableCell className="whitespace-nowrap">
                          {isStaff && editingCell?.id === p.id && editingCell?.field === "valor_aluguel" ? (
                            <Input
                              autoFocus
                              type="number"
                              className="h-7 text-xs w-28 px-2"
                              value={editingCell.draft}
                              onChange={(e) => setEditingCell((prev) => prev ? { ...prev, draft: e.target.value } : null)}
                              onBlur={() => patchPonto(p.id, "valor_aluguel", editingCell.draft === "" ? null : Number(editingCell.draft))}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") patchPonto(p.id, "valor_aluguel", editingCell.draft === "" ? null : Number(editingCell.draft));
                                if (e.key === "Escape") setEditingCell(null);
                              }}
                            />
                          ) : (
                            <span
                              className={isStaff ? "cursor-pointer hover:underline decoration-dotted underline-offset-2 whitespace-nowrap" : "whitespace-nowrap"}
                              onClick={isStaff ? () => setEditingCell({ id: p.id, field: "valor_aluguel", draft: p.valor_aluguel?.toString() ?? "" }) : undefined}
                            >
                              {savingKey === `${p.id}-valor_aluguel` && <Loader2 className="h-3 w-3 animate-spin inline mr-1" />}
                              {BRL(p.valor_aluguel)}
                            </span>
                          )}
                        </TableCell>

                        {/* Vendedor */}
                        <TableCell>
                          {isStaff ? (
                            <Select
                              value={p.id_vendedor ? String(p.id_vendedor) : "__none__"}
                              onValueChange={(v) => patchPonto(p.id, "id_vendedor", v === "__none__" ? null : Number(v))}
                            >
                              <SelectTrigger className="h-auto w-auto max-w-[150px] border-0 bg-transparent shadow-none !p-0 focus:ring-0 focus-visible:ring-0 [&>svg]:hidden">
                                <div className="inline-flex items-center gap-1 text-sm cursor-pointer">
                                  {savingKey === `${p.id}-id_vendedor` && <Loader2 className="h-3 w-3 animate-spin shrink-0" />}
                                  <span className="truncate max-w-[120px]">{p.vendedor_nome ?? "—"}</span>
                                  <ChevronDown className="h-3 w-3 opacity-50 shrink-0" />
                                </div>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">—</SelectItem>
                                {vendedores.map((v) => (
                                  <SelectItem key={v.id_user} value={String(v.id_user)}>{v.nome}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            p.vendedor_nome ?? "—"
                          )}
                        </TableCell>
                        <TableCell className="sticky right-0 bg-background text-right whitespace-nowrap shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.06)]">
                          <div className="flex justify-end items-center gap-1 flex-nowrap">
                            {(p.status_ponto === "disponivel_para_venda" || p.status_ponto === "negociacao_comercial") && (
                              <Button
                                variant="ghost" size="icon" className="h-7 w-7 text-teal-600 hover:text-teal-700 hover:bg-teal-50"
                                title="Reservar ponto"
                                onClick={() => abrirReservar(p)}
                              >
                                <BookmarkPlus className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {isStaff && p.total_reservas > 0 && (
                              <Button
                                variant="ghost" size="icon" className="h-7 w-7 text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                                title={`Ver fila (${p.total_reservas})`}
                                onClick={() => abrirFila(p)}
                              >
                                <Users className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {isStaff && (
                              <>
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => abrirEditar(p)}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setConfirmDelete(p.id)}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Paginação */}
        {!loading && totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, pontosFiltrados.length)} de {pontosFiltrados.length} pontos
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="outline" size="sm" className="h-8 w-8 p-0"
                disabled={safePage === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="px-2 text-sm">{safePage} / {totalPages}</span>
              <Button
                variant="outline" size="sm" className="h-8 w-8 p-0"
                disabled={safePage === totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* Modal adicionar / editar ponto */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar ponto" : "Novo ponto"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-2">

            {/* Seção: localização */}
            <Section title="Localização">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label>Empreendimento *</Label>
                  <Select
                    value={form.id_empreendimento ? String(form.id_empreendimento) : "__none__"}
                    onValueChange={(v) => setField("id_empreendimento", v === "__none__" ? 0 : Number(v))}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Selecione...</SelectItem>
                      {empreendimentos.map((e) => (
                        <SelectItem key={e.id} value={String(e.id)}>{e.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <FormField label="Código SAP" value={form.codigo_sap ?? ""} onChange={(v) => setField("codigo_sap", v)} />
                <FormField label="Nome / Localização" value={form.nome ?? ""} onChange={(v) => setField("nome", v)} />

                <div>
                  <Label>UF</Label>
                  <Select value={form.uf || "__none__"} onValueChange={(v) => setField("uf", v === "__none__" ? "" : v)}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="UF" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">—</SelectItem>
                      {UFS.map((uf) => <SelectItem key={uf} value={uf}>{uf}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <FormField label="Cidade" value={form.cidade ?? ""} onChange={(v) => setField("cidade", v)} />
                <div className="col-span-2">
                  <FormField label="Endereço" value={form.endereco ?? ""} onChange={(v) => setField("endereco", v)} />
                </div>
              </div>
            </Section>

            {/* Seção: operação */}
            <Section title="Operação">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label>Status do ponto *</Label>
                  <Select value={form.status_ponto} onValueChange={(v) => setField("status_ponto", v as StatusPonto)}>
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.entries(STATUS_PONTO_META) as [StatusPonto, { label: string }][]).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <FormField label="Concessionária de energia" value={form.concessionaria_energia ?? ""} onChange={(v) => setField("concessionaria_energia", v)} />
                <div className="col-span-2">
                  <Label>Descrição do equipamento</Label>
                  <Textarea
                    className="mt-1 resize-none"
                    rows={2}
                    value={form.descricao_equipamento ?? ""}
                    onChange={(e) => setField("descricao_equipamento", e.target.value)}
                  />
                </div>
              </div>
            </Section>

            {/* Seção: contrato */}
            <Section title="Contrato">
              <div className="grid grid-cols-2 gap-3">
                <FormField label="CPO (código SAP)" value={form.cpo_card_code ?? ""} onChange={(v) => setField("cpo_card_code", v)} />
                <FormField label="CPO (nome)" value={form.cpo_nome ?? ""} onChange={(v) => setField("cpo_nome", v)} />
                <FormField label="Responsável" value={form.responsavel ?? ""} onChange={(v) => setField("responsavel", v)} />

                <div>
                  <Label>Vendedor</Label>
                  <Select
                    value={form.id_vendedor ? String(form.id_vendedor) : "__none__"}
                    onValueChange={(v) => setField("id_vendedor", v === "__none__" ? null : Number(v))}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">—</SelectItem>
                      {vendedores.map((v) => (
                        <SelectItem key={v.id_user} value={String(v.id_user)}>{v.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <FormField label="Assinatura do contrato" type="date" value={form.assinatura_contrato ?? ""} onChange={(v) => setField("assinatura_contrato", v || null)} />
                <FormField label="Início da operação"    type="date" value={form.inicio_operacao ?? ""}    onChange={(v) => setField("inicio_operacao", v || null)} />
                <FormField label="Fim da operação"       type="date" value={form.fim_operacao ?? ""}       onChange={(v) => setField("fim_operacao", v || null)} />
                <FormField label="Valor de aluguel (R$)" type="number" value={form.valor_aluguel ?? ""} onChange={(v) => setField("valor_aluguel", v === "" ? null : Number(v))} />
              </div>
            </Section>

            {/* Seção: carregador */}
            <Section title="Carregador">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Status do carregador</Label>
                  <Select
                    value={form.status_carregador ?? "__none__"}
                    onValueChange={(v) => setField("status_carregador", v === "__none__" ? null : v as StatusCarregador)}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">—</SelectItem>
                      {(Object.entries(STATUS_CARREGADOR_META) as [StatusCarregador, { label: string }][]).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <FormField label="Quantidade" type="number" value={form.quantidade_carregadores ?? ""} onChange={(v) => setField("quantidade_carregadores", v === "" ? null : Number(v))} />
                <FormField label="Valor de venda (R$)" type="number" value={form.valor_venda_carregador ?? ""} onChange={(v) => setField("valor_venda_carregador", v === "" ? null : Number(v))} />
                <FormField label="PV (Pedido de Venda)" value={form.pv ?? ""} onChange={(v) => setField("pv", v)} />
                <FormField label="Data de faturamento" type="date" value={form.data_faturamento ?? ""} onChange={(v) => setField("data_faturamento", v || null)} />
              </div>
            </Section>

            {/* Observação */}
            <div>
              <Label>Observação</Label>
              <Textarea
                className="mt-1 resize-none"
                rows={3}
                value={form.observacao ?? ""}
                onChange={(e) => setField("observacao", e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>Cancelar</Button>
            <Button onClick={handleSalvar} disabled={saving}>
              {saving ? "Salvando..." : editingId ? "Salvar alterações" : "Criar ponto"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal PDF */}
      <Dialog open={pdfModalOpen} onOpenChange={setPdfModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileDown className="h-4 w-4" />
              Exportar pontos disponíveis
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Gera um PDF com todos os pontos com status <strong>Disponível para venda</strong>, aplicando os filtros abaixo.
          </p>
          <div className="space-y-3 pt-1">
            <div>
              <Label>Empreendimento</Label>
              <Select value={pdfFiltroEmpId} onValueChange={setPdfFiltroEmpId}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todos</SelectItem>
                  {empreendimentos.map((e) => (
                    <SelectItem key={e.id} value={String(e.id)}>{e.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Cidade</Label>
              <Input
                className="mt-1"
                placeholder="Ex: São Paulo"
                value={pdfFiltroCidade}
                onChange={(e) => setPdfFiltroCidade(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPdfModalOpen(false)} disabled={gerandoPdf}>
              Cancelar
            </Button>
            <Button onClick={handleGerarPdf} disabled={gerandoPdf}>
              <FileDown className="h-4 w-4 mr-2" />
              {gerandoPdf ? "Gerando..." : "Gerar PDF"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm delete */}
      <Dialog open={confirmDelete !== null} onOpenChange={() => setConfirmDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remover ponto?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Esta ação não pode ser desfeita.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => confirmDelete && handleDeletar(confirmDelete)}>
              Remover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm bulk delete */}
      <Dialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Remover {selectedIds.size} ponto{selectedIds.size > 1 ? "s" : ""}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Esta ação remove permanentemente todos os pontos selecionados e não pode ser desfeita.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmBulkDelete(false)} disabled={deletingBulk}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleBulkDelete} disabled={deletingBulk}>
              {deletingBulk ? "Removendo..." : `Remover ${selectedIds.size}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal reservar ponto */}
      <Dialog open={modalReservar} onOpenChange={setModalReservar}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookmarkPlus className="h-4 w-4 text-teal-600" />
              Reservar ponto
            </DialogTitle>
            {pontoReservando && (
              <p className="text-sm text-muted-foreground">
                {pontoReservando.nome ?? "Ponto sem nome"} · {pontoReservando.empreendimento_nome}
              </p>
            )}
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <FormField
                  label="Razão social / nome do responsável"
                  value={reservaForm.razao_social}
                  onChange={(v) => setReservaField("razao_social", v)}
                />
              </div>
              <FormField label="CNPJ ou CPF" value={reservaForm.cpf_cnpj} onChange={(v) => setReservaField("cpf_cnpj", v)} />
              <FormField label="Endereço do responsável legal" value={reservaForm.endereco_responsavel} onChange={(v) => setReservaField("endereco_responsavel", v)} />
              <FormField label="E-mail do responsável (assinatura)" type="email" value={reservaForm.email_responsavel} onChange={(v) => setReservaField("email_responsavel", v)} />
              <FormField label="Testemunha" value={reservaForm.testemunha} onChange={(v) => setReservaField("testemunha", v)} />
              <FormField label="CPF da testemunha" value={reservaForm.cpf_testemunha} onChange={(v) => setReservaField("cpf_testemunha", v)} />
              <FormField label="E-mail da testemunha (assinatura)" type="email" value={reservaForm.email_testemunha} onChange={(v) => setReservaField("email_testemunha", v)} />
              <FormField label="Carregador comprado" value={reservaForm.carregador_comprado} onChange={(v) => setReservaField("carregador_comprado", v)} />
              <FormField label="Nome do ponto" value={reservaForm.nome_ponto_reserva} onChange={(v) => setReservaField("nome_ponto_reserva", v)} />
            </div>

            <div className="rounded-lg bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800 px-4 py-3 flex items-start gap-2">
              <Clock className="h-4 w-4 text-orange-500 mt-0.5 shrink-0" />
              <p className="text-xs text-orange-700 dark:text-orange-300">
                Ao reservar, você entra na fila. O primeiro da fila tem <strong>3 dias</strong> para fechar o ponto.
                Se o prazo expirar, o próximo da fila assume automaticamente.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setModalReservar(false)} disabled={salvandoReserva}>
              Cancelar
            </Button>
            <Button onClick={handleReservar} disabled={salvandoReserva} className="bg-teal-600 hover:bg-teal-700">
              <BookmarkPlus className="h-4 w-4 mr-2" />
              {salvandoReserva ? "Reservando..." : "Confirmar reserva"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal fila de reservas (admin) */}
      <Dialog open={filaModalOpen} onOpenChange={setFilaModalOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-orange-500" />
              Fila de reservas
            </DialogTitle>
            {filaModalPonto && (
              <p className="text-sm text-muted-foreground">
                {filaModalPonto.nome ?? "Ponto"} · {filaModalPonto.empreendimento_nome}
              </p>
            )}
          </DialogHeader>

          <div className="py-2">
            {loadingFila ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <div key={i} className="h-14 rounded-lg bg-muted animate-pulse" />
                ))}
              </div>
            ) : filaData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Nenhuma reserva ativa.</p>
            ) : (
              <div className="space-y-2">
                {filaData.map((r) => {
                  const dias = diasRestantes(r.expira_em);
                  const isPrimeiro = r.posicao_fila === 1;
                  return (
                    <div
                      key={r.id}
                      className={`flex items-center gap-3 rounded-lg border px-4 py-3 ${
                        isPrimeiro
                          ? "border-teal-200 bg-teal-50 dark:border-teal-800 dark:bg-teal-950/30"
                          : "border-border bg-card"
                      }`}
                    >
                      <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        isPrimeiro ? "bg-teal-600 text-white" : "bg-muted text-muted-foreground"
                      }`}>
                        {r.posicao_fila}º
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{r.vendedor_nome}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.razao_social ?? "—"} · Reservado em {new Date(r.criado_em).toLocaleDateString("pt-BR")}
                        </p>
                      </div>
                      {isPrimeiro && r.expira_em && (
                        <div className={`flex items-center gap-1 text-xs font-medium shrink-0 ${dias <= 1 ? "text-red-600" : "text-orange-600"}`}>
                          <Clock className="h-3 w-3" />
                          {dias}d restantes
                        </div>
                      )}
                      <Button
                        variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive shrink-0"
                        disabled={cancelandoReserva === r.id}
                        onClick={() => cancelarReserva(r.id)}
                        title="Cancelar reserva"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFilaModalOpen(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── sub-componentes ──────────────────────────────────────────────────────────

function KpiCard({ label, value, color, icon }: { label: string; value: number; color: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-muted-foreground mb-1">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <p className={`text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{title}</p>
      {children}
    </div>
  );
}

function FormField({
  label, value, onChange, type = "text",
}: {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input
        type={type}
        className="mt-1"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
