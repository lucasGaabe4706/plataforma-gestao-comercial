import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, Search, RefreshCw, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatBRL } from "./suporte-constants";

const PAGE_SIZE = 15;

type Part = {
  id: number; pn: string; description: string;
  stock_qty: number; unit_price: number; cost_price: number; sap_item_code: string | null;
};

export default function SpareParts() {
  const [parts, setParts] = useState<Part[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editando, setEditando] = useState<Part | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [sapLoading, setSapLoading] = useState(false);
  const [ultimaSync, setUltimaSync] = useState<string | null>(null);

  // form state para busca SAP
  const [formPn, setFormPn] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formCost, setFormCost] = useState("");
  const [formPrice, setFormPrice] = useState("");
  const [formStock, setFormStock] = useState("0");
  const formRef = useRef<HTMLFormElement>(null);

  async function load() {
    const [partsData, syncData] = await Promise.all([
      apiFetch("/api/suporte/spare-parts"),
      apiFetch("/api/suporte/spare-parts/ultima-sync"),
    ]);
    if (partsData?.ok) setParts(partsData.parts ?? []);
    if (syncData?.ok) setUltimaSync(syncData.ultima_sync);
  }
  useEffect(() => { load(); }, []);

  function abrirNova() {
    setEditando(null);
    setFormPn(""); setFormDesc(""); setFormCost(""); setFormPrice(""); setFormStock("0");
    setOpen(true);
  }

  function abrirEditar(p: Part) {
    setEditando(p);
    setFormPn(p.pn); setFormDesc(p.description);
    setFormCost(String(p.cost_price ?? 0)); setFormPrice(String(p.unit_price ?? 0));
    setFormStock(String(p.stock_qty ?? 0));
    setOpen(true);
  }

  async function buscarSap() {
    if (!formPn.trim()) { toast.error("Informe o PN antes de buscar no SAP."); return; }
    setSapLoading(true);
    const data = await apiFetch(`/api/suporte/spare-parts/sap-search?pn=${encodeURIComponent(formPn.trim())}`);
    setSapLoading(false);
    if (!data?.ok) { toast.error(data?.error ?? "Item não encontrado no SAP."); return; }
    if (data.description) setFormDesc(data.description);
    if (data.cost_price) setFormCost(String(data.cost_price));
    toast.success("Dados do SAP carregados.");
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      pn: formPn, description: formDesc,
      stock_qty: Number(formStock || 0),
      unit_price: Number(formPrice || 0),
      cost_price: Number(formCost || 0),
    };
    const url    = editando ? `/api/suporte/spare-parts/${editando.id}` : "/api/suporte/spare-parts";
    const method = editando ? "PATCH" : "POST";
    const data = await apiFetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!data?.ok) return toast.error(data?.error ?? "Erro.");
    toast.success(editando ? "Peça atualizada." : "Peça cadastrada.");
    setOpen(false); setEditando(null); load();
  }

  async function remove(id: number) {
    if (!confirm("Excluir esta peça?")) return;
    const data = await apiFetch(`/api/suporte/spare-parts/${id}`, { method: "DELETE" });
    if (!data?.ok) return toast.error(data?.error ?? "Erro.");
    load();
  }

  async function sincronizarSap() {
    setSyncing(true);
    const data = await apiFetch("/api/suporte/spare-parts/sincronizar-sap", { method: "POST" });
    setSyncing(false);
    if (!data?.ok) { toast.error(data?.error ?? "Erro na sincronização."); return; }
    toast.success(`SAP sincronizado: ${data.atualizadas} peça(s) atualizadas${data.erros ? `, ${data.erros} erro(s)` : ""}.`);
    await load();
  }

  const q = query.trim().toLowerCase();
  const filtered = q
    ? parts.filter((p) => p.pn.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
    : parts;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Spare Parts</h1>
          <p className="text-muted-foreground">
            Estoque e preços de peças de reposição.
            {ultimaSync && (
              <span className="ml-2 text-xs">
                · Custos SAP atualizados em{" "}
                {new Date(ultimaSync).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por PN ou descrição..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              className="pl-8 w-64"
            />
          </div>

          <Button variant="outline" onClick={sincronizarSap} disabled={syncing}>
            {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Sincronizar SAP
          </Button>

          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditando(null); }}>
            <DialogTrigger asChild>
              <Button onClick={abrirNova}><Plus className="mr-2 h-4 w-4" /> Nova peça</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{editando ? "Editar peça" : "Nova peça"}</DialogTitle></DialogHeader>
              <form ref={formRef} onSubmit={salvar} className="space-y-4">
                <div>
                  <Label>PN *</Label>
                  <div className="flex gap-2">
                    <Input
                      value={formPn}
                      onChange={(e) => setFormPn(e.target.value)}
                      required
                      readOnly={!!editando}
                      placeholder="Ex: AR70-CPO-001"
                      className="flex-1"
                    />
                    <Button type="button" variant="outline" size="sm" onClick={buscarSap} disabled={sapLoading}>
                      {sapLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Buscar SAP"}
                    </Button>
                  </div>
                </div>
                <div>
                  <Label>Descrição *</Label>
                  <Input value={formDesc} onChange={(e) => setFormDesc(e.target.value)} required />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label>Estoque</Label>
                    <Input value={formStock} onChange={(e) => setFormStock(e.target.value)} type="number" min={0} />
                  </div>
                  <div>
                    <Label>Custo SAP (R$)</Label>
                    <Input value={formCost} onChange={(e) => setFormCost(e.target.value)} type="number" step="0.01" min={0} />
                  </div>
                  <div>
                    <Label>Preço venda (R$)</Label>
                    <Input value={formPrice} onChange={(e) => setFormPrice(e.target.value)} type="number" step="0.01" min={0} />
                  </div>
                </div>
                <Button type="submit" className="w-full">{editando ? "Salvar" : "Cadastrar"}</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card className="shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-muted/40 text-sm">
            <tr>
              <th className="text-left p-3">PN</th>
              <th className="text-left p-3">Descrição</th>
              <th className="text-right p-3">Estoque</th>
              <th className="text-right p-3">Custo SAP</th>
              <th className="text-right p-3">Preço venda</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {paginated.map((p) => (
              <tr key={p.id} className="border-t text-sm">
                <td className="p-3 font-mono">{p.pn}</td>
                <td className="p-3">{p.description}</td>
                <td className={`p-3 text-right ${p.stock_qty === 0 ? "text-red-600" : ""}`}>{p.stock_qty}</td>
                <td className="p-3 text-right text-muted-foreground">{formatBRL(p.cost_price ?? 0)}</td>
                <td className="p-3 text-right font-medium">{formatBRL(p.unit_price)}</td>
                <td className="p-3 text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onClick={() => abrirEditar(p)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => remove(p.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">
                {q ? "Nenhuma peça encontrada." : "Nenhuma peça cadastrada ainda."}
              </td></tr>
            )}
          </tbody>
        </table>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t px-4 py-3">
            <p className="text-xs text-muted-foreground">
              {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} de {filtered.length} peças
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                disabled={safePage === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm px-2">
                {safePage} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0"
                disabled={safePage === totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
