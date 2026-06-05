import { useCallback, useEffect, useState } from "react";
import {
  Clock,
  FileText,
  Loader2,
  RotateCcw,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";

type Periodo = "7" | "30" | "90" | "365";

type PropostaLixeira = {
  id: number;
  numero_proposta: string;
  nome_cliente: string | null;
  valor_total: number;
  status: string;
  excluido_em: string;
  nome_vendedor: string | null;
  excluido_por_nome: string | null;
};

type PropostaExpirada = {
  id: number;
  numero_proposta: string;
  nome_cliente: string | null;
  valor_total: number;
  expirada_em: string;
  nome_vendedor: string | null;
  resumo_itens: string | null;
};

type OrcamentoLixeira = {
  id: number;
  numero_orcamento: string;
  nome_cliente: string | null;
  valor_total: number;
  status: string;
  excluido_em: string;
  nome_vendedor: string | null;
  excluido_por_nome: string | null;
};

type ItemSemEstoque = {
  nome_produto: string;
  necessario: number;
  disponivel: number;
};

const STATUS_LABEL: Record<string, string> = {
  em_aprovacao: "Em aprovação",
  em_negociacao: "Em negociação",
  para_faturar: "P/ Faturar",
  rejeitada_gestor: "Rejeitada",
  rejeitada_cliente: "Rejeitada",
  aprovada_cliente: "Aprovada",
  expirada: "Expirada",
  ativa: "Ativa",
  gerado: "Ativo",
  cancelado: "Cancelado",
  rejeitado: "Rejeitado",
  convertido: "Convertido",
};

function formatCurrency(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);
}

