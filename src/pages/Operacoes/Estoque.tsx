import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Package,
  Clock,
  Truck,
  FileText,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const PAGE_SIZE = 15;
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/apiFetch";
import noImage from "@/assets/products/noImage.png";

interface Produto {
  id: number;
  nome: string;
  descricao: string;
  part_number: string;
  disponivel: number;
  em_negociacao: number;
  reservado: number;
  em_transito: number;
  imagem: string;
  atualizado_em?: string | null;
}

const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const PLACEHOLDER = noImage as unknown as string;

const resolveImgSrc = (img?: string) => {
  if (!img) return PLACEHOLDER;

  const clean = String(img).trim();

  if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
  if (clean.startsWith("/assets/")) return clean;
  if (clean.startsWith("/api/uploads/")) return `${API}${clean.replace(/^\/api/, "")}`;
  if (clean.startsWith("/uploads/")) return `${API}${clean}`;
  if (clean.startsWith("uploads/")) return `${API}/${clean}`;

  return `${API}/uploads/fotos/${clean.replace(/^\/+/, "")}`;
};

const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const formatDateTime = (value?: string | null) => {
  if (!value) return "Não informado";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Não informado";

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
};

const getSituacao = (produto: Produto) => {
  if (produto.disponivel > 0) {
    return {
      label: "Disponível",
      variant: "default" as const,
      icon: CheckCircle2,
    };
  }

  if (produto.em_transito > 0) {
    return {
      label: "Aguardando chegada",
      variant: "secondary" as const,
      icon: Truck,
    };
  }

  if (produto.em_negociacao > 0 || produto.reservado > 0) {
    return {
      label: "Comprometido",
      variant: "outline" as const,
      icon: Clock,
    };
  }

  return {
    label: "Sem estoque",
    variant: "destructive" as const,
    icon: AlertTriangle,
  };
};

export default function Estoque() {
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [busca, setBusca] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const carregarProdutos = async () => {
    try {
      setLoading(true);

      const data = (await apiFetch("/api/produtos")) as any[];

      const mapped: Produto[] = data.map((p: any) => ({
        id: p.id ?? p.id_produto,
        nome: p.nome ?? "",
        descricao: p.descricao || "",
        part_number: p.part_number || "",
        disponivel: toNumber(p.disponivel),
        em_negociacao: toNumber(p.em_negociacao),
        reservado: toNumber(p.reservado),
        em_transito: toNumber(p.em_transito),
        imagem: p.imagem ? p.imagem : "",
        atualizado_em: p.atualizado_em ?? null,
      }));

      setProdutos(mapped);
    } catch {
      toast({
        title: "Erro",
        description: "Não foi possível carregar a visão logística.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarProdutos();
  }, []);

  const produtosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    if (!termo) return produtos;

    return produtos.filter((p) => {
      return (
        p.nome.toLowerCase().includes(termo) ||
        p.part_number.toLowerCase().includes(termo) ||
        p.descricao.toLowerCase().includes(termo)
      );
    });
  }, [produtos, busca]);

  const totalPages = Math.max(1, Math.ceil(produtosFiltrados.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const produtosPaginados = produtosFiltrados.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const resumo = useMemo(() => {
    return produtos.reduce(
      (acc, produto) => {
        acc.disponivel += produto.disponivel;
        acc.emNegociacao += produto.em_negociacao;
        acc.comPv += produto.reservado;
        acc.aCaminho += produto.em_transito;
        return acc;
      },
      {
        disponivel: 0,
        emNegociacao: 0,
        comPv: 0,
        aCaminho: 0,
      }
    );
  }, [produtos]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Logística</p>
          <h1 className="text-3xl font-bold">Estoque comercial</h1>
          <p className="text-muted-foreground">
            Visão consolidada para consulta de disponibilidade, negociações, pedidos de venda e itens a caminho.
          </p>
        </div>

        <Badge variant="secondary" className="w-fit">
          {produtosFiltrados.length} produtos encontrados
        </Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Package className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Disponível</p>
              <p className="text-2xl font-bold">{resumo.disponivel}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Clock className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Em negociação</p>
              <p className="text-2xl font-bold">{resumo.emNegociacao}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <FileText className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Com PV</p>
              <p className="text-2xl font-bold">{resumo.comPv}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Truck className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">A caminho</p>
              <p className="text-2xl font-bold">{resumo.aCaminho}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="relative max-w-xl">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Buscar por produto, descrição ou part number..."
          value={busca}
          onChange={(e) => { setBusca(e.target.value); setPage(1); }}
          className="pl-10"
        />
      </div>

      <div className="overflow-hidden rounded-xl border bg-background">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="bg-muted/60">
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-semibold">Produto</th>
                <th className="px-4 py-3 text-left font-semibold">Part Number</th>
                <th className="px-4 py-3 text-center font-semibold">Disponível</th>
                <th className="px-4 py-3 text-center font-semibold">Em negociação</th>
                <th className="px-4 py-3 text-center font-semibold">Com PV</th>
                <th className="px-4 py-3 text-center font-semibold">A caminho</th>
                <th className="px-4 py-3 text-left font-semibold">Situação</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    Carregando visão logística...
                  </td>
                </tr>
              ) : produtosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                    Nenhum produto encontrado.
                  </td>
                </tr>
              ) : (
                produtosPaginados.map((produto) => {
                  const situacao = getSituacao(produto);
                  const Icon = situacao.icon;

                  return (
                    <tr key={produto.id} className="border-b transition-colors hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border bg-muted">
                            <img
                              src={resolveImgSrc(produto.imagem)}
                              alt={produto.nome}
                              className="h-full w-full object-contain p-1"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (img.dataset.fallback === "1") return;
                                img.dataset.fallback = "1";
                                img.onerror = null;
                                img.src = PLACEHOLDER;
                              }}
                            />
                          </div>

                          <div className="min-w-0">
                            <p className="font-medium">{produto.nome}</p>
                            {produto.descricao && (
                              <p className="line-clamp-1 text-xs text-muted-foreground">
                                {produto.descricao}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span className="font-mono text-xs">
                          {produto.part_number || "—"}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span className="text-lg font-bold">{produto.disponivel}</span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold">{produto.em_negociacao}</span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold">{produto.reservado}</span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold">{produto.em_transito}</span>
                      </td>

                      <td className="px-4 py-3">
                        <Badge variant={situacao.variant} className="gap-1">
                          <Icon className="h-3.5 w-3.5" />
                          {situacao.label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-4 py-3">
            <p className="text-xs text-muted-foreground">
              {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, produtosFiltrados.length)} de {produtosFiltrados.length} produtos
            </p>
            <div className="flex items-center gap-1">
              <button
                disabled={safePage === 1}
                onClick={() => setPage((p) => p - 1)}
                className="flex h-8 w-8 items-center justify-center rounded-md border text-sm disabled:opacity-40 hover:bg-muted transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 text-sm">{safePage} / {totalPages}</span>
              <button
                disabled={safePage === totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="flex h-8 w-8 items-center justify-center rounded-md border text-sm disabled:opacity-40 hover:bg-muted transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}