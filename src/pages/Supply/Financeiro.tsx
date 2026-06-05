import { useEffect, useState, useCallback } from "react";
import apiFetch from "@/lib/apiFetch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Wallet, CalendarClock, AlertCircle, CheckCircle2, Circle } from "lucide-react";

const MESES_NOME: Record<number, string> = {
  1:"Janeiro",2:"Fevereiro",3:"Março",4:"Abril",5:"Maio",6:"Junho",
  7:"Julho",8:"Agosto",9:"Setembro",10:"Outubro",11:"Novembro",12:"Dezembro",
};

const TIPO_LABEL: Record<string, string> = {
  entrada_fornecedor: "Entrada (30%)",
  saldo_fornecedor:   "Saldo (70%)",
  nacionalizacao:     "Nacionalização",
  frete:              "Frete",
  outros:             "Outros",
};

function fmt(v?: number | null) {
  if (v == null) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(Number(v));
}

function fmtDate(d?: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("pt-BR");
}

export default function Financeiro() {
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const [eventos, setEventos] = useState<any[]>([]);
  const [loading, setLoading]   = useState(true);
  const [filtro, setFiltro] = useState<"todos" | "pendente" | "pago">("todos");
  const [toggling, setToggling] = useState<Set<number>>(new Set());

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch(`/api/supply/financeiro/${ano}`);
      setEventos(Array.isArray(data) ? data : []);
    } catch {
      setEventos([]);
    } finally {
      setLoading(false);
    }
  }, [ano]);

  useEffect(() => { carregar(); }, [carregar]);

  async function togglePago(e: any) {
    const novoStatus = e.status === "pago" ? "pendente" : "pago";
    setToggling(s => new Set(s).add(e.id));
    try {
      await apiFetch(`/api/supply/cashflow-events/${e.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: novoStatus }),
      });
      setEventos(prev => prev.map(ev => ev.id === e.id ? { ...ev, status: novoStatus } : ev));
    } catch {
      // silencioso — recarrega para mostrar estado real
      carregar();
    } finally {
      setToggling(s => { const n = new Set(s); n.delete(e.id); return n; });
    }
  }

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const filtrados = eventos.filter(e =>
    filtro === "todos" ? true : e.status === filtro
  );

  // Agrupar por mês
  const porMes: Record<number, any[]> = {};
  for (const e of filtrados) {
    const mes = new Date(e.data_prevista).getMonth() + 1;
    if (!porMes[mes]) porMes[mes] = [];
    porMes[mes].push(e);
  }
  const mesesOrdenados = Object.keys(porMes).map(Number).sort((a, b) => a - b);

  const totalPendente = eventos.filter(e => e.status === "pendente").reduce((s, e) => s + Number(e.valor_brl ?? 0), 0);
  const totalPago     = eventos.filter(e => e.status === "pago").reduce((s, e) => s + Number(e.valor_brl ?? 0), 0);
  const totalVencido  = eventos.filter(e => e.status === "pendente" && new Date(e.data_prevista) < hoje).reduce((s, e) => s + Number(e.valor_brl ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Wallet className="h-6 w-6" /> Financeiro — Pagamentos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Compromissos de pagamento das ordens de compra</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={String(ano)} onValueChange={v => setAno(Number(v))}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[anoAtual - 1, anoAtual, anoAtual + 1].map(a => (
                <SelectItem key={a} value={String(a)}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className={totalVencido > 0 ? "border-red-200" : ""}>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Vencido (pendente)</p>
            <p className={`text-2xl font-bold mt-1 ${totalVencido > 0 ? "text-red-600" : "text-muted-foreground"}`}>{fmt(totalVencido)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">A pagar (pendente)</p>
            <p className="text-2xl font-bold mt-1 text-orange-600">{fmt(totalPendente)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Pago {ano}</p>
            <p className="text-2xl font-bold mt-1 text-green-600">{fmt(totalPago)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <div className="flex border rounded-md overflow-hidden w-fit">
        {(["todos", "pendente", "pago"] as const).map(f => (
          <button
            key={f}
            className={`px-4 py-1.5 text-xs font-medium border-l first:border-l-0 transition-colors capitalize ${
              filtro === f ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"
            }`}
            onClick={() => setFiltro(f)}
          >
            {f === "todos" ? "Todos" : f === "pendente" ? "Pendente" : "Pago"}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : filtrados.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground text-sm">
            Nenhum pagamento encontrado para {ano}.
          </CardContent>
        </Card>
      ) : (
        mesesOrdenados.map(mes => {
          const itens = porMes[mes];
          const totalMes = itens.reduce((s, e) => s + Number(e.valor_brl ?? 0), 0);
          const temVencido = itens.some(e => e.status === "pendente" && new Date(e.data_prevista) < hoje);
          return (
            <Card key={mes} className={temVencido ? "border-red-200" : ""}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CalendarClock className={`h-4 w-4 ${temVencido ? "text-red-500" : ""}`} />
                    {MESES_NOME[mes]} {ano}
                    {temVencido && <Badge className="bg-red-100 text-red-700 text-xs ml-1">Com vencidos</Badge>}
                  </CardTitle>
                  <span className="text-sm font-semibold">{fmt(totalMes)}</span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-1">
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-3 px-3 py-1">
                    <span className="text-xs text-muted-foreground uppercase">Pedido</span>
                    <span className="text-xs text-muted-foreground uppercase">Tipo</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Vencimento</span>
                    <span className="text-xs text-muted-foreground uppercase text-right">Valor</span>
                    <span className="text-xs text-muted-foreground uppercase text-center">Status</span>
                  </div>
                  {itens.map(e => {
                    const vencido = e.status === "pendente" && new Date(e.data_prevista) < hoje;
                    const pago = e.status === "pago";
                    return (
                      <div
                        key={e.id}
                        className={`grid grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-3 items-center px-3 py-2 rounded-lg transition-colors ${
                          pago ? "bg-green-50 dark:bg-green-950/20" :
                          vencido ? "bg-red-50 dark:bg-red-950/20" : "hover:bg-muted/30"
                        }`}
                      >
                        <div>
                          <p className="text-sm font-medium">{e.po_referencia || `PC #${e.purchase_plan_id}`}</p>
                          <p className="text-xs text-muted-foreground">{e.po_descricao || ""}</p>
                        </div>
                        <span className="text-sm">{TIPO_LABEL[e.tipo_evento] ?? e.tipo_evento}</span>
                        <span className={`text-sm text-right font-mono ${vencido && !pago ? "text-red-600 font-semibold" : ""}`}>
                          {fmtDate(e.data_prevista)}
                        </span>
                        <span className={`text-sm text-right font-semibold ${pago ? "text-green-600" : ""}`}>
                          {fmt(e.valor_brl)}
                        </span>
                        <div className="flex justify-center">
                          <button
                            onClick={() => togglePago(e)}
                            disabled={toggling.has(e.id)}
                            title={pago ? "Clique para marcar como pendente" : "Clique para marcar como pago"}
                            className={`flex items-center gap-1.5 text-xs font-medium rounded px-2 py-0.5 transition-colors ${
                              pago
                                ? "text-green-700 hover:text-green-800"
                                : vencido
                                ? "text-red-500 hover:text-red-700"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {pago
                              ? <><CheckCircle2 className="h-4 w-4" /> Pago</>
                              : vencido
                              ? <><Circle className="h-4 w-4" /> Vencido</>
                              : <><Circle className="h-4 w-4" /> Pendente</>
                            }
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-3 items-center px-3 py-2 border-t mt-1">
                    <span className="text-sm font-semibold col-span-3 text-right">Total {MESES_NOME[mes]}</span>
                    <span className="text-sm font-bold text-right">{fmt(totalMes)}</span>
                    <span />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