function formatDate(dt: string) {
  return new Date(dt).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function periodoParaDatas(dias: string): { de: string; ate: string } {
  const ate = new Date();
  const de = new Date(Date.now() - Number(dias) * 24 * 60 * 60 * 1000);
  return {
    de: de.toISOString().slice(0, 10),
    ate: ate.toISOString().slice(0, 10),
  };
}

export default function LixeiraComercial() {
  const [periodo, setPeriodo] = useState<Periodo>("30");

  const [propostas, setPropostas] = useState<PropostaLixeira[]>([]);
  const [expiradas, setExpiradas] = useState<PropostaExpirada[]>([]);
  const [orcamentos, setOrcamentos] = useState<OrcamentoLixeira[]>([]);
  const [carregando, setCarregando] = useState(true);

  const [restaurandoProposta, setRestaurandoProposta] = useState<number | null>(null);
  const [restaurandoOrcamento, setRestaurandoOrcamento] = useState<number | null>(null);
  const [reativando, setReativando] = useState<number | null>(null);

  const carregar = useCallback(async (dias: string) => {
    setCarregando(true);
    try {
      const { de, ate } = periodoParaDatas(dias);
      const [resP, resO, resE] = await Promise.all([
        apiFetch(`/api/propostas/lixeira?de=${de}&ate=${ate}`),
        apiFetch(`/api/orcamentos/lixeira?de=${de}&ate=${ate}`),
        apiFetch(`/api/propostas/expiradas?de=${de}&ate=${ate}`),
      ]);
      setPropostas(resP?.propostas ?? []);
      setOrcamentos(resO?.orcamentos ?? []);
      setExpiradas(resE?.propostas ?? []);
    } catch {
      toast.error("Erro ao carregar a lixeira.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { carregar(periodo); }, [carregar, periodo]);

  async function restaurarProposta(p: PropostaLixeira) {
    setRestaurandoProposta(p.id);
    try {
      const data = await apiFetch(`/api/propostas/${p.id}/restaurar`, { method: "PATCH" });
      if (!data?.ok) throw new Error(data?.error || "Erro ao restaurar.");
      toast.success(`Proposta ${p.numero_proposta} restaurada.`);
      setPropostas((prev) => prev.filter((x) => x.id !== p.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao restaurar proposta.");
    } finally {
      setRestaurandoProposta(null);
    }
  }

  async function restaurarOrcamento(o: OrcamentoLixeira) {
    setRestaurandoOrcamento(o.id);
    try {
      const data = await apiFetch(`/api/orcamentos/${o.id}/restaurar`, { method: "PATCH" });
      if (!data?.ok) throw new Error(data?.error || "Erro ao restaurar.");
      toast.success(`Orçamento ${o.numero_orcamento} restaurado.`);
      setOrcamentos((prev) => prev.filter((x) => x.id !== o.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao restaurar orçamento.");
    } finally {
      setRestaurandoOrcamento(null);
    }
  }

  async function reativarProposta(p: PropostaExpirada) {
    setReativando(p.id);
    try {
      const data = await apiFetch(`/api/propostas/${p.id}/reativar`, { method: "PATCH" });
      if (!data?.ok) {
        if (data?.itens?.length) {
          const lista = (data.itens as ItemSemEstoque[])
            .map((i) => `${i.nome_produto} (necessário: ${i.necessario}, disponível: ${i.disponivel})`)
            .join("\n");
          toast.error(`Estoque insuficiente:\n${lista}`, { duration: 8000 });
        } else {
          throw new Error(data?.error || "Erro ao reativar.");
        }
        return;
      }
      toast.success(`Proposta ${p.numero_proposta} reativada. Prazo: 15 dias.`);
      setExpiradas((prev) => prev.filter((x) => x.id !== p.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao reativar proposta.");
    } finally {
      setReativando(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Trash2 className="h-6 w-6 text-muted-foreground" />
            Lixeira Comercial
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Propostas excluídas, expiradas e orçamentos removidos. Restaure ou reative se necessário.
          </p>
        </div>

        <Select value={periodo} onValueChange={(v) => setPeriodo(v as Periodo)}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Últimos 7 dias</SelectItem>
            <SelectItem value="30">Últimos 30 dias</SelectItem>
            <SelectItem value="90">Últimos 90 dias</SelectItem>
            <SelectItem value="365">Último ano</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Propostas excluídas</p>
            <p className="text-2xl font-bold">{propostas.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Propostas expiradas</p>
            <p className="text-2xl font-bold text-orange-500">{expiradas.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Orçamentos excluídos</p>
            <p className="text-2xl font-bold">{orcamentos.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">Valor expirado</p>
            <p className="text-2xl font-bold text-orange-500">
              {formatCurrency(expiradas.reduce((s, p) => s + Number(p.valor_total), 0))}
            </p>
          </CardContent>
        </Card>
      </div>

      {carregando ? (
        <div className="flex items-center justify-center gap-2 py-20 text-muted-foreground text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando...
        </div>
      ) : (
        <Tabs defaultValue="expiradas" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="expiradas" className="gap-1.5">
              <Clock className="h-4 w-4" />
              Expiradas ({expiradas.length})
            </TabsTrigger>
            <TabsTrigger value="propostas" className="gap-1.5">
              <TrendingUp className="h-4 w-4" />
              Excluídas ({propostas.length})
            </TabsTrigger>
            <TabsTrigger value="orcamentos" className="gap-1.5">
              <FileText className="h-4 w-4" />
              Orçamentos ({orcamentos.length})
            </TabsTrigger>
          </TabsList>

          {/* ABA EXPIRADAS */}
          <TabsContent value="expiradas">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Propostas expiradas</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {expiradas.length === 0 ? (
                  <p className="py-12 text-center text-sm text-muted-foreground">
                    Nenhuma proposta expirada neste período.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Número</TableHead>
                          <TableHead>Vendedor</TableHead>
                          <TableHead>Cliente</TableHead>
                          <TableHead>Itens</TableHead>
                          <TableHead className="text-right">Valor</TableHead>
                          <TableHead>Expirou em</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {expiradas.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell className="font-medium">{p.numero_proposta}</TableCell>
                            <TableCell>{p.nome_vendedor || "—"}</TableCell>
                            <TableCell>{p.nome_cliente || "—"}</TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                              {p.resumo_itens || "—"}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatCurrency(Number(p.valor_total))}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(p.expirada_em)}
                            </TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 whitespace-nowrap"
                                disabled={reativando === p.id}
                                onClick={() => reativarProposta(p)}
                              >
                                {reativando === p.id
                                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  : <RotateCcw className="h-3.5 w-3.5" />}
                                Reativar
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA PROPOSTAS EXCLUÍDAS */}
          <TabsContent value="propostas">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Propostas na lixeira</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {propostas.length === 0 ? (
                  <p className="py-12 text-center text-sm text-muted-foreground">
                    Nenhuma proposta excluída neste período.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Número</TableHead>
                          <TableHead>Vendedor</TableHead>
                          <TableHead>Cliente</TableHead>
                          <TableHead className="text-right">Valor</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Excluído em</TableHead>
                          <TableHead>Por</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {propostas.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell className="font-medium">{p.numero_proposta}</TableCell>
                            <TableCell>{p.nome_vendedor || "—"}</TableCell>
                            <TableCell>{p.nome_cliente || "—"}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatCurrency(Number(p.valor_total))}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-xs">
                                {STATUS_LABEL[p.status] ?? p.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(p.excluido_em)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {p.excluido_por_nome || "—"}
                            </TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 whitespace-nowrap"
                                disabled={restaurandoProposta === p.id}
                                onClick={() => restaurarProposta(p)}
                              >
                                {restaurandoProposta === p.id
                                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  : <RotateCcw className="h-3.5 w-3.5" />}
                                Restaurar
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA ORÇAMENTOS EXCLUÍDOS */}
          <TabsContent value="orcamentos">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Orçamentos na lixeira</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {orcamentos.length === 0 ? (
                  <p className="py-12 text-center text-sm text-muted-foreground">
                    Nenhum orçamento excluído neste período.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Número</TableHead>
                          <TableHead>Vendedor</TableHead>
                          <TableHead>Cliente</TableHead>
                          <TableHead className="text-right">Valor</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Excluído em</TableHead>
                          <TableHead>Por</TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orcamentos.map((o) => (
                          <TableRow key={o.id}>
                            <TableCell className="font-medium">{o.numero_orcamento}</TableCell>
                            <TableCell>{o.nome_vendedor || "—"}</TableCell>
                            <TableCell>{o.nome_cliente || "—"}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatCurrency(Number(o.valor_total))}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-xs">
                                {STATUS_LABEL[o.status] ?? o.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatDate(o.excluido_em)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {o.excluido_por_nome || "—"}
                            </TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5 whitespace-nowrap"
                                disabled={restaurandoOrcamento === o.id}
                                onClick={() => restaurarOrcamento(o)}
                              >
                                {restaurandoOrcamento === o.id
                                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  : <RotateCcw className="h-3.5 w-3.5" />}
                                Restaurar
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
