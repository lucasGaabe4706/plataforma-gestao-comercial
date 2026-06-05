// src/pages/DashboardPropostas.tsx
import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import {
  Calendar,
  Package,
  DollarSign,
  Edit,
  CheckCircle,
  XCircle,
  Clock,
  Paperclip,
  FileText,
  Search,
  AlertTriangle,
  Loader2,
  Trash2,
} from "lucide-react";
import { Product, useProposal } from "@/context/ProposalContext";
import { useToast } from "@/hooks/use-toast";
import { Header } from "@/components/Header";
import { useNavigate } from "react-router-dom";

interface Proposta {
  id: string;
  clienteNome: string;
  dataCriacao: string;
  status:
    | "em_aprovacao"
    | "em_negociacao"
    | "para_faturar"
    | "recusada"
    | "expirada"
    | "ativa";
  produtos: Product[];
  totalProposta: number;

  negociacao_expira_em?: string | null;
  pdf_path?: string | null;

  clienteEmail?: string;
  clienteTelefone?: string;

  numero_proposta?: string;
  valor_total_original?: number | null;
  valor_total_solicitado?: number | null;

  motivo_rejeicao?: string | null;
  status_aprovacao?: string | null;
  aprovado_em?: string | null;
}

type StatusAba =
  | "em_aprovacao"
  | "em_negociacao"
  | "para_faturar"
  | "recusada"
  | "todas";

type PropostasPorAba = Record<StatusAba, Proposta[]>;

interface DashboardPropostasProps {
  propostas?: Proposta[];
  onEditarProposta?: (propostaId: string) => void;
  onFinalizarProposta?: (
    propostaId: string,
    novoStatus: "aceita" | "recusada",
  ) => void;
  embedded?: boolean;
}

const recalcularPropostasPorAba = (lista: Proposta[]): PropostasPorAba => ({
  em_aprovacao: lista.filter((p) => p.status === "em_aprovacao"),
  em_negociacao: lista.filter((p) => p.status === "em_negociacao"),
  para_faturar: lista.filter((p) => p.status === "para_faturar"),
  recusada: lista.filter(
    (p) => p.status === "recusada" || p.status === "expirada",
  ),
  todas: lista,
});

