import { useEffect, useState, useCallback } from "react";
import apiFetch from "@/lib/apiFetch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Save, X, Warehouse } from "lucide-react";
import { toast } from "sonner";

function fmtDt(s?: string | null) {
  if (!s) return null;
  return new Date(s).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

function qty(n: number) {
  return n.toLocaleString("pt-BR");
}

type Produto = {
  part_number: string;
  descricao_latam: string | null;
  descricao_apac: string | null;
  qtd_armazem_sap: number;
  qtd_porto_seco_sap: number;
  qtd_porto_pendente_sap: number;
  qtd_armazem_manual: number | null;
  qtd_armazem: number;
  tem_override_armazem: boolean;
  alterado_por: string | null;
  alterado_em: string | null;
  ultimo_sync_sap: string | null;
};

export default function Estoque() {
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [loading, setLoading] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  // editando: part_number → { valor: string, usaSap: boolean }
  const [editando, setEditando] = useState<Record<string, { valor: string; usaSap: boolean }>>({});
  const [salvando, setSalvando] = useState<Set<string>>(new Set());

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      setProdutos(await apiFetch("/api/supply/estoque"));
    } catch {
      toast.error("Erro ao carregar estoque");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  function abrirEdicao(p: Produto) {
    setEditando((prev) => ({
      ...prev,
      [p.part_number]: {
        valor:  p.tem_override_armazem ? String(p.qtd_armazem_manual ?? "") : "",
        usaSap: !p.tem_override_armazem,
      },
    }));
  }

  function cancelar(pn: string) {
    setEditando((prev) => { const n = { ...prev }; delete n[pn]; return n; });
  }

  async function salvar(pn: string) {
    const ed = editando[pn];
    if (!ed) return;
    setSalvando((s) => new Set(s).add(pn));
    try {
      await apiFetch(`/api/supply/estoque/${encodeURIComponent(pn)}`, {
        method: "PUT",
        body: JSON.stringify({
          qtd_armazem: ed.usaSap ? null : (parseInt(ed.valor, 10) || 0),
        }),
      });
      cancelar(pn);
      await carregar();
      toast.success("Armazém atualizado");
    } catch {
      toast.error("Erro ao salvar");
    } finally {
      setSalvando((s) => { const n = new Set(s); n.delete(pn); return n; });
    }
  }

  async function sincronizar() {
    setSincronizando(true);
    try {
      const r = await apiFetch("/api/supply/estoque/sync", { method: "POST" });
      toast.success(`SAP sincronizado: ${r.inseridos} registros`);
      await carregar();
    } catch {
      toast.error("Erro ao sincronizar com SAP");
    } finally {
      setSincronizando(false);
    }
  }

  const ultimoSync = produtos.find((p) => p.ultimo_sync_sap)?.ultimo_sync_sap;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Estoque</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Armazém (IconeLog) e porto seco (02_EADI) — base SAP
          </p>
        </div>
        <div className="flex items-center gap-3">
          {ultimoSync && (
            <span className="text-xs text-muted-foreground">SAP: {fmtDt(ultimoSync)}</span>
          )}
          <Button size="sm" variant="outline" onClick={sincronizar} disabled={sincronizando}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${sincronizando ? "animate-spin" : ""}`} />
            {sincronizando ? "Sincronizando…" : "Sync SAP"}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Warehouse className="h-4 w-4" /> Posição de Estoque
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Carregando...</p>
          ) : (
            <div className="space-y-1">
              {/* Cabeçalho */}
              <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1.4fr_auto] gap-2 px-3 py-1.5">
                <span className="text-xs text-muted-foreground uppercase">Produto</span>
                <span className="text-xs text-muted-foreground uppercase text-right">Armazém</span>
                <span className="text-xs text-muted-foreground uppercase text-right">Nacionalizado</span>
                <span className="text-xs text-muted-foreground uppercase text-right">Para Nacionalizar</span>
                <span className="text-xs text-muted-foreground uppercase">Última edição</span>
                <span />
              </div>

              {produtos.map((p) => {
                const ed = editando[p.part_number];
                const isSaving = salvando.has(p.part_number);

                return (
                  <div
                    key={p.part_number}
                    className={`grid grid-cols-[2fr_1fr_1fr_1fr_1.4fr_auto] gap-2 items-center px-3 py-2 rounded-lg ${ed ? "bg-muted/40" : "hover:bg-muted/20"}`}
                  >
                    {/* Produto */}
                    <div>
                      <p className="text-sm font-medium leading-tight">
                        {p.descricao_latam || p.descricao_apac || p.part_number}
                      </p>
                      <span className="text-xs font-mono text-muted-foreground">{p.part_number}</span>
                    </div>

                    {/* Armazém (SAP ou override manual) */}
                    {ed ? (
                      <div className="flex items-center justify-end gap-1">
                        {ed.usaSap ? (
                          <>
                            <span className="text-xs text-muted-foreground font-mono">{p.qtd_armazem_sap.toLocaleString("pt-BR")}</span>
                            <Badge variant="outline" className="text-xs h-5 px-1 font-normal">SAP</Badge>
                            <button
                              className="text-xs text-muted-foreground underline"
                              onClick={() => setEditando((prev) => ({
                                ...prev,
                                [p.part_number]: { ...prev[p.part_number], usaSap: false, valor: String(p.qtd_armazem_sap) },
                              }))}
                            >
                              editar
                            </button>
                          </>
                        ) : (
                          <>
                            <Input
                              type="number" min={0}
                              value={ed.valor}
                              onChange={(e) => setEditando((prev) => ({ ...prev, [p.part_number]: { ...prev[p.part_number], valor: e.target.value } }))}
                              className="h-6 w-20 text-xs text-right px-1"
                            />
                            <button
                              className="text-xs text-muted-foreground underline"
                              onClick={() => setEditando((prev) => ({ ...prev, [p.part_number]: { ...prev[p.part_number], usaSap: true, valor: "" } }))}
                            >
                              SAP
                            </button>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="text-right">
                        <span className="text-sm font-mono">{qty(p.qtd_armazem)}</span>
                        {p.tem_override_armazem && (
                          <Badge variant="outline" className="ml-1 text-xs h-4 px-1 font-normal text-blue-600 border-blue-300">manual</Badge>
                        )}
                      </div>
                    )}

                    {/* Porto Seco Nacional — SAP (OnHand 02_EADI) */}
                    <span className="text-sm text-right font-mono">{qty(p.qtd_porto_seco_sap)}</span>

                    {/* Porto Seco P/ Nacional — SAP (OnOrder - OnHand 02_EADI) */}
                    <span className="text-sm text-right font-mono">{qty(p.qtd_porto_pendente_sap)}</span>

                    {/* Última edição (só armazém override) */}
                    <div className="text-xs text-muted-foreground leading-tight">
                      {p.alterado_por && (
                        <>
                          <p className="truncate max-w-[160px]">{p.alterado_por}</p>
                          <p>{fmtDt(p.alterado_em)}</p>
                        </>
                      )}
                    </div>

                    {/* Ações */}
                    <div className="flex items-center gap-1">
                      {ed ? (
                        <>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => salvar(p.part_number)} disabled={isSaving}>
                            <Save className="h-3.5 w-3.5 text-green-600" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => cancelar(p.part_number)} disabled={isSaving}>
                            <X className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="ghost" className="h-7 text-xs px-2" onClick={() => abrirEdicao(p)}>
                          Editar
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
