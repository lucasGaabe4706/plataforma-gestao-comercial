import { useEffect, useState, useCallback } from "react";
import apiFetch from "@/lib/apiFetch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Target, RefreshCw, Save, X } from "lucide-react";
import { toast } from "sonner";

const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function fmt(v?: number | null) {
  if (v == null) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Number(v));
}

function pct(parcial: number, total: number) {
  if (!total) return "—";
  return `${((parcial / total) * 100).toFixed(1)}%`;
}

export default function Vendas() {
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const [meta, setMeta] = useState<any>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Total planejado no mix (todos os meses do ano)
  const [totalPlanejadoAno, setTotalPlanejadoAno] = useState(0);

  // Seção mix de produtos
  const mesAtual = new Date().getMonth() + 1;
  const [mesSelecionado, setMesSelecionado] = useState(new Date().getMonth() + 1);
  const [disponiveis, setDisponiveis] = useState<any[]>([]);
  const [loadingMix, setLoadingMix] = useState(false);
  const [qtds, setQtds] = useState<Record<string, number>>({});
  const [dirty, setDirty] = useState(false);
  const [salvandoMix, setSalvandoMix] = useState(false);
  const [estoqueStatus, setEstoqueStatus] = useState<any>(null);
  const [sincronizando, setSincronizando] = useState(false);
  const [realizado, setRealizado] = useState<any>(null);
  const [loadingRealizado, setLoadingRealizado] = useState(false);
  const [abaMix, setAbaMix] = useState<"planejamento" | "realizado">("planejamento");

  const ehMesPassado = ano < new Date().getFullYear() || (ano === new Date().getFullYear() && mesSelecionado < mesAtual);

  const carregarMeta = useCallback(async () => {
    setLoadingMeta(true);
    try {
      const [metaData, totalData] = await Promise.allSettled([
        apiFetch(`/api/supply/metas/${ano}`),
        apiFetch(`/api/supply/total-planejado/${ano}`),
      ]);
      if (metaData.status === "fulfilled") setMeta(metaData.value);
      if (totalData.status === "fulfilled") setTotalPlanejadoAno(Number(totalData.value?.total_planejado ?? 0));
    } catch {
      toast.error("Erro ao carregar meta");
    } finally {
      setLoadingMeta(false);
    }
  }, [ano]);

  const carregarMix = useCallback(async () => {
    setLoadingMix(true);
    try {
      const [disp, status] = await Promise.all([
        apiFetch(`/api/supply/plano-vendas/${ano}/${mesSelecionado}/disponiveis`),
        apiFetch(`/api/supply/estoque/status`),
      ]);
      setDisponiveis(disp);
      setEstoqueStatus(status);
      const init: Record<string, number> = {};
      for (const d of disp) init[d.part_number] = Number(d.quantidade_planejada ?? 0);
      setQtds(init);
      setDirty(false);
    } catch {
      toast.error("Erro ao carregar mix de produtos");
    } finally {
      setLoadingMix(false);
    }
  }, [ano, mesSelecionado]);

  async function sincronizarEstoque() {
    setSincronizando(true);
    try {
      const result = await apiFetch("/api/supply/estoque/sync", { method: "POST" });
      toast.success(`Estoque sincronizado: ${result.inseridos} registros atualizados`);
      await carregarMix();
    } catch {
      toast.error("Erro ao sincronizar estoque com SAP");
    } finally {
      setSincronizando(false);
    }
  }

  const carregarRealizado = useCallback(async () => {
    setLoadingRealizado(true);
    try {
      const data = await apiFetch(`/api/supply/plano-vendas/${ano}/${mesSelecionado}/realizado`);
      setRealizado(data);
    } catch {
      setRealizado(null);
    } finally {
      setLoadingRealizado(false);
    }
  }, [ano, mesSelecionado]);

  useEffect(() => { carregarMeta(); }, [carregarMeta]);
  useEffect(() => {
    carregarMix();
    carregarRealizado();
    setAbaMix("planejamento");
  }, [carregarMix, carregarRealizado]);

  async function salvarMix() {
    setSalvandoMix(true);
    try {
      await apiFetch(`/api/supply/plano-vendas/${ano}/${mesSelecionado}/bulk`, {
        method: "PUT",
        body: JSON.stringify({
          itens: Object.entries(qtds)
            .filter(([, q]) => q > 0)
            .map(([part_number, quantidade]) => ({ part_number, quantidade })),
        }),
      });
      setDirty(false);
      await carregarMix();
      // Atualiza total planejado após salvar
      apiFetch(`/api/supply/total-planejado/${ano}`)
        .then(d => setTotalPlanejadoAno(Number(d?.total_planejado ?? 0)))
        .catch(() => {});
      toast.success("Mix salvo");
    } catch {
      toast.error("Erro ao salvar mix");
    } finally {
      setSalvandoMix(false);
    }
  }

  const totalMix = disponiveis.reduce(
    (s, d) => s + (qtds[d.part_number] ?? 0) * Number(d.preco_unitario ?? 0),
    0
  );

  const diasRestantes = disponiveis[0]?.dias_restantes_mes ?? 30;
  const metaAnual      = Number(meta?.meta_anual ?? 0);
  const faturadoReal   = Number(meta?.faturado_real ?? 0);
  const falta          = Math.max(0, metaAnual - faturadoReal);

  // Total planejado em tempo real:
  // servidor (todos os meses) − total salvo do mês atual + total digitado agora
  const savedCurrentMes = disponiveis.reduce(
    (s, d) => s + Number(d.quantidade_planejada ?? 0) * Number(d.preco_unitario ?? 0), 0
  );
  const totalPlanejadoAnoLive = totalPlanejadoAno - savedCurrentMes + totalMix;
  const faltaPlanejar  = Math.max(0, falta - totalPlanejadoAnoLive);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Plano de Vendas</h1>
          <p className="text-sm text-muted-foreground mt-1">Meta anual, alocação mensal e mix de produtos</p>
        </div>
        <Select value={String(ano)} onValueChange={(v) => setAno(Number(v))}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[anoAtual - 1, anoAtual, anoAtual + 1].map((a) => (
              <SelectItem key={a} value={String(a)}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loadingMeta ? (
        <p className="text-muted-foreground text-sm">Carregando...</p>
      ) : (
        <>
          {/* ── Meta Anual + Progresso do Plano ── */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Target className="h-4 w-4" /> Meta Anual {ano}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Meta</p>
                  <p className="text-2xl font-bold">{fmt(metaAnual)}</p>
                  <p className="text-xs text-muted-foreground">definida pelo comitê</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Faturado Real</p>
                  <p className="text-2xl font-bold text-green-600">{fmt(faturadoReal)}</p>
                  <p className="text-xs text-muted-foreground">{pct(faturadoReal, metaAnual)} da meta</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Falta</p>
                  <p className="text-2xl font-bold text-orange-500">{fmt(falta)}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Planejado</p>
                  <p className={`text-2xl font-bold ${totalPlanejadoAnoLive > 0 ? "text-blue-600" : "text-muted-foreground"}`}>{totalPlanejadoAnoLive > 0 ? fmt(totalPlanejadoAnoLive) : "—"}</p>
                  {falta > 0 && totalPlanejadoAnoLive > 0 && <p className="text-xs text-muted-foreground">{pct(totalPlanejadoAnoLive, falta)} da falta</p>}
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Falta Planejar</p>
                  <p className={`text-2xl font-bold ${faltaPlanejar <= 0 && totalPlanejadoAnoLive > 0 ? "text-green-600" : "text-orange-500"}`}>
                    {faltaPlanejar <= 0 && totalPlanejadoAnoLive > 0 ? "✓ Coberto" : fmt(faltaPlanejar)}
                  </p>
                  {falta > 0 && (
                    <div className="h-1.5 rounded bg-muted overflow-hidden mt-1">
                      <div className={`h-full rounded transition-all ${faltaPlanejar <= 0 ? "bg-green-500" : "bg-blue-500"}`} style={{ width: `${Math.min((totalPlanejadoAno / falta) * 100, 100)}%` }} />
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ── Mix de Produtos ── */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2 flex-wrap gap-2">
              <div className="flex items-center gap-3 flex-wrap">
                <CardTitle className="text-base">Mix de Produtos</CardTitle>
                <Select value={String(mesSelecionado)} onValueChange={(v) => setMesSelecionado(Number(v))}>
                  <SelectTrigger className="w-24 h-7 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MESES.map((m, i) => (
                      <SelectItem key={i + 1} value={String(i + 1)}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {/* Abas Planejamento / Realizado */}
                <div className="flex border rounded-md overflow-hidden">
                  <button
                    className={`px-3 py-1 text-xs font-medium transition-colors ${abaMix === "planejamento" ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"}`}
                    onClick={() => setAbaMix("planejamento")}
                  >
                    Planejamento
                  </button>
                  <button
                    className={`px-3 py-1 text-xs font-medium border-l transition-colors ${abaMix === "realizado" ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"}`}
                    onClick={() => setAbaMix("realizado")}
                  >
                    Realizado
                  </button>
                </div>
                {totalMix > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Este mês: <span className="font-semibold text-foreground">{fmt(totalMix)}</span></span>
                  </div>
                )}
              </div>
              {!ehMesPassado && <div className="flex items-center gap-2">
                {/* Status do último sync */}
                {estoqueStatus && (
                  <span className="text-xs text-muted-foreground">
                    {estoqueStatus.ultimo_sync
                      ? `Estoque: ${new Date(estoqueStatus.ultimo_sync).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
                      : "Estoque não sincronizado"}
                  </span>
                )}
                <Button size="sm" variant="outline" onClick={sincronizarEstoque} disabled={sincronizando || dirty}>
                  <RefreshCw className={`h-3.5 w-3.5 mr-1 ${sincronizando ? "animate-spin" : ""}`} />
                  {sincronizando ? "Sincronizando…" : "Sync SAP"}
                </Button>
                {dirty && (
                  <>
                    <Button size="sm" variant="ghost" onClick={carregarMix} disabled={salvandoMix}>
                      <X className="h-4 w-4 mr-1" /> Cancelar
                    </Button>
                    <Button size="sm" onClick={salvarMix} disabled={salvandoMix}>
                      <Save className="h-4 w-4 mr-1" />{salvandoMix ? "Salvando…" : "Salvar"}
                    </Button>
                  </>
                )}
              </div>}
            </CardHeader>
            <CardContent>
              {/* ── Aba Realizado ── */}
              {abaMix === "realizado" ? (
                loadingRealizado ? (
                  <p className="text-sm text-muted-foreground py-4">Carregando...</p>
                ) : (() => {
                  const realizadoMap = new Map(
                    (realizado?.itens ?? []).map((i: any) => [i.part_number, i])
                  );
                  // União de produtos: planejados + vendidos
                  const partsSet = new Set<string>([
                    ...disponiveis.filter(d => (d.quantidade_planejada ?? 0) > 0).map(d => d.part_number),
                    ...(realizado?.itens ?? []).map((i: any) => i.part_number),
                  ]);
                  const linhas = [...partsSet].map(pn => {
                    const d = disponiveis.find(x => x.part_number === pn);
                    const r = realizadoMap.get(pn);
                    return {
                      part_number: pn,
                      descricao: d?.descricao_latam || r?.descricao_latam || pn,
                      qtd_planejada: d?.quantidade_planejada ?? 0,
                      qtd_vendida: r?.quantidade_vendida ?? 0,
                      receita: r?.receita_total ?? 0,
                    };
                  }).sort((a, b) => b.receita - a.receita);

                  if (linhas.length === 0) return (
                    <p className="text-sm text-muted-foreground text-center py-6">Sem dados para {MESES[mesSelecionado - 1]}/{ano}.</p>
                  );

                  const totalRealizado = linhas.reduce((s, l) => s + l.receita, 0);
                  return (
                    <div className="space-y-1">
                      <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-3 px-3 py-1">
                        <span className="text-xs text-muted-foreground uppercase">Produto</span>
                        <span className="text-xs text-muted-foreground uppercase text-right">Planejado</span>
                        <span className="text-xs text-muted-foreground uppercase text-right">Vendido</span>
                        <span className="text-xs text-muted-foreground uppercase text-right">Receita</span>
                      </div>
                      {linhas.map((l) => {
                        const atingiu = l.qtd_planejada > 0 && l.qtd_vendida >= l.qtd_planejada;
                        const abaixo  = l.qtd_planejada > 0 && l.qtd_vendida < l.qtd_planejada;
                        return (
                          <div
                            key={l.part_number}
                            className={`grid grid-cols-[2fr_1fr_1fr_1fr] gap-3 items-center px-3 py-2 rounded-lg ${atingiu ? "bg-green-50 dark:bg-green-950/20" : "hover:bg-muted/30"}`}
                          >
                            <div>
                              <p className="text-sm font-medium leading-tight">{l.descricao}</p>
                              <span className="text-xs font-mono text-muted-foreground">{l.part_number}</span>
                            </div>
                            <span className="text-sm text-right font-mono text-muted-foreground">
                              {l.qtd_planejada > 0 ? l.qtd_planejada.toLocaleString("pt-BR") : <span>—</span>}
                            </span>
                            <span className={`text-sm text-right font-mono font-semibold ${atingiu ? "text-green-600" : abaixo ? "text-orange-500" : ""}`}>
                              {l.qtd_vendida > 0 ? l.qtd_vendida.toLocaleString("pt-BR") : <span className="text-muted-foreground">—</span>}
                            </span>
                            <span className={`text-sm text-right font-semibold ${atingiu ? "text-green-600" : ""}`}>
                              {l.receita > 0 ? fmt(l.receita) : <span className="text-muted-foreground">—</span>}
                            </span>
                          </div>
                        );
                      })}
                      <div className="border-t mt-2 pt-3 px-3 flex items-center justify-between">
                        <span className="text-sm font-semibold">Total Realizado {MESES[mesSelecionado - 1]}/{ano}</span>
                        <span className="text-base font-bold text-green-600">{fmt(totalRealizado)}</span>
                      </div>
                    </div>
                  );
                })()
              ) : /* ── Aba Planejamento ── */
              ehMesPassado ? (
                /* Mês passado — leitura */
                loadingMix ? (
                  <p className="text-sm text-muted-foreground py-4">Carregando...</p>
                ) : (() => {
                  const planejados = disponiveis.filter(d => (d.quantidade_planejada ?? 0) > 0);
                  if (planejados.length === 0) return (
                    <p className="text-sm text-muted-foreground text-center py-6">Nenhum produto planejado para {MESES[mesSelecionado - 1]}/{ano}.</p>
                  );
                  const totalPlano = planejados.reduce((s, d) => s + (d.quantidade_planejada ?? 0) * Number(d.preco_unitario ?? 0), 0);
                  return (
                    <div className="space-y-1">
                      <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-3 px-3 py-1">
                        <span className="text-xs text-muted-foreground uppercase">Produto</span>
                        <span className="text-xs text-muted-foreground uppercase text-right">Qtd Planejada</span>
                        <span className="text-xs text-muted-foreground uppercase text-right">Preço</span>
                        <span className="text-xs text-muted-foreground uppercase text-right">Total</span>
                      </div>
                      {planejados.map(d => (
                        <div key={d.part_number} className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-3 items-center px-3 py-2 rounded-lg hover:bg-muted/30">
                          <div>
                            <p className="text-sm font-medium leading-tight">{d.descricao_latam || d.descricao_apac || d.part_number}</p>
                            <span className="text-xs font-mono text-muted-foreground">{d.part_number}</span>
                          </div>
                          <span className="text-sm text-right font-mono">{Number(d.quantidade_planejada).toLocaleString("pt-BR")}</span>
                          <span className="text-sm text-right">{fmt(d.preco_unitario)}</span>
                          <span className="text-sm text-right font-semibold">{fmt((d.quantidade_planejada ?? 0) * Number(d.preco_unitario ?? 0))}</span>
                        </div>
                      ))}
                      <div className="border-t mt-2 pt-3 px-3 flex items-center justify-between">
                        <span className="text-sm font-semibold">Total Planejado {MESES[mesSelecionado - 1]}/{ano}</span>
                        <span className="text-base font-bold">{fmt(totalPlano)}</span>
                      </div>
                    </div>
                  );
                })()
              ) : loadingMix ? (
                <p className="text-sm text-muted-foreground">Carregando...</p>
              ) : disponiveis.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">Nenhum produto parametrizado.</p>
              ) : (
                <div className="space-y-1">
                  {/* Cabeçalho */}
                  <div className="grid grid-cols-[2fr_0.8fr_0.6fr_0.8fr_0.8fr_1fr_0.8fr_1fr] gap-2 px-3 py-1">
                    <span className="text-xs text-muted-foreground uppercase">Produto</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Armazém</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Colchão</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Nacionalizado</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">P/ Nac.</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Preço venda</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Qtd plano</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Total</span>
                  </div>

                  {disponiveis.map((d) => {
                    const qtd = qtds[d.part_number] ?? 0;
                    const bloqueado = !!d.motivo_bloqueio;
                    const totalLinha = qtd * Number(d.preco_unitario ?? 0);
                    return (
                      <div
                        key={d.part_number}
                        className={`grid grid-cols-[2fr_0.8fr_0.6fr_0.8fr_0.8fr_1fr_0.8fr_1fr] gap-2 items-center px-3 py-2 rounded-lg ${!d.tem_config || bloqueado ? "opacity-50" : "hover:bg-muted/30"}`}
                      >
                        {/* Produto */}
                        <div>
                          <p className="text-sm font-medium leading-tight">
                            {d.descricao_latam || d.descricao_apac || d.part_number}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-xs font-mono text-muted-foreground">{d.part_number}</span>
                            {d.qtd_armazem > 0 && (
                              <Badge variant="outline" className="text-xs px-1 h-4 font-normal">Armazém</Badge>
                            )}
                            {d.sem_estoque && (
                              <Badge variant="outline" className="text-xs px-1 h-4 font-normal text-muted-foreground">
                                Sem estoque
                              </Badge>
                            )}
                            {!d.tem_config && (
                              <Badge variant="outline" className="text-xs px-1 h-4 font-normal text-red-500 border-red-300">
                                Sem config
                              </Badge>
                            )}
                          </div>
                        </div>

                        {/* Armazém disponível = SAP − colchão − outros meses − qtd deste mês */}
                        {(() => {
                          const disp = Math.max(0, d.qtd_armazem - d.estoque_seguranca - (d.planejado_outros_meses ?? 0) - qtd);
                          return (
                            <span className={`text-sm text-right font-mono ${disp === 0 && d.qtd_armazem > 0 ? "text-orange-500" : ""}`}>
                              {disp.toLocaleString("pt-BR")}
                            </span>
                          );
                        })()}

                        {/* Colchão */}
                        <span className="text-sm text-right font-mono text-muted-foreground">
                          {Number(d.estoque_seguranca).toLocaleString("pt-BR")}
                        </span>

                        {/* Nacionalizado */}
                        <div className="text-right">
                          <span className={`text-sm font-mono ${d.porto_seco_bloqueado && Number(d.qtd_porto_nacional ?? 0) > 0 ? "text-orange-400" : ""}`}>
                            {Number(d.qtd_porto_nacional ?? 0).toLocaleString("pt-BR")}
                          </span>
                          {d.porto_seco_bloqueado && Number(d.qtd_porto_nacional ?? 0) > 0 && (
                            <p className="text-xs text-orange-500 leading-tight">&lt;10d</p>
                          )}
                        </div>

                        {/* Para Nacionalizar */}
                        <div className="text-right">
                          <span className={`text-sm font-mono ${d.porto_seco_bloqueado && Number(d.qtd_porto_pendente ?? 0) > 0 ? "text-orange-400" : ""}`}>
                            {Number(d.qtd_porto_pendente ?? 0).toLocaleString("pt-BR")}
                          </span>
                          {d.porto_seco_bloqueado && Number(d.qtd_porto_pendente ?? 0) > 0 && (
                            <p className="text-xs text-orange-500 leading-tight">&lt;10d</p>
                          )}
                        </div>

                        {/* Preço venda */}
                        <span className="text-sm text-right">{fmt(d.preco_unitario)}</span>

                        {/* Qtd planejada */}
                        {!d.tem_config ? (
                          <p className="text-xs text-muted-foreground text-right">Sem config</p>
                        ) : bloqueado ? (
                          <p className="text-xs text-muted-foreground text-right">
                            {d.motivo_bloqueio === "sem_estoque" ? "90+ dias" : "< 10 dias"}
                          </p>
                        ) : (() => {
                          // Teto = estoque físico menos o que já está comprometido em outros meses
                          const outrosMeses   = Number(d.planejado_outros_meses ?? 0);
                          const dispArmazem   = Math.max(0, d.qtd_armazem - d.estoque_seguranca - outrosMeses);
                          const dispNacional  = Number(d.qtd_porto_nacional ?? 0);
                          const dispPNac      = Number(d.qtd_porto_pendente ?? 0);
                          const totalFisico   = dispArmazem + dispNacional + dispPNac;

                          // Mês é D+90+ → permite planejar qualquer quantidade (vai p/ Pack Comprar)
                          const hoje90 = new Date();
                          hoje90.setHours(0, 0, 0, 0); // normaliza para meia-noite
                          hoje90.setDate(hoje90.getDate() + 90);
                          const primeiroDiaMes = new Date(ano, mesSelecionado - 1, 1);
                          const mesEhD90Plus = primeiroDiaMes >= hoje90;
                          const ilimitado = !d.motivo_bloqueio && (d.sem_estoque || mesEhD90Plus);
                          const podePlanejar = ilimitado || totalFisico > 0;

                          if (!podePlanejar) {
                            return <p className="text-xs text-muted-foreground text-right">—</p>;
                          }
                          return (
                            <div>
                              <Input
                                type="number"
                                min={0}
                                max={!ilimitado ? totalFisico : undefined}
                                value={qtd === 0 ? "" : qtd}
                                onChange={(e) => {
                                  const v = parseInt(e.target.value, 10) || 0;
                                  const capped = !ilimitado ? Math.min(v, totalFisico) : v;
                                  setQtds((prev) => ({ ...prev, [d.part_number]: capped }));
                                  setDirty(true);
                                }}
                                placeholder="0"
                                className="h-7 text-xs text-right px-2"
                              />
                              {!ilimitado && qtd > 0 && qtd > dispArmazem + dispNacional && (
                                diasRestantes < 10
                                  ? <p className="text-xs text-red-500 leading-tight mt-0.5">⚠ &lt;10 dias p/ fim do mês</p>
                                  : <p className="text-xs text-orange-500 leading-tight mt-0.5">⚠ Precisa nac.</p>
                              )}
                            </div>
                          );
                        })()}

                        {/* Total linha */}
                        <span className={`text-sm text-right font-semibold ${totalLinha > 0 ? "" : "text-muted-foreground"}`}>
                          {totalLinha > 0 ? fmt(totalLinha) : "—"}
                        </span>
                      </div>
                    );
                  })}

                  {/* Rodapé: total vs meta do mês */}
                  <div className="border-t mt-2 pt-3 px-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">Total {MESES[mesSelecionado - 1]}/{ano}</span>
                      <span className="text-base font-bold">{fmt(totalMix)}</span>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