const toNumber = (value: any) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const DashboardPropostas: React.FC<DashboardPropostasProps> = ({
  propostas = [],
  onEditarProposta,
  onFinalizarProposta,
  embedded = false,
}) => {
  const { toast } = useToast();
  const navigate = useNavigate();

  const {
    usuario,
    loadingUsuario,
    loadProposal,
    setEditingProposalId,
    resetProposal,
  } = useProposal() as any;

  const idVendedor = (usuario as any)?.id_user ?? (usuario as any)?.id ?? null;

  const [propostasState, setPropostasState] = useState<Proposta[]>([]);
  const [propostasPorAba, setPropostasPorAba] = useState<PropostasPorAba>({
    em_aprovacao: [],
    em_negociacao: [],
    para_faturar: [],
    recusada: [],
    todas: [],
  });

  const [searchParams] = useSearchParams();
  const tabValida = (t: string | null): StatusAba =>
    (["em_aprovacao", "em_negociacao", "para_faturar", "recusada", "todas"] as StatusAba[]).includes(t as StatusAba)
      ? (t as StatusAba)
      : "em_aprovacao";
  const [abaAtiva, setAbaAtiva] = useState<StatusAba>(() => tabValida(searchParams.get("tab")));

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filtroPeriodo, setFiltroPeriodo] = useState<
    "semanal" | "mensal" | "trimestral" | "anual"
  >("mensal");

  const [modalFinalizar, setModalFinalizar] = useState<{
    aberto: boolean;
    propostaId: string | null;
  }>({ aberto: false, propostaId: null });

  const [statusFinalizar, setStatusFinalizar] = useState<"aceita" | "recusada">(
    "aceita",
  );

  const [now, setNow] = useState(() => Date.now());
  const [gerandoPdfId, setGerandoPdfId] = useState<string | null>(null);

  const [deletarConfirm, setDeletarConfirm] = useState<{ propostaId: string | null }>({ propostaId: null });
  const [deletando, setDeletando] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (loadingUsuario) return;
    if (!idVendedor) {
      console.warn("Dashboard: usuário ainda não carregou ou sem id");
      return;
    }

    const carregarPropostas = async () => {
      try {
        setLoading(true);
        setError(null);

        const token = localStorage.getItem("token");
        if (!token) {
          console.warn("Dashboard: token não encontrado no localStorage");
          setPropostasState([]);
          setPropostasPorAba(recalcularPropostasPorAba([]));
          return;
        }

        const baseUrl = String(import.meta.env.VITE_API_URL || "").replace(
          /\/+$/,
          "",
        );

        const response = await fetch(
          `${baseUrl}/api/propostas/minhas/${idVendedor}/status/todas`,
          { headers: { Authorization: `Bearer ${token}` } },
        );

        if (!response.ok) {
          throw new Error(`Erro ao buscar propostas: ${response.status}`);
        }

        const data: any[] = await response.json();

        const mapStatusBancoParaFront = (
          statusBanco: string,
        ): Proposta["status"] => {
          switch (statusBanco) {
            case "em_aprovacao":
            case "aguardando_aprovacao":
              return "em_aprovacao";

            case "em_negociacao":
              return "em_negociacao";

            case "ativa":
              return "ativa";

            case "aprovada_cliente":
            case "para_faturar":
            case "faturamento_enviado":
            case "pv_feito":
              return "para_faturar";

            case "expirada":
              return "expirada";

            case "rejeitada_gestor":
            case "rejeitada_cliente":
              return "recusada";

            default:
              console.warn("Status desconhecido:", statusBanco);
              return "ativa";
          }
        };

        const dadosConvertidos: Proposta[] = data.map((p) => ({
          ...p,
          id: String(p.id ?? p.id_proposta ?? ""),
          status: mapStatusBancoParaFront(p.status),
          negociacao_expira_em: p.negociacao_expira_em ?? null,
          pdf_path: p.pdf_path ?? null,
          totalProposta: Number(p.totalProposta ?? p.valor_total ?? 0),
          numero_proposta: p.numero_proposta ?? "",
          valor_total_original:
            p.valor_total_original !== undefined &&
            p.valor_total_original !== null
              ? Number(p.valor_total_original)
              : null,
          valor_total_solicitado:
            p.valor_total_solicitado !== undefined &&
            p.valor_total_solicitado !== null
              ? Number(p.valor_total_solicitado)
              : null,
          motivo_rejeicao: p.motivo_rejeicao ?? null,
          status_aprovacao: p.status_aprovacao ?? null,
          aprovado_em: p.aprovado_em ?? null,
        }));

        setPropostasState(dadosConvertidos);
        setPropostasPorAba(recalcularPropostasPorAba(dadosConvertidos));
      } catch (err) {
        console.error(err);
        setError("Não foi possível carregar as propostas");
        toast({
          title: "Erro",
          description: "Erro ao carregar propostas do servidor",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    carregarPropostas();
  }, [loadingUsuario, idVendedor, toast]);

  const atualizarPropostaLocal = (
    propostaId: string,
    patch: Partial<Proposta>,
  ) => {
    setPropostasState((prev) => {
      const atualizadas = prev.map((p) =>
        p.id === propostaId ? { ...p, ...patch } : p,
      );
      setPropostasPorAba(recalcularPropostasPorAba(atualizadas));
      return atualizadas;
    });
  };

  const getStatusBadge = (status: Proposta["status"]) => {
    const statusConfig: Record<
      Proposta["status"],
      {
        label: string;
        variant: "default" | "secondary" | "outline" | "destructive";
      }
    > = {
      ativa: { label: "Ativa", variant: "outline" },
      em_aprovacao: { label: "Em aprovação", variant: "secondary" },
      em_negociacao: { label: "Em negociação", variant: "secondary" },
      para_faturar: { label: "P/ Faturar", variant: "default" },
      recusada: { label: "Recusada", variant: "destructive" },
      expirada: { label: "Expirada", variant: "destructive" },
    };

    const config = statusConfig[status];
    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  const formatarData = (data: string) =>
    new Date(data).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

  const formatarMoeda = (valor: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(valor);

  const filtrarPorBusca = (props: Proposta[]) =>
    !searchQuery.trim()
      ? props
      : props.filter((p) => {
          const termo = searchQuery.toLowerCase();
          return (
            p.clienteNome.toLowerCase().includes(termo) ||
            String(p.numero_proposta || "")
              .toLowerCase()
              .includes(termo)
          );
        });

  const filtrarPorPeriodo = (props: Proposta[]) => {
    const hoje = new Date();
    const dataLimite = new Date();

    switch (filtroPeriodo) {
      case "semanal":
        dataLimite.setDate(hoje.getDate() - 7);
        break;
      case "mensal":
        dataLimite.setMonth(hoje.getMonth() - 1);
        break;
      case "trimestral":
        dataLimite.setMonth(hoje.getMonth() - 3);
        break;
      case "anual":
        dataLimite.setFullYear(hoje.getFullYear() - 1);
        break;
    }

    return props.filter((p) => new Date(p.dataCriacao) >= dataLimite);
  };

  const getPropostasPorStatus = (status: StatusAba) => {
    let filtered = propostasPorAba[status] || [];
    filtered = filtrarPorBusca(filtered);

    if (status === "recusada" || status === "todas") {
      filtered = filtrarPorPeriodo(filtered);
    }

    return filtered;
  };

  const abrirModalFinalizar = (propostaId: string) => {
    setModalFinalizar({ aberto: true, propostaId });
    setStatusFinalizar("aceita");
  };

  const confirmarFinalizacao = async () => {
    if (!modalFinalizar.propostaId) return;

    const statusBackend =
      statusFinalizar === "aceita" ? "aprovada_cliente" : "rejeitada_cliente";

    try {
      const userStr = localStorage.getItem("user");
      const user = userStr ? JSON.parse(userStr) : null;
      const token = user?.token || localStorage.getItem("token");

      const baseUrl = String(import.meta.env.VITE_API_URL || "").replace(
        /\/+$/,
        "",
      );

      const response = await fetch(
        `${baseUrl}/api/propostas/status/${modalFinalizar.propostaId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: statusBackend }),
        },
      );

      if (!response.ok) {
        throw new Error("Erro ao atualizar status da proposta");
      }

      const statusFront: Proposta["status"] =
        statusBackend === "aprovada_cliente" ? "para_faturar" : "recusada";

      atualizarPropostaLocal(modalFinalizar.propostaId, {
        status: statusFront,
      });

      toast({
        title: "Status atualizado",
        description:
          statusFinalizar === "aceita"
            ? "Proposta marcada como P/ Faturar."
            : "Proposta recusada.",
      });
    } catch (error) {
      console.error(error);
      toast({
        title: "Erro",
        description: "Não foi possível atualizar o status da proposta.",
        variant: "destructive",
      });
    } finally {
      setModalFinalizar({ aberto: false, propostaId: null });
    }
  };

  const handleEditar = (propostaId: string) => {
    navigate(`/propostas/editar/${propostaId}`);
  };

  const handleBaixarPdf = (proposta: Proposta) => {
    const pathPdf = proposta.pdf_path;

    if (!pathPdf) {
      toast({
        title: "PDF indisponível",
        description: "Esta proposta não possui PDF salvo (pdf_path vazio).",
        variant: "destructive",
      });
      return;
    }

    const base = import.meta.env.VITE_API_URL || "";
    const urlFinal =
      pathPdf.startsWith("http://") || pathPdf.startsWith("https://")
        ? pathPdf
        : `${base}${pathPdf.startsWith("/") ? "" : "/"}${pathPdf}`;

    const a = document.createElement("a");
    a.href = urlFinal;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.download = `proposta-${proposta?.numero_proposta ?? proposta.id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleGerarPdf = async (proposta: Proposta) => {
    try {
      if (!proposta.numero_proposta) {
        throw new Error("Número da proposta não encontrado.");
      }

      if (gerandoPdfId !== null) return;

      setGerandoPdfId(proposta.id);

      // Modo mock: usa dados locais da proposta e abre a página de impressão
      if (import.meta.env.VITE_USE_MOCK === "true") {
        const itens = Array.isArray((proposta as any).produtos)
          ? (proposta as any).produtos
          : [];
        localStorage.setItem("selectedProducts", JSON.stringify(itens));
        localStorage.setItem("clientData", JSON.stringify({
          nomeRazaoSocial: proposta.clienteNome ?? "",
          email: (proposta as any).clienteEmail ?? "",
          telefone: (proposta as any).clienteTelefone ?? "",
          pagamento: (proposta as any).pagamento ?? "",
          condicao: "", frete: "", cep: "", endereco: "",
          numero: "", bairro: "", cidade: "", uf: "",
        }));
        window.open("/print-proposta", "_blank");
        toast({
          title: "Visualização aberta",
          description: "Use Ctrl+P → 'Salvar como PDF' para baixar.",
        });
        return;
      }

      const detalhe = await fetch(`/api/propostas/${proposta.id}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!detalhe.ok) {
        throw new Error(
          "Não foi possível carregar os dados completos da proposta.",
        );
      }

      const propostaDetalhe = await detalhe.json();

      const itens = Array.isArray(propostaDetalhe?.itens)
        ? propostaDetalhe.itens.map((item: any) => ({
            id: item.id ?? item.id_produto,
            Nome: item.Nome ?? item.nome_produto ?? "Produto",
            Descricao: item.Descricao ?? item.descricao ?? "",
            PartNumber: item.PartNumber ?? item.part_number ?? "",
            Imagem: item.Imagem ?? item.imagem ?? "",
            Etiquetas: item.Etiquetas ?? item.etiquetas ?? [],
            quantidade: toNumber(item.quantidade),
            valorUnitario: toNumber(item.valorUnitario ?? item.preco_aplicado),
            prazo: item.prazo ?? "",
            total: toNumber(item.total ?? item.total_item),
          }))
        : [];

      const freteValor = toNumber(propostaDetalhe?.frete_valor ?? 0);
      const freteStatus = String(propostaDetalhe?.frete_status || "definido");

      const localStorageData = {
        theme: localStorage.getItem("theme") || "light",
        user: localStorage.getItem("user") || JSON.stringify({}),
        numero_proposta: propostaDetalhe.numero_proposta,
        nome_vendedor: propostaDetalhe.nome_vendedor || "",
        frete_valor: String(freteValor),
        frete_status: freteStatus,
        importacoes: JSON.stringify(
          itens.map((p: any) => ({
            id: p.id,
            produtos: [
              {
                id: p.id,
                nome: p.Nome,
                partNumber: p.PartNumber,
                descricao: p.Descricao,
                imagem: p.Imagem,
                quantidade: p.quantidade,
                valorUnitario: p.valorUnitario,
                prazo: p.prazo,
                etiquetas: p.Etiquetas || [],
              },
            ],
          })),
        ),
        selectedProducts: JSON.stringify(itens),
        clientData: JSON.stringify({
          nomeRazaoSocial: propostaDetalhe.nome_cliente || proposta.clienteNome,
          cpfCnpj: propostaDetalhe.cpf_cnpj || "",
          email: propostaDetalhe.email_cliente || "",
          telefone: propostaDetalhe.telefone_cliente || "",
          cep: propostaDetalhe.cep || "",
          endereco: propostaDetalhe.logradouro || "",
          numero: propostaDetalhe.numero || "",
          complemento: propostaDetalhe.complemento || "",
          bairro: propostaDetalhe.bairro || "",
          cidade: propostaDetalhe.cidade || "",
          uf: propostaDetalhe.uf || "",
          pagamento: propostaDetalhe.pagamento || "",
          modalidade: propostaDetalhe.modalidade || "",
          frete: propostaDetalhe.frete || "",
          frete_valor: freteValor,
          frete_status: freteStatus,
          condicao: propostaDetalhe.condicao || "",
          observacoes: propostaDetalhe.observacoes || "",
        }),
      };

      // Em modo mock: escreve no localStorage e abre a página de impressão
      // (equivale ao que o Puppeteer faz no backend)
      if (import.meta.env.VITE_USE_MOCK === "true") {
        Object.entries(localStorageData).forEach(([key, value]) => {
          localStorage.setItem(key, String(value));
        });
        window.open("/print-proposta", "_blank");
        toast({
          title: "Visualização aberta",
          description: "Use Ctrl+P (ou ⌘+P) e 'Salvar como PDF' para baixar.",
        });
        return;
      }

      const response = await fetch("/api/pdf/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: `${window.location.origin}/print-proposta`,
          fileName: `Proposta-${propostaDetalhe.numero_proposta}.pdf`,
          localStorageData,
        }),
      });

      if (!response.ok) {
        throw new Error("Erro ao gerar PDF no servidor.");
      }

      const blob = await response.blob();

      const formData = new FormData();
      formData.append(
        "pdf",
        blob,
        `Proposta-${propostaDetalhe.numero_proposta}.pdf`,
      );
      formData.append("numero_proposta", propostaDetalhe.numero_proposta);

      const uploadResponse = await fetch("/api/propostas/upload-pdf", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: formData,
      });

      const uploadData = await uploadResponse.json().catch(() => null);

      if (!uploadResponse.ok) {
        throw new Error(uploadData?.error || "Erro ao salvar PDF da proposta.");
      }

      atualizarPropostaLocal(proposta.id, {
        pdf_path: uploadData?.pdf_path || null,
      });

      toast({
        title: "PDF gerado",
        description: "O novo PDF da proposta foi gerado com sucesso.",
      });
    } catch (error: any) {
      console.error(error);
      toast({
        title: "Erro",
        description:
          error?.message || "Não foi possível gerar o PDF da proposta.",
        variant: "destructive",
      });
    } finally {
      setGerandoPdfId(null);
    }
  };

  const handleDeletarProposta = async (propostaId: string) => {
    setDeletando(true);
    try {
      const token = localStorage.getItem("token");
      const baseUrl = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
      const response = await fetch(`${baseUrl}/api/propostas/${propostaId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const err = await response.json().catch(() => null);
        throw new Error(err?.error || "Erro ao excluir proposta.");
      }
      setPropostasState((prev) => {
        const atualizadas = prev.filter((p) => p.id !== propostaId);
        setPropostasPorAba(recalcularPropostasPorAba(atualizadas));
        return atualizadas;
      });
      toast({ title: "Proposta excluída", description: "A proposta foi removida com sucesso." });
    } catch (error: any) {
      toast({ title: "Erro", description: error?.message || "Não foi possível excluir a proposta.", variant: "destructive" });
    } finally {
      setDeletando(false);
      setDeletarConfirm({ propostaId: null });
    }
  };

  const msRestanteNegociacao = (expiraEm?: string | null) => {
    if (!expiraEm) return null;
    const exp = new Date(expiraEm).getTime();
    if (Number.isNaN(exp)) return null;
    return exp - now;
  };

  const formatarTempoRestante = (ms: number) => {
    const totalSeg = Math.max(0, Math.floor(ms / 1000));
    const dias = Math.floor(totalSeg / 86400);
    const horas = Math.floor((totalSeg % 86400) / 3600);
    const min = Math.floor((totalSeg % 3600) / 60);
    const seg = totalSeg % 60;

    if (dias > 0) return `${dias}d ${horas}h`;
    return `${String(horas).padStart(2, "0")}:${String(min).padStart(
      2,
      "0",
    )}:${String(seg).padStart(2, "0")}`;
  };

  const precisaGerarPdf = (proposta: Proposta) =>
    !proposta.pdf_path &&
    (proposta.status === "em_negociacao" || proposta.status === "para_faturar");

  const podeBaixarPdf = (proposta: Proposta) => Boolean(proposta.pdf_path);

  const renderPropostaCard = (
    proposta: Proposta,
    opts: {
      allowEdit?: boolean;
      allowFinalizar?: boolean;
      allowFaturamento?: boolean;
      allowBaixarPdf?: boolean;
      highlightApproval?: boolean;
      allowDelete?: boolean;
    } = {},
  ) => {
    const {
      allowEdit = false,
      allowFinalizar = false,
      allowFaturamento = false,
      allowBaixarPdf = false,
      highlightApproval = false,
      allowDelete = false,
    } = opts;

    const ms = msRestanteNegociacao(proposta.negociacao_expira_em);
    const expirou = typeof ms === "number" ? ms <= 0 : false;

    const isLocked =
      proposta.status === "expirada" || proposta.status === "recusada";

    const houveMudancaAprovacao =
      proposta.valor_total_original !== null &&
      proposta.valor_total_original !== undefined &&
      proposta.valor_total_solicitado !== null &&
      proposta.valor_total_solicitado !== undefined &&
      Number(proposta.valor_total_original) !==
        Number(proposta.valor_total_solicitado);

    return (
      <Card
        key={proposta.id}
        className={`flex flex-col hover:shadow-lg transition-shadow duration-300 ${
          highlightApproval ? "border-amber-300" : ""
        }`}
      >
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <CardTitle className="text-lg line-clamp-2">
              {proposta.clienteNome}
            </CardTitle>
            {getStatusBadge(proposta.status)}
          </div>

          <CardDescription className="flex items-center gap-1 text-xs">
            <Calendar className="h-3 w-3" />
            {formatarData(proposta.dataCriacao)}
          </CardDescription>

          {proposta.numero_proposta && (
            <p className="text-xs text-muted-foreground">
              Proposta: {proposta.numero_proposta}
            </p>
          )}

          {proposta.status === "em_negociacao" && (
            <div className="mt-2 flex items-center gap-2 text-xs">
              <Clock className="h-4 w-4" />
              {ms === null ? (
                <span className="text-muted-foreground">
                  Expiração indisponível
                </span>
              ) : (
                <span
                  className={
                    expirou
                      ? "text-red-500 font-semibold"
                      : "text-amber-600 font-semibold"
                  }
                >
                  {expirou
                    ? "Negociação expirada"
                    : `Expira em: ${formatarTempoRestante(ms)}`}
                </span>
              )}
            </div>
          )}

          {!proposta.pdf_path &&
            (proposta.status === "em_negociacao" ||
              proposta.status === "para_faturar") && (
              <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-800 mb-1">
                  PDF pendente
                </p>
                <p className="text-sm text-amber-900">
                  Esta proposta ainda não possui PDF salvo. Gere o PDF para
                  continuar o fluxo normalmente.
                </p>
              </div>
            )}

          {proposta.status === "expirada" && (
            <div className="mt-2 flex items-center gap-2 text-xs">
              <Clock className="h-4 w-4" />
              <span className="text-red-500 font-semibold">
                Expirada (prazo encerrado)
              </span>
            </div>
          )}

          {proposta.status === "em_aprovacao" && (
            <div className="mt-2 flex items-center gap-2 text-xs">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span className="text-amber-700 font-semibold">
                Aguardando decisão da diretoria comercial
              </span>
            </div>
          )}

          {proposta.status === "recusada" && (
            <div className="mt-2 rounded-md border border-red-200 bg-red-50 p-3">
              <p className="text-xs font-semibold text-red-700 mb-1">
                Motivo da rejeição
              </p>
              <p className="text-sm text-red-900">
                {proposta.motivo_rejeicao || "Motivo não informado pelo gestor."}
              </p>
            </div>
          )}
        </CardHeader>

        <CardContent className="flex-1">
          <div className="mb-4">
            <div className="flex items-center gap-1 text-sm font-medium mb-2 text-foreground">
              <Package className="h-4 w-4" />
              Produtos ({proposta.produtos.length})
            </div>

            <ul className="space-y-1">
              {proposta.produtos.slice(0, 2).map((produto) => (
                <li key={produto.id} className="text-sm text-muted-foreground">
                  • {produto.Nome} x{produto.quantidade}
                </li>
              ))}

              {proposta.produtos.length > 2 && (
                <li className="text-sm text-muted-foreground italic">
                  + {proposta.produtos.length - 2} produto(s)
                </li>
              )}
            </ul>
          </div>

          {proposta.status === "em_aprovacao" && houveMudancaAprovacao && (
            <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 p-3">
              <p className="text-xs text-amber-800 mb-1">Valor em análise</p>
              <p className="text-sm text-muted-foreground line-through">
                {formatarMoeda(Number(proposta.valor_total_original))}
              </p>
              <p className="font-semibold text-amber-900">
                {formatarMoeda(Number(proposta.valor_total_solicitado))}
              </p>
            </div>
          )}

          <div className="border-t pt-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-sm font-medium text-foreground">
                <DollarSign className="h-4 w-4" /> Total
              </span>
              <span className="text-lg font-bold text-primary">
                {formatarMoeda(Number(proposta.totalProposta))}
              </span>
            </div>
          </div>
        </CardContent>

        <CardFooter className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {allowEdit && !isLocked && (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 min-w-[120px]"
              onClick={() => handleEditar(proposta.id)}
            >
              <Edit className="h-4 w-4 mr-1" /> Editar
            </Button>
          )}

          {allowFinalizar && !isLocked && (
            <Button
              variant="default"
              size="sm"
              className="flex-1 min-w-[120px]"
              onClick={() => abrirModalFinalizar(proposta.id)}
            >
              <CheckCircle className="h-4 w-4 mr-1" /> Finalizar
            </Button>
          )}

          {allowFaturamento && !isLocked && (
            <Button
              variant="default"
              size="sm"
              className="w-full"
              onClick={() => navigate(`/faturamento/novo/${proposta.id}`)}
            >
              <Paperclip className="h-4 w-4 mr-1" /> Pedido de Venda
            </Button>
          )}

          {precisaGerarPdf(proposta) && !isLocked && (
            <Button
              variant="default"
              size="sm"
              className="flex-1 min-w-[140px]"
              onClick={() => handleGerarPdf(proposta)}
              disabled={gerandoPdfId === proposta.id}
            >
              {gerandoPdfId === proposta.id ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" /> Gerando...
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4 mr-1" /> Gerar PDF
                </>
              )}
            </Button>
          )}

          {allowBaixarPdf && podeBaixarPdf(proposta) && (
            <Button
              variant={allowFaturamento ? "outline" : "default"}
              size="sm"
              className="flex-1 min-w-[140px]"
              onClick={() => handleBaixarPdf(proposta)}
            >
              <FileText className="h-4 w-4 mr-1" /> Baixar PDF
            </Button>
          )}

          {allowDelete && proposta.status !== "para_faturar" && (
            <Button
              variant="outline"
              size="sm"
              className="flex-1 min-w-[120px] text-destructive hover:bg-destructive/10 border-destructive/30"
              onClick={() => setDeletarConfirm({ propostaId: proposta.id })}
            >
              <Trash2 className="h-4 w-4 mr-1" /> Excluir
            </Button>
          )}
        </CardFooter>
      </Card>
    );
  };

  return (
    <>
      {!embedded && <Header showUser />}
      <div className={embedded ? "p-0" : "min-h-screen bg-background p-4 md:p-8"}>
        {!embedded && (
          <div className="max-w-7xl mx-auto mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-2">
              Dashboard de Propostas
            </h1>
            <p className="text-muted-foreground">
              Gerencie todas as suas propostas comerciais
            </p>
          </div>
        )}

        <div className="max-w-7xl mx-auto mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar por nome do cliente ou número da proposta..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <div className="max-w-7xl mx-auto">
          <Tabs value={abaAtiva} onValueChange={(v) => setAbaAtiva(v as StatusAba)} className="w-full">
            <TabsList className="grid w-full grid-cols-2 lg:grid-cols-5 mb-6">
              <TabsTrigger value="em_aprovacao">
                Em aprovação ({getPropostasPorStatus("em_aprovacao").length})
              </TabsTrigger>

              <TabsTrigger value="em_negociacao">
                Em negociação ({getPropostasPorStatus("em_negociacao").length})
              </TabsTrigger>

              <TabsTrigger value="para_faturar">
                P/ Faturar ({getPropostasPorStatus("para_faturar").length})
              </TabsTrigger>

              <TabsTrigger value="recusada">
                Rejeitadas ({getPropostasPorStatus("recusada").length})
              </TabsTrigger>

              <TabsTrigger value="todas">
                Todas ({getPropostasPorStatus("todas").length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="em_aprovacao">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {getPropostasPorStatus("em_aprovacao").length > 0 ? (
                  getPropostasPorStatus("em_aprovacao").map((proposta) =>
                    renderPropostaCard(proposta, {
                      allowEdit: false,
                      allowFinalizar: false,
                      allowFaturamento: false,
                      allowBaixarPdf: false,
                      highlightApproval: true,
                      allowDelete: true,
                    }),
                  )
                ) : (
                  <div className="col-span-full text-center py-12">
                    <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-muted-foreground text-lg">
                      Nenhuma proposta em aprovação no momento.
                    </p>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="em_negociacao">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {getPropostasPorStatus("em_negociacao").length > 0 ? (
                  getPropostasPorStatus("em_negociacao").map((proposta) =>
                    renderPropostaCard(proposta, {
                      allowEdit: true,
                      allowFinalizar: true,
                      allowFaturamento: false,
                      allowBaixarPdf: !!proposta.pdf_path,
                      allowDelete: true,
                    }),
                  )
                ) : (
                  <div className="col-span-full text-center py-12">
                    <Clock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                    <p className="text-muted-foreground text-lg">
                      Nenhuma proposta em negociação no momento.
                    </p>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="para_faturar">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {getPropostasPorStatus("para_faturar").length > 0 ? (
                  getPropostasPorStatus("para_faturar").map((proposta) =>
                    renderPropostaCard(proposta, {
                      allowEdit: false,
                      allowFinalizar: false,
                      allowFaturamento: true,
                      allowBaixarPdf: !!proposta.pdf_path,
                    }),
                  )
                ) : (
                  <div className="col-span-full text-center py-12">
                    <p className="text-muted-foreground text-lg">
                      Nenhuma proposta aguardando faturamento.
                    </p>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="recusada">
              <div className="mb-4">
                <Select
                  value={filtroPeriodo}
                  onValueChange={(v) => setFiltroPeriodo(v as any)}
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="semanal">Semanal</SelectItem>
                    <SelectItem value="mensal">Mensal</SelectItem>
                    <SelectItem value="trimestral">Trimestral</SelectItem>
                    <SelectItem value="anual">Anual</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {getPropostasPorStatus("recusada").length > 0 ? (
                  getPropostasPorStatus("recusada").map((proposta) =>
                    renderPropostaCard(proposta, {
                      allowEdit: false,
                      allowFinalizar: false,
                      allowFaturamento: false,
                      allowBaixarPdf: !!proposta.pdf_path,
                      allowDelete: true,
                    }),
                  )
                ) : (
                  <div className="col-span-full text-center py-12">
                    <p className="text-muted-foreground text-lg">
                      Nenhuma proposta rejeitada neste período.
                    </p>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="todas">
              <div className="mb-4">
                <Select
                  value={filtroPeriodo}
                  onValueChange={(v) => setFiltroPeriodo(v as any)}
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="semanal">Semanal</SelectItem>
                    <SelectItem value="mensal">Mensal</SelectItem>
                    <SelectItem value="trimestral">Trimestral</SelectItem>
                    <SelectItem value="anual">Anual</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {getPropostasPorStatus("todas").length > 0 ? (
                  getPropostasPorStatus("todas").map((proposta) =>
                    renderPropostaCard(proposta, {
                      allowEdit: false,
                      allowFinalizar: false,
                      allowFaturamento: false,
                      allowBaixarPdf: !!proposta.pdf_path,
                      highlightApproval: proposta.status === "em_aprovacao",
                      allowDelete: true,
                    }),
                  )
                ) : (
                  <div className="col-span-full text-center py-12">
                    <p className="text-muted-foreground text-lg">
                      Nenhuma proposta encontrada.
                    </p>
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <Dialog
          open={modalFinalizar.aberto}
          onOpenChange={(aberto) =>
            setModalFinalizar({ aberto, propostaId: null })
          }
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Finalizar Proposta</DialogTitle>
              <DialogDescription>
                Escolha o status final da proposta.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4">
              <label
                htmlFor="status-final"
                className="text-sm font-medium mb-2 block text-foreground"
              >
                Status final:
              </label>
              <Select
                value={statusFinalizar}
                onValueChange={(value) =>
                  setStatusFinalizar(value as "aceita" | "recusada")
                }
              >
                <SelectTrigger id="status-final">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="aceita">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      Aceita
                    </div>
                  </SelectItem>
                  <SelectItem value="recusada">
                    <div className="flex items-center gap-2">
                      <XCircle className="h-4 w-4 text-red-500" />
                      Recusada
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() =>
                  setModalFinalizar({ aberto: false, propostaId: null })
                }
              >
                Cancelar
              </Button>
              <Button onClick={confirmarFinalizacao}>Confirmar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {error && <div className="hidden">{error}</div>}

        <Dialog
          open={!!deletarConfirm.propostaId}
          onOpenChange={(open) => { if (!open) setDeletarConfirm({ propostaId: null }); }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-destructive" />
                Excluir proposta
              </DialogTitle>
              <DialogDescription>
                Tem certeza que deseja excluir esta proposta? Esta ação é permanente e irá devolver os produtos ao estoque caso aplicável.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeletarConfirm({ propostaId: null })} disabled={deletando}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                disabled={deletando}
                onClick={() => deletarConfirm.propostaId && handleDeletarProposta(deletarConfirm.propostaId)}
              >
                {deletando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Excluir proposta
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
};

export default DashboardPropostas;
