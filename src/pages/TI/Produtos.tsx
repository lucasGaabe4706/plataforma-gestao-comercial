import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search, Plus, Package, PackageCheck, PackageX,
  Pencil, Power, ShieldAlert, ChevronLeft, ChevronRight,
} from "lucide-react";

const PAGE_SIZE = 15;
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip, TooltipContent, TooltipTrigger,
} from "@/components/ui/tooltip";
import apiFetch from "@/lib/apiFetch";
import { toast } from "sonner";
import noImage from "@/assets/products/noImage.png";

interface Produto {
  id: number;
  nome: string;
  part_number: string;
  preco_base: number | null;
  imagem: string | null;
  disponivel: number;
  ativo: boolean;
}

const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const PLACEHOLDER = noImage as unknown as string;

function resolveImgSrc(img?: string | null) {
  if (!img) return PLACEHOLDER;
  const c = String(img).trim();
  if (c.startsWith("http://") || c.startsWith("https://")) return c;
  if (c.startsWith("/assets/")) return c;
  if (c.startsWith("/api/uploads/")) return `${API}${c.replace(/^\/api/, "")}`;
  if (c.startsWith("/uploads/")) return `${API}${c}`;
  if (c.startsWith("uploads/")) return `${API}/${c}`;
  return `${API}/uploads/fotos/${c.replace(/^\/+/, "")}`;
}

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function Produtos() {
  const navigate = useNavigate();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [confirmToggle, setConfirmToggle] = useState<Produto | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [page, setPage] = useState(1);

  async function carregar() {
    setCarregando(true);
    try {
      const data = await apiFetch("/api/produtos");
      setProdutos(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Não foi possível carregar os produtos.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => { carregar(); }, []);

  const filtrados = useMemo(() => {
    const t = busca.toLowerCase();
    return produtos.filter((p) => {
      const matchBusca = !t ||
        p.nome.toLowerCase().includes(t) ||
        p.part_number.toLowerCase().includes(t);
      const matchStatus =
        filtroStatus === "todos" ? true :
        filtroStatus === "ativos" ? p.ativo :
        !p.ativo;
      return matchBusca && matchStatus;
    });
  }, [produtos, busca, filtroStatus]);

  const totalPages  = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const safePage    = Math.min(page, totalPages);
  const paginados   = filtrados.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const kpis = useMemo(() => ({
    total:    produtos.length,
    ativos:   produtos.filter((p) => p.ativo).length,
    inativos: produtos.filter((p) => !p.ativo).length,
  }), [produtos]);

  async function confirmarToggle() {
    if (!confirmToggle) return;
    setSalvando(true);
    const eraAtivo = confirmToggle.ativo;
    setProdutos((prev) =>
      prev.map((p) => p.id === confirmToggle.id ? { ...p, ativo: !eraAtivo } : p)
    );
    try {
      const result = await apiFetch(`/api/produtos/status/${confirmToggle.id}`, {
        method: "PUT",
        body: JSON.stringify({ ativo: !eraAtivo }),
      });
      if (!result?.success) throw new Error(result?.message);
      toast.success(eraAtivo
        ? `${confirmToggle.nome} foi desativado.`
        : `${confirmToggle.nome} foi ativado.`
      );
    } catch {
      setProdutos((prev) =>
        prev.map((p) => p.id === confirmToggle.id ? { ...p, ativo: eraAtivo } : p)
      );
      toast.error("Não foi possível alterar o status.");
    } finally {
      setSalvando(false);
      setConfirmToggle(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Produtos</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Gerencie o catálogo de produtos do sistema.</p>
        </div>
        <Button onClick={() => navigate("/ti/produtos/cadastro")} className="gap-2 shrink-0">
          <Plus className="h-4 w-4" /> Novo produto
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total",    value: kpis.total,    icon: Package,      cls: "text-muted-foreground" },
          { label: "Ativos",   value: kpis.ativos,   icon: PackageCheck, cls: "text-emerald-500" },
          { label: "Inativos", value: kpis.inativos, icon: PackageX,     cls: "text-rose-500" },
        ].map(({ label, value, icon: Icon, cls }) => (
          <div key={label} className="rounded-xl border border-border/60 bg-card px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
              <Icon className={`h-4 w-4 ${cls}`} />
            </div>
            <p className="mt-2 text-2xl font-semibold">
              {carregando
                ? <span className="inline-block h-7 w-8 animate-pulse rounded bg-muted" />
                : value}
            </p>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Buscar por nome ou part number..."
            value={busca}
            onChange={(e) => { setBusca(e.target.value); setPage(1); }}
            className="pl-9 h-9 text-sm"
          />
        </div>
        <Select value={filtroStatus} onValueChange={(v) => { setFiltroStatus(v); setPage(1); }}>
          <SelectTrigger className="h-9 w-36 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="ativos">Ativos</SelectItem>
            <SelectItem value="inativos">Inativos</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Lista */}
      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        {carregando ? (
          <div className="divide-y divide-border/40">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                <div className="h-11 w-11 rounded-lg bg-muted shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-40 rounded bg-muted" />
                  <div className="h-2.5 w-24 rounded bg-muted" />
                </div>
                <div className="h-3 w-20 rounded bg-muted" />
                <div className="h-5 w-12 rounded-full bg-muted" />
                <div className="h-5 w-12 rounded-full bg-muted" />
                <div className="flex gap-2">
                  <div className="h-8 w-8 rounded bg-muted" />
                  <div className="h-8 w-8 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : filtrados.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
            <Package className="h-10 w-10 opacity-20" />
            <p className="text-sm">Nenhum produto encontrado.</p>
            {(busca || filtroStatus !== "todos") && (
              <Button variant="ghost" size="sm" onClick={() => { setBusca(""); setFiltroStatus("todos"); }}>
                Limpar filtros
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Cabeçalho */}
            <div className="grid grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-2.5 bg-muted/30">
              <div className="w-11" />
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Produto</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-28 text-right">Preço base</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-16 text-center">Estoque</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-20 text-center">Status</span>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider w-20 text-right">Ações</span>
            </div>

            <div className="divide-y divide-border/40">
              {paginados.map((p) => (
                <div
                  key={p.id}
                  className={`grid grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/20 ${!p.ativo ? "opacity-60" : ""}`}
                >
                  {/* Thumbnail */}
                  <div className="w-11 h-11 rounded-lg overflow-hidden border border-border/40 bg-muted/40 shrink-0 flex items-center justify-center">
                    <img
                      src={resolveImgSrc(p.imagem)}
                      alt={p.nome}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const img = e.currentTarget as HTMLImageElement & { dataset: { fallback?: string } };
                        if (img.dataset.fallback === "1") return;
                        img.dataset.fallback = "1";
                        img.onerror = null;
                        img.src = PLACEHOLDER;
                      }}
                    />
                  </div>

                  {/* Nome + Part Number */}
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{p.nome}</p>
                    <p className="text-xs text-muted-foreground truncate font-mono">{p.part_number}</p>
                  </div>

                  {/* Preço */}
                  <div className="w-28 text-right">
                    <span className="text-sm tabular-nums">
                      {p.preco_base != null ? formatBRL(p.preco_base) : <span className="text-muted-foreground">—</span>}
                    </span>
                  </div>

                  {/* Estoque */}
                  <div className="w-16 flex justify-center">
                    <Badge
                      variant="outline"
                      className={
                        (p.disponivel ?? 0) === 0
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-600"
                          : (p.disponivel ?? 0) < 5
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-600"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
                      }
                    >
                      {p.disponivel ?? 0}
                    </Badge>
                  </div>

                  {/* Status */}
                  <div className="w-20 flex justify-center">
                    <div className={`flex items-center gap-1.5 text-xs font-medium ${p.ativo ? "text-emerald-600" : "text-muted-foreground"}`}>
                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${p.ativo ? "bg-emerald-500" : "bg-muted-foreground/50"}`} />
                      {p.ativo ? "Ativo" : "Inativo"}
                    </div>
                  </div>

                  {/* Ações */}
                  <div className="w-20 flex items-center justify-end gap-1.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost" size="icon" className="h-8 w-8"
                          onClick={() => navigate(`/ti/produtos/editar/${p.id}`)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Editar</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost" size="icon"
                          className={`h-8 w-8 ${p.ativo ? "hover:text-rose-500 hover:bg-rose-500/10" : "hover:text-emerald-500 hover:bg-emerald-500/10"}`}
                          onClick={() => setConfirmToggle(p)}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{p.ativo ? "Desativar" : "Ativar"}</TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>

            {/* Rodapé */}
            <div className="px-5 py-3 border-t border-border/40 bg-muted/20 flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                {filtrados.length === produtos.length
                  ? `${produtos.length} produtos`
                  : `${filtrados.length} de ${produtos.length} produtos`}
              </p>
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline" size="sm" className="h-7 w-7 p-0"
                    disabled={safePage === 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <span className="px-2 text-xs">{safePage} / {totalPages}</span>
                  <Button
                    variant="outline" size="sm" className="h-7 w-7 p-0"
                    disabled={safePage === totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Confirm toggle */}
      <AlertDialog open={!!confirmToggle} onOpenChange={(open) => !open && setConfirmToggle(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              {confirmToggle?.ativo ? "Desativar produto" : "Ativar produto"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmToggle?.ativo
                ? `${confirmToggle?.nome} deixará de aparecer nas propostas e no catálogo.`
                : `${confirmToggle?.nome} voltará a estar disponível para uso.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarToggle}
              disabled={salvando}
              className={confirmToggle?.ativo ? "bg-rose-600 hover:bg-rose-700" : ""}
            >
              {salvando ? "Aguarde..." : confirmToggle?.ativo ? "Sim, desativar" : "Sim, ativar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
