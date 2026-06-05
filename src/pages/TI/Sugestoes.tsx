import { useEffect, useMemo, useState } from "react";
import apiFetch from "@/lib/apiFetch";
import { useChat } from "@/contexts/ChatContext";
import {
  Bug,
  Lightbulb,
  HelpCircle,
  Link2,
  ImageIcon,
  X,
} from "lucide-react";

type Sugestao = {
  id_sugestao: number;
  tipo: "melhoria" | "bug" | "duvida" | "outro";
  titulo: string;
  descricao: string;
  status:
    | "nova"
    | "em_analise"
    | "em_desenvolvimento"
    | "resolvida"
    | "recusada";
  prioridade: "baixa" | "media" | "alta";
  criada_em: string;
  atualizada_em: string;
  id_user: number;
  nome_usuario: string;
  email_usuario: string;
  total_anexos: number;
};

type SugestaoAnexo = {
  id_anexo: number;
  caminho_arquivo: string;
  nome_original: string;
  mime_type: string;
  tamanho_bytes: number;
  criado_em: string;
};

type SugestaoDetalhe = Sugestao & {
  anexos?: SugestaoAnexo[];
};

type FiltroStatus = Sugestao["status"] | "pendentes";

const tipoLabel: Record<Sugestao["tipo"], string> = {
  melhoria: "Melhoria",
  bug: "Bug",
  duvida: "Dúvida",
  outro: "Outro",
};

const statusLabel: Record<Sugestao["status"], string> = {
  nova: "Nova",
  em_analise: "Em análise",
  em_desenvolvimento: "Em desenvolvimento",
  resolvida: "Resolvida",
  recusada: "Recusada",
};

const prioridadeLabel: Record<Sugestao["prioridade"], string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
};

const filtroTitulo: Record<FiltroStatus, string> = {
  pendentes: "Solicitações pendentes",
  nova: "Sugestões novas",
  em_analise: "Sugestões em análise",
  em_desenvolvimento: "Sugestões em desenvolvimento",
  resolvida: "Sugestões resolvidas",
  recusada: "Sugestões recusadas",
};

