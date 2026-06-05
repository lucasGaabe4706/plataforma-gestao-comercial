import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Header } from "@/components/Header";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import {
  BookmarkCheck, Clock, Users, MapPin, Building2,
  RefreshCw, Trash2, FileText, ChevronRight, AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";

// ─── tipos ────────────────────────────────────────────────────────────────────

type Reserva = {
  id: number;
  id_ponto: number;
  id_vendedor: number;
  vendedor_nome: string;
  empreendimento_nome: string;
  ponto_nome: string | null;
  cidade: string | null;
  uf: string | null;
  codigo_sap: string | null;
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

// ─── helpers ──────────────────────────────────────────────────────────────────

function diasRestantes(expiraEm: string | null): number {
  if (!expiraEm) return 0;
  return Math.max(0, Math.ceil((new Date(expiraEm).getTime() - Date.now()) / 86_400_000));
}

function horasRestantes(expiraEm: string | null): number {
  if (!expiraEm) return 0;
  return Math.max(0, Math.ceil((new Date(expiraEm).getTime() - Date.now()) / 3_600_000));
}

function urgenciaColor(dias: number) {
  if (dias <= 1) return "text-red-600 bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800";
  if (dias <= 3) return "text-orange-600 bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-800";
  return "text-teal-600 bg-teal-50 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800";
}

function posicaoBadge(pos: number) {
  if (pos === 1) return "bg-teal-600 text-white";
  if (pos === 2) return "bg-orange-500 text-white";
  return "bg-muted text-muted-foreground";
}

// ─── componente principal ─────────────────────────────────────────────────────

export default function ReservasEmpreendimentos() {
  const navigate = useNavigate();
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelando, setCancelando] = useState<number | null>(null);
  const [gerandoContrato, setGerandoContrato] = useState<number | null>(null);
  const [tick, setTick]   = useState(0);

  // atualiza contadores a cada minuto
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch("/api/empreendimentos/reservas");
      if (!data?.ok) throw new Error(data?.error);
      setReservas(data.reservas ?? []);
    } catch {
      toast.error("Erro ao carregar reservas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  async function excluir(r: Reserva) {
    setCancelando(r.id);
    try {
      const data = await apiFetch(
        `/api/empreendimentos/pontos/${r.id_ponto}/reservas/${r.id}`,
        { method: "DELETE" }
      );
      if (!data?.ok) throw new Error(data?.error);
      toast.success("Reserva excluída. Próximo da fila foi promovido.");
      setReservas((prev) => prev.filter((x) => x.id !== r.id));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir reserva.");
    } finally {
      setCancelando(null);
    }
  }

  async function gerarContrato(r: Reserva) {
    setGerandoContrato(r.id);
    try {
      const contratoData = JSON.stringify(r);
      const localStorageData = {
        token: localStorage.getItem("token") ?? "",
        usuario: localStorage.getItem("usuario") ?? "{}",
        theme: "light",
        contrato_data: contratoData,
      };
      const printUrl = `${window.location.origin}/empreendimentos/print-contrato`;
      const nomeEmp  = r.empreendimento_nome?.replace(/\s+/g, "-").toLowerCase() ?? "emp";
      const nomePdf  = `contrato-${nomeEmp}-${r.id}.pdf`;
      const resp = await fetch(`${import.meta.env.VITE_API_URL ?? ""}/api/pdf/gerar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: printUrl, fileName: nomePdf, localStorageData }),
      });
      if (!resp.ok) throw new Error("Erro ao gerar contrato.");
      const blob = await resp.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href; a.download = nomePdf; a.click();
      URL.revokeObjectURL(href);
      toast.success("Contrato gerado com sucesso.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao gerar contrato.");
    } finally {
      setGerandoContrato(null);
    }
  }

  const aguardando = reservas.filter((r) => r.posicao_fila === 1);
  const naFila     = reservas.filter((r) => r.posicao_fila > 1);

  // ── render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header showUser />

      <main className="flex-1 mx-auto w-full max-w-[1200px] px-4 py-8 space-y-8">

        {/* cabeçalho */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
              <BookmarkCheck className="h-6 w-6 text-teal-500" />
              Reservas de Pontos
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Acompanhe e gerencie as reservas ativas de pontos
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate("/empreendimentos")}>
              <Building2 className="h-4 w-4 mr-2" />
              Ver todos os pontos
            </Button>
            <Button variant="outline" size="sm" onClick={carregar} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
          </div>
        </div>

        {/* KPIs rápidos */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
              <BookmarkCheck className="h-3.5 w-3.5" />
              Total ativas
            </p>
            <p className="text-2xl font-semibold">{reservas.length}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-teal-500" />
              Aguardando decisão
            </p>
            <p className="text-2xl font-semibold text-teal-600">{aguardando.length}</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-orange-500" />
              Na fila
            </p>
            <p className="text-2xl font-semibold text-orange-600">{naFila.length}</p>
          </div>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-xl bg-muted animate-pulse" />
            ))}
          </div>
        ) : reservas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-20 text-center text-muted-foreground">
            <BookmarkCheck className="h-10 w-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">Nenhuma reserva ativa no momento.</p>
          </div>
        ) : (
          <div className="space-y-8">

            {/* ── Aguardando decisão (posição 1) ── */}
            {aguardando.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-teal-600 uppercase tracking-wider flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  Aguardando decisão
                  <span className="ml-1 rounded-full bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 text-xs px-2 py-0.5">
                    {aguardando.length}
                  </span>
                </h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {aguardando.map((r) => (
                    <ReservaCard
                      key={r.id}
                      reserva={r}
                      tick={tick}
                      onExcluir={excluir}
                      onGerarContrato={gerarContrato}
                      cancelando={cancelando}
                      gerandoContrato={gerandoContrato}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* ── Na fila (posição 2+) ── */}
            {naFila.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-orange-600 uppercase tracking-wider flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Na fila
                  <span className="ml-1 rounded-full bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 text-xs px-2 py-0.5">
                    {naFila.length}
                  </span>
                </h2>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {naFila.map((r) => (
                    <ReservaCard
                      key={r.id}
                      reserva={r}
                      tick={tick}
                      onExcluir={excluir}
                      onGerarContrato={gerarContrato}
                      cancelando={cancelando}
                      gerandoContrato={gerandoContrato}
                    />
                  ))}
                </div>
              </section>
            )}

          </div>
        )}
      </main>
    </div>
  );
}

// ─── ReservaCard ──────────────────────────────────────────────────────────────

function ReservaCard({
  reserva: r,
  tick,
  onExcluir,
  onGerarContrato,
  cancelando,
  gerandoContrato,
}: {
  reserva: Reserva;
  tick: number;
  onExcluir: (r: Reserva) => void;
  onGerarContrato: (r: Reserva) => void;
  cancelando: number | null;
  gerandoContrato: number | null;
}) {
  const isPrimeiro = r.posicao_fila === 1;
  const dias  = isPrimeiro ? diasRestantes(r.expira_em)  : 0;
  const horas = isPrimeiro ? horasRestantes(r.expira_em) : 0;
  void tick; // força re-render quando ticker muda

  const urgencia = isPrimeiro ? urgenciaColor(dias) : "";
  const borderClass = isPrimeiro
    ? (dias <= 1 ? "border-red-200 dark:border-red-800" : dias <= 3 ? "border-orange-200 dark:border-orange-800" : "border-teal-200 dark:border-teal-800")
    : "border-border";

  return (
    <div className={`rounded-xl border bg-card flex flex-col ${borderClass}`}>

      {/* header do card */}
      <div className="px-4 pt-4 pb-3 border-b border-border flex items-start gap-3">
        <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${posicaoBadge(r.posicao_fila)}`}>
          {r.posicao_fila}º
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm leading-tight truncate">
            {r.nome_ponto_reserva ?? r.ponto_nome ?? "—"}
          </p>
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
            <Building2 className="h-3 w-3 shrink-0" />
            {r.empreendimento_nome}
            {r.cidade && (
              <>
                <ChevronRight className="h-3 w-3 shrink-0" />
                <MapPin className="h-3 w-3 shrink-0" />
                {r.cidade}{r.uf ? ` / ${r.uf}` : ""}
              </>
            )}
          </p>
        </div>

        {/* timer — só pos 1 */}
        {isPrimeiro && r.expira_em && (
          <div className={`shrink-0 flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full border ${urgencia}`}>
            {dias <= 0 ? (
              <><AlertTriangle className="h-3 w-3" /> Expirado</>
            ) : dias === 1 ? (
              <><Clock className="h-3 w-3" /> {horas}h</>
            ) : (
              <><Clock className="h-3 w-3" /> {dias}d</>
            )}
          </div>
        )}
      </div>

      {/* corpo */}
      <div className="px-4 py-3 flex-1 space-y-1.5 text-xs">
        <InfoRow label="Vendedor"    value={r.vendedor_nome} />
        <InfoRow label="Razão social" value={r.razao_social} />
        <InfoRow label="CPF / CNPJ"  value={r.cpf_cnpj} />
        <InfoRow label="Endereço"    value={r.endereco_responsavel} />
        <InfoRow label="E-mail resp." value={r.email_responsavel} />
        {r.testemunha && (
          <InfoRow label="Testemunha"  value={`${r.testemunha}${r.cpf_testemunha ? ` · ${r.cpf_testemunha}` : ""}`} />
        )}
        {r.email_testemunha && (
          <InfoRow label="E-mail test." value={r.email_testemunha} />
        )}
        <InfoRow label="Carregador"  value={r.carregador_comprado} />
      </div>

      {/* rodapé com ações */}
      <div className="px-4 py-3 border-t border-border flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1 gap-1.5 text-muted-foreground"
          disabled
          title="Em breve"
        >
          <FileText className="h-3.5 w-3.5" />
          Gerar contrato
        </Button>
        <Button
          variant="destructive"
          size="sm"
          className="gap-1.5"
          disabled={cancelando === r.id}
          onClick={() => onExcluir(r)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {cancelando === r.id ? "..." : "Excluir"}
        </Button>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="flex gap-1.5">
      <span className="text-muted-foreground shrink-0 w-[82px]">{label}:</span>
      <span className="text-foreground truncate">{value}</span>
    </div>
  );
}