export default function Sugestoes() {
  const { abrirChat } = useChat();
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>("pendentes");

  const [sugestaoSelecionada, setSugestaoSelecionada] =
    useState<SugestaoDetalhe | null>(null);
  const [detalheAberto, setDetalheAberto] = useState(false);
  const [loadingDetalhe, setLoadingDetalhe] = useState(false);
  const [salvandoGestao, setSalvandoGestao] = useState(false);

  const carregarSugestoes = async () => {
    try {
      setCarregando(true);
      setErro("");

      const data = await apiFetch("/api/sugestoes");
      setSugestoes(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Erro ao carregar sugestões:", error);
      setErro("Não foi possível carregar as sugestões.");
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarSugestoes();
  }, []);

  const resumo = useMemo(() => {
    return {
      novas: sugestoes.filter((s) => s.status === "nova").length,
      analise: sugestoes.filter((s) => s.status === "em_analise").length,
      desenvolvimento: sugestoes.filter(
        (s) => s.status === "em_desenvolvimento"
      ).length,
      resolvidas: sugestoes.filter((s) => s.status === "resolvida").length,
    };
  }, [sugestoes]);

  const sugestoesExibidas = useMemo(() => {
    if (filtroStatus === "pendentes") {
      return sugestoes.filter((s) => s.status !== "resolvida");
    }

    return sugestoes.filter((s) => s.status === filtroStatus);
  }, [filtroStatus, sugestoes]);

  const getTipoIcon = (tipo: Sugestao["tipo"]) => {
    if (tipo === "bug") return <Bug className="h-4 w-4" />;
    if (tipo === "melhoria") return <Lightbulb className="h-4 w-4" />;
    if (tipo === "duvida") return <HelpCircle className="h-4 w-4" />;
    return <MessageSquare className="h-4 w-4" />;
  };

  const abrirDetalhe = async (id: number) => {
    try {
      setLoadingDetalhe(true);
      setDetalheAberto(true);
      setSugestaoSelecionada(null);

      const data = await apiFetch(`/api/sugestoes/${id}`);
      setSugestaoSelecionada(data as SugestaoDetalhe);
    } catch (error) {
      console.error("Erro ao carregar detalhe:", error);
      alert("Não foi possível carregar os detalhes da sugestão.");
    } finally {
      setLoadingDetalhe(false);
    }
  };

  const fecharDetalhe = () => {
    setDetalheAberto(false);
    setSugestaoSelecionada(null);
  };

  const atualizarGestaoSugestao = async (
    payload: Partial<Pick<Sugestao, "status" | "prioridade">>
  ) => {
    if (!sugestaoSelecionada) return;

    try {
      setSalvandoGestao(true);

      await apiFetch(
        `/api/sugestoes/${sugestaoSelecionada.id_sugestao}/status`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );

      setSugestaoSelecionada((prev) =>
        prev ? { ...prev, ...payload } : prev
      );

      await carregarSugestoes();
    } catch (error) {
      console.error("Erro ao atualizar sugestão:", error);
      alert("Não foi possível atualizar a sugestão.");
    } finally {
      setSalvandoGestao(false);
    }
  };

  const mensagemVazia =
    filtroStatus === "pendentes"
      ? "Nenhuma solicitação pendente no momento."
      : `Nenhuma sugestão com status "${filtroTitulo[
          filtroStatus
        ].toLowerCase()}".`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Área de Sugestões</h1>
        <p className="text-sm text-muted-foreground">
          Acompanhe sugestões, bugs e dúvidas enviadas pelos usuários do Hub.
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-4">
        <button
          type="button"
          onClick={() => setFiltroStatus("nova")}
          className="text-left"
        >
          <ResumoCard
            titulo="Novas"
            valor={resumo.novas}
            ativo={filtroStatus === "nova"}
          />
        </button>

        <button
          type="button"
          onClick={() => setFiltroStatus("em_analise")}
          className="text-left"
        >
          <ResumoCard
            titulo="Em análise"
            valor={resumo.analise}
            ativo={filtroStatus === "em_analise"}
          />
        </button>

        <button
          type="button"
          onClick={() => setFiltroStatus("em_desenvolvimento")}
          className="text-left"
        >
          <ResumoCard
            titulo="Em desenvolvimento"
            valor={resumo.desenvolvimento}
            ativo={filtroStatus === "em_desenvolvimento"}
          />
        </button>

        <button
          type="button"
          onClick={() => setFiltroStatus("resolvida")}
          className="text-left"
        >
          <ResumoCard
            titulo="Resolvidas"
            valor={resumo.resolvidas}
            ativo={filtroStatus === "resolvida"}
          />
        </button>
      </section>

      <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3">
        <div>
          <p className="text-sm font-medium">{filtroTitulo[filtroStatus]}</p>
          <p className="text-xs text-muted-foreground">
            {filtroStatus === "resolvida"
              ? "Lista usada para auditoria de gestão."
              : "Clique nos cards acima para navegar por status."}
          </p>
        </div>

        {filtroStatus !== "pendentes" && (
          <button
            type="button"
            onClick={() => setFiltroStatus("pendentes")}
            className="rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
          >
            Pendentes
          </button>
        )}
      </div>

      <section className="rounded-xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-4 py-3">
          <h2 className="font-semibold">{filtroTitulo[filtroStatus]}</h2>
        </div>

        {carregando ? (
          <div className="p-6 text-sm text-muted-foreground">
            Carregando sugestões...
          </div>
        ) : erro ? (
          <div className="p-6 text-sm text-red-500">{erro}</div>
        ) : sugestoesExibidas.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">
            {mensagemVazia}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {sugestoesExibidas.map((sugestao) => (
              <article
                key={sugestao.id_sugestao}
                className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-1 text-xs font-medium">
                      {getTipoIcon(sugestao.tipo)}
                      {tipoLabel[sugestao.tipo]}
                    </span>

                    <span className="rounded-full border border-border px-2 py-1 text-xs">
                      {statusLabel[sugestao.status]}
                    </span>

                    <span className="rounded-full border border-border px-2 py-1 text-xs">
                      Prioridade: {prioridadeLabel[sugestao.prioridade]}
                    </span>
                  </div>

                  <h3 className="font-semibold">{sugestao.titulo}</h3>

                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {sugestao.descricao}
                  </p>

                  <div className="mt-2 text-xs text-muted-foreground">
                    Enviado por{" "}
                    <span className="font-medium">
                      {sugestao.nome_usuario}
                    </span>{" "}
                    • {sugestao.email_usuario}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => abrirChat(sugestao.id_user, sugestao.nome_usuario, {
                      tipo: "sugestao",
                      id: sugestao.id_sugestao,
                      titulo: sugestao.titulo,
                      descricao: sugestao.descricao,
                      totalAnexos: sugestao.total_anexos ?? 0,
                    })}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
                  >
                    <Link2 className="h-4 w-4" />
                    Referenciar
                  </button>
                  <button
                    type="button"
                    onClick={() => abrirDetalhe(sugestao.id_sugestao)}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
                  >
                    <ImageIcon className="h-4 w-4" />
                    Ver detalhes
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {detalheAberto && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-background shadow-lg">
            <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-border bg-background px-5 py-4">
              <div>
                <h2 className="text-lg font-bold">Detalhes da sugestão</h2>
                <p className="text-sm text-muted-foreground">
                  Analise, priorize e acompanhe a solicitação.
                </p>
              </div>

              <button
                type="button"
                onClick={fecharDetalhe}
                className="rounded-full p-2 hover:bg-accent"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5">
              {loadingDetalhe || !sugestaoSelecionada ? (
                <p className="text-sm text-muted-foreground">Carregando...</p>
              ) : (
                <div className="space-y-5">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-1 text-xs font-medium">
                        {getTipoIcon(sugestaoSelecionada.tipo)}
                        {tipoLabel[sugestaoSelecionada.tipo]}
                      </span>

                      <span className="rounded-full border border-border px-2 py-1 text-xs">
                        {statusLabel[sugestaoSelecionada.status]}
                      </span>

                      <span className="rounded-full border border-border px-2 py-1 text-xs">
                        Prioridade:{" "}
                        {prioridadeLabel[sugestaoSelecionada.prioridade]}
                      </span>
                    </div>

                    <h3 className="text-xl font-semibold">
                      {sugestaoSelecionada.titulo}
                    </h3>

                    <div className="mt-2 text-xs text-muted-foreground">
                      Enviado por{" "}
                      <span className="font-medium">
                        {sugestaoSelecionada.nome_usuario}
                      </span>{" "}
                      • {sugestaoSelecionada.email_usuario}
                    </div>
                  </div>

                  <div className="rounded-lg border border-border p-4">
                    <p className="mb-2 text-sm font-medium">Descrição</p>
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {sugestaoSelecionada.descricao}
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Status</label>
                      <select
                        value={sugestaoSelecionada.status}
                        disabled={salvandoGestao}
                        onChange={(e) =>
                          atualizarGestaoSugestao({
                            status: e.target.value as Sugestao["status"],
                          })
                        }
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                      >
                        <option value="nova">Nova</option>
                        <option value="em_analise">Em análise</option>
                        <option value="em_desenvolvimento">
                          Em desenvolvimento
                        </option>
                        <option value="resolvida">Resolvida</option>
                        <option value="recusada">Recusada</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium">Prioridade</label>
                      <select
                        value={sugestaoSelecionada.prioridade}
                        disabled={salvandoGestao}
                        onChange={(e) =>
                          atualizarGestaoSugestao({
                            prioridade: e.target
                              .value as Sugestao["prioridade"],
                          })
                        }
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                      >
                        <option value="baixa">Baixa</option>
                        <option value="media">Média</option>
                        <option value="alta">Alta</option>
                      </select>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border p-4">
                    <p className="mb-3 text-sm font-medium">Anexos</p>

                    {sugestaoSelecionada.anexos &&
                    sugestaoSelecionada.anexos.length > 0 ? (
                      <div className="grid gap-3 md:grid-cols-2">
                        {sugestaoSelecionada.anexos.map((anexo) => (
                          <a
                            key={anexo.id_anexo}
                            href={`${
                              import.meta.env.VITE_API_URL ||
                              "http://localhost:3001"
                            }${anexo.caminho_arquivo}`}
                            target="_blank"
                            rel="noreferrer"
                            className="block rounded-lg border border-border p-3 text-sm hover:bg-accent"
                          >
                            <div className="flex items-center gap-2">
                              <ImageIcon className="h-4 w-4" />
                              <span className="truncate">
                                {anexo.nome_original}
                              </span>
                            </div>

                            <p className="mt-1 text-xs text-muted-foreground">
                              Abrir anexo
                            </p>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Nenhum anexo enviado.
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={fecharDetalhe}
                      className="rounded-md border border-border px-4 py-2 text-sm hover:bg-accent"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ResumoCard({
  titulo,
  valor,
  ativo = false,
}: {
  titulo: string;
  valor: number;
  ativo?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-4 shadow-sm transition-colors hover:bg-accent ${
        ativo ? "border-primary bg-accent" : "border-border bg-card"
      }`}
    >
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className="mt-2 text-2xl font-bold">{valor}</p>
    </div>
  );
}