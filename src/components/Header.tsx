import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Sun,
  Moon,
  Bell,
  MessageSquareWarning,
  MessageSquare,
  X,
  ImagePlus,
  Languages,
} from "lucide-react";
import { useChat } from "@/contexts/ChatContext";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useProposal } from "@/context/ProposalContext";
import { useNavigate } from "react-router-dom";
import { useTheme } from "@/context/ThemeContext";
import apiFetch from "@/lib/apiFetch";
import { getSocket } from "@/lib/socket";
const ar70Logo = "/assets/hubos-logo.svg";
const ar70LogoBranco = "/assets/hubos-logo-white.svg";

import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

interface HeaderProps {
  showSearch?: boolean;
  showUser?: boolean;
  logo?: string;
  logoDark?: string;
}

interface NotificacaoApi {
  id?: number;
  id_notificacao?: number;
  tipo?: string;
  titulo?: string;
  mensagem?: string;
  link?: string | null;
  lida?: boolean | number;
  criada_em?: string;
}

interface Notificacao {
  id: number;
  tipo: string;
  titulo: string;
  mensagem: string;
  link?: string | null;
  lida: boolean | number;
  criada_em?: string;
}

type UsuarioHeader = {
  id?: number;
  id_user?: number;
  nome?: string;
  foto?: string | null;
  email?: string;
  cargo?: string;
};

const MAX_ANEXOS = 5;
const MAX_TAMANHO_MB = 5;
const MAX_TAMANHO_BYTES = MAX_TAMANHO_MB * 1024 * 1024;

export const Header = ({
  showSearch = false,
  showUser = false,
  logo,
  logoDark,
}: HeaderProps) => {
  const { searchQuery, setSearchQuery, usuario, loadingUsuario, logout } =
    useProposal();

  const { theme, toggleTheme } = useTheme();
  const { togglePanel, totalNaoLidas } = useChat();
  const navigate = useNavigate();

  const usuarioHeader = (usuario || {}) as UsuarioHeader;
  const userId = useMemo(
    () => usuarioHeader?.id ?? usuarioHeader?.id_user ?? null,
    [usuarioHeader?.id, usuarioHeader?.id_user],
  );

  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([]);
  const [naoLidas, setNaoLidas] = useState(0);

  const [translatorOpen, setTranslatorOpen] = useState(false);
  const [translatorLoaded, setTranslatorLoaded] = useState(false);
  const [isMatrizUser, setIsMatrizUser] = useState(false);
  const [showBalloon, setShowBalloon] = useState(false);

  const [sugestaoAberta, setSugestaoAberta] = useState(false);
  const [sugestaoAba, setSugestaoAba] = useState<"nova" | "minhas">("nova");
  const [sugestaoTipo, setSugestaoTipo] = useState("melhoria");
  const [sugestaoTitulo, setSugestaoTitulo] = useState("");
  const [sugestaoDescricao, setSugestaoDescricao] = useState("");
  const [sugestaoImagens, setSugestaoImagens] = useState<File[]>([]);
  const [enviandoSugestao, setEnviandoSugestao] = useState(false);

  type MinhasSugestao = {
    id_sugestao: number;
    tipo: string;
    titulo: string;
    status: "nova" | "em_analise" | "em_desenvolvimento" | "resolvida" | "recusada";
    criada_em: string;
  };
  const [minhasSugestoes, setMinhasSugestoes] = useState<MinhasSugestao[]>([]);
  const [carregandoMinhas, setCarregandoMinhas] = useState(false);
  const [filtroMinhas, setFiltroMinhas] = useState<"abertos" | "resolvidos">("abertos");

  const mountedRef = useRef(true);

  const somTocadoIdsRef = useRef<Set<number>>(
    (() => {
      try {
        return new Set<number>(JSON.parse(localStorage.getItem("notif_som_ids") ?? "[]"));
      } catch {
        return new Set<number>();
      }
    })()
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate("/comercial/propostas/produtos");
    }
  };

  const tocarSom = async (src: string) => {
    try {
      const audio = new Audio(src);
      audio.volume = 0.7;
      await audio.play();
    } catch (error) {
      console.warn("Não foi possível tocar o som da notificação:", error);
    }
  };

  const calcularNaoLidas = (lista: Notificacao[]) => {
    return lista.filter((n) => !Boolean(Number(n.lida))).length;
  };

  const normalizarNotificacoes = (data: unknown): Notificacao[] => {
    if (!Array.isArray(data)) return [];

    return data
      .map((item) => {
        const n = item as NotificacaoApi;
        const id = Number(n.id ?? n.id_notificacao ?? 0);

        if (!id) return null;

        return {
          id,
          tipo: n.tipo ?? "",
          titulo: n.titulo || "Notificação",
          mensagem: n.mensagem || "",
          link: n.link ?? null,
          lida: n.lida ?? 0,
          criada_em: n.criada_em,
        };
      })
      .filter(Boolean) as Notificacao[];
  };

  const carregarNotificacoes = async () => {
    try {
      const data = await apiFetch("/api/notificacoes");
      if (!mountedRef.current) return;
      const lista = normalizarNotificacoes(data);

      setNotificacoes(lista);
      setNaoLidas(calcularNaoLidas(lista));

      const novas = lista.filter(
        (n) => !Boolean(Number(n.lida)) && !somTocadoIdsRef.current.has(n.id)
      );

      if (novas.length > 0) {
        const temMarco = novas.some((n) => n.tipo === "meta_marco");
        tocarSom(temMarco ? "/sounds/buzina.mp3" : "/sounds/notificacao.wav");
        novas.forEach((n) => somTocadoIdsRef.current.add(n.id));
        localStorage.setItem("notif_som_ids", JSON.stringify([...somTocadoIdsRef.current]));
      }
    } catch (error) {
      console.error("Erro ao buscar notificações:", error);
    }
  };

  useEffect(() => {
    if (!showUser || !userId) return;

    mountedRef.current = true;
    carregarNotificacoes();

    const socket = getSocket();
    socket.on("notificacao:nova", () => {
      if (mountedRef.current) carregarNotificacoes();
    });

    return () => {
      mountedRef.current = false;
      socket.off("notificacao:nova");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showUser, userId]);

  useEffect(() => {
    if (!showUser || !userId) return;
    try {
      const stored = JSON.parse(localStorage.getItem("usuario") ?? "{}");
      if (["admin", "ti"].includes(stored?.cargo ?? "")) return;
    } catch { /* noop */ }

    apiFetch(`/api/autorizacoes/usuarios/${userId}/modulos`)
      .then((d: unknown) => {
        const data = d as { modules?: Array<{ module_key: string; allowed: number; can_comment: number; can_approve: number; can_edit: number }> };
        const mod = data?.modules?.find((m) => m.module_key === "suporte");
        if (!mod?.allowed || mod?.can_approve || mod?.can_edit || !mod?.can_comment) return;
        setIsMatrizUser(true);
        const hasCookie = document.cookie.split(";").some((c) => c.trim().startsWith("googtrans="));
        if (!hasCookie) {
          document.cookie = "googtrans=/pt/en; path=/";
          document.cookie = `googtrans=/pt/en; domain=${location.hostname}; path=/`;
        }
        loadTranslatorScript();
        if (!localStorage.getItem("gt_balloon_ok")) setShowBalloon(true);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showUser, userId]);

  const marcarComoLida = async (id: number) => {
    try {
      await apiFetch(`/api/notificacoes/${id}/lida`, {
        method: "PUT",
      });

      setNotificacoes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, lida: true } : n)),
      );

      setNaoLidas((prev) => (prev > 0 ? prev - 1 : 0));

      somTocadoIdsRef.current.delete(id);
      localStorage.setItem("notif_som_ids", JSON.stringify([...somTocadoIdsRef.current]));
    } catch (error) {
      console.error("Erro ao marcar notificação como lida:", error);
    }
  };

  const marcarTodasComoLidas = async () => {
    try {
      await apiFetch("/api/notificacoes/marcar-todas", {
        method: "PUT",
      });

      setNotificacoes([]);
      setNaoLidas(0);
    } catch (error) {
      console.error("Erro ao limpar notificações:", error);
    }
  };

  const handleAbrirNotificacao = async (notificacao: Notificacao) => {
    if (!Boolean(Number(notificacao.lida))) {
      await marcarComoLida(notificacao.id);
    }

    navigate(notificacao.link || "/comercial/gestao/aprovacoes");
  };

  const adicionarImagensSugestao = (files: File[]) => {
    const apenasImagensValidas = files.filter((file) => {
      const tipoValido = ["image/png", "image/jpeg", "image/jpg"].includes(
        file.type,
      );

      if (!tipoValido) {
        alert(`O arquivo "${file.name}" não é uma imagem válida.`);
        return false;
      }

      if (file.size > MAX_TAMANHO_BYTES) {
        alert(`O arquivo "${file.name}" excede ${MAX_TAMANHO_MB}MB.`);
        return false;
      }

      return true;
    });

    setSugestaoImagens((prev) => {
      const total = prev.length + apenasImagensValidas.length;

      if (total > MAX_ANEXOS) {
        alert(`Você pode anexar no máximo ${MAX_ANEXOS} imagens.`);
        return prev;
      }

      return [...prev, ...apenasImagensValidas];
    });
  };

  const removerImagemSugestao = (index: number) => {
    setSugestaoImagens((prev) => prev.filter((_, i) => i !== index));
  };

  const limparFormularioSugestao = () => {
    setSugestaoTipo("melhoria");
    setSugestaoTitulo("");
    setSugestaoDescricao("");
    setSugestaoImagens([]);
  };

  const fecharModalSugestao = () => {
    setSugestaoAberta(false);
    setSugestaoAba("nova");
    limparFormularioSugestao();
  };

  const carregarMinhasSugestoes = async () => {
    setCarregandoMinhas(true);
    try {
      const data = await apiFetch("/api/sugestoes/minhas");
      setMinhasSugestoes(data.sugestoes ?? []);
    } catch {
      // silencioso
    } finally {
      setCarregandoMinhas(false);
    }
  };

  function loadTranslatorScript() {
    if (document.querySelector('script[src*="translate.google.com"]')) return;
    const style = document.createElement("style");
    style.textContent = `.goog-te-banner-frame{display:none!important}body{top:0!important}.goog-te-gadget{font-size:0!important}.goog-te-gadget .goog-te-combo{font-size:14px!important;padding:4px 6px;border-radius:6px;border:1px solid #ccc}`;
    document.head.appendChild(style);

    (window as Record<string, unknown>).googleTranslateElementInit = () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      new (window as any).google.translate.TranslateElement(
        { pageLanguage: "pt", includedLanguages: "zh-CN,zh-TW,en,es,ja,ko,fr,de,ar,ru" },
        "google_translate_element"
      );
      setTranslatorLoaded(true);
    };

    const script = document.createElement("script");
    script.src = "//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    document.body.appendChild(script);
  }

  function openTranslator() {
    if (showBalloon) {
      setShowBalloon(false);
      localStorage.setItem("gt_balloon_ok", "1");
    }
    loadTranslatorScript();
    setTranslatorOpen((v) => !v);
  }

  const handleEnviarSugestao = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!sugestaoTitulo.trim() || !sugestaoDescricao.trim()) {
      alert("Preencha o título e a descrição antes de enviar.");
      return;
    }

    try {
      setEnviandoSugestao(true);

      const formData = new FormData();

      formData.append("tipo", sugestaoTipo);
      formData.append("titulo", sugestaoTitulo.trim());
      formData.append("descricao", sugestaoDescricao.trim());

      sugestaoImagens.forEach((file) => {
        formData.append("anexos", file);
      });

      await apiFetch("/api/sugestoes", {
        method: "POST",
        body: formData,
      });

      alert("Sugestão enviada com sucesso.");
      fecharModalSugestao();
    } catch (error) {
      console.error("Erro ao enviar sugestão:", error);
      alert("Não foi possível enviar a sugestão.");
    } finally {
      setEnviandoSugestao(false);
    }
  };

  if (loadingUsuario) {
    return null;
  }

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/90 backdrop-blur-md shadow-sm transition-colors duration-300">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-4">
            <img
              src={theme === "dark" ? (logoDark ?? ar70LogoBranco) : (logo ?? ar70Logo)}
              alt="HubOS"
              className="h-14 w-auto cursor-pointer object-contain transition-opacity duration-300"
              onClick={() => navigate("/hubos")}
            />

            {showSearch && (
              <form
                onSubmit={handleSearch}
                className="relative hidden md:block w-96"
              >
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Buscar produtos..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </form>
            )}
          </div>

          {showUser && (
            <div className="flex items-center gap-4">
              <div className="relative">
                <button
                  type="button"
                  onClick={openTranslator}
                  className="p-2 rounded-full hover:bg-accent transition-colors"
                  aria-label="Traduzir página"
                  title="Traduzir página"
                >
                  <Languages className={`h-5 w-5 ${isMatrizUser ? "text-blue-500" : "text-muted-foreground"}`} />
                </button>
                {showBalloon && (
                  <div className="absolute top-12 right-0 z-[300] w-64 rounded-xl border border-primary/40 bg-background shadow-xl p-3 text-xs">
                    <div className="flex items-start gap-2">
                      <span className="flex-1 text-muted-foreground leading-snug">
                        Esta página está em <strong className="text-foreground">inglês</strong>. Clique aqui para alterar o idioma.
                      </span>
                      <button
                        type="button"
                        onClick={() => { setShowBalloon(false); localStorage.setItem("gt_balloon_ok", "1"); }}
                        className="shrink-0 rounded-full p-0.5 hover:bg-accent"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSugestaoAberta(true)}
                className="p-2 rounded-full hover:bg-accent transition-colors"
                aria-label="Enviar sugestão"
                title="Enviar sugestão"
              >
                <MessageSquareWarning className="h-5 w-5 text-muted-foreground" />
              </button>

              <button
                type="button"
                onClick={togglePanel}
                className="relative p-2 rounded-full hover:bg-accent transition-colors"
                aria-label="Mensagens"
                title="Mensagens"
              >
                <MessageSquare className="h-5 w-5 text-muted-foreground" />
                {totalNaoLidas > 0 && (
                  <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-primary" />
                )}
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    className="relative p-2 rounded-full hover:bg-accent transition-colors"
                    aria-label="Notificações"
                  >
                    <Bell className="h-5 w-5 text-muted-foreground" />

                    {naoLidas > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                        {naoLidas > 9 ? "9+" : naoLidas}
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-80">
                  <div className="flex items-center justify-between px-2 py-2">
                    <DropdownMenuLabel className="p-0">
                      Notificações
                    </DropdownMenuLabel>

                    {naoLidas > 0 && (
                      <button
                        type="button"
                        onClick={marcarTodasComoLidas}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Limpar
                      </button>
                    )}
                  </div>

                  <DropdownMenuSeparator />

                  {notificacoes.length === 0 ? (
                    <div className="px-3 py-4 text-sm text-muted-foreground">
                      Nenhuma notificação no momento.
                    </div>
                  ) : (
                    notificacoes.map((notificacao) => (
                      <DropdownMenuItem
                        key={notificacao.id}
                        onClick={() => handleAbrirNotificacao(notificacao)}
                        className="flex flex-col items-start gap-1 py-3 cursor-pointer"
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <span className="text-sm font-medium">
                            {notificacao.titulo}
                          </span>

                          {!Boolean(Number(notificacao.lida)) && (
                            <span className="mt-1 h-2 w-2 rounded-full bg-red-500 shrink-0" />
                          )}
                        </div>

                        <span className="text-xs text-muted-foreground whitespace-normal">
                          {notificacao.mensagem}
                        </span>

                        {notificacao.criada_em && (
                          <span className="text-[11px] text-muted-foreground">
                            {notificacao.criada_em}
                          </span>
                        )}
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              <button
                onClick={toggleTheme}
                className="p-2 rounded-full hover:bg-accent transition-colors"
                aria-label="Alternar tema"
              >
                {theme === "light" ? (
                  <Moon className="h-5 w-5 text-muted-foreground" />
                ) : (
                  <Sun className="h-5 w-5 text-yellow-400" />
                )}
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Avatar className="h-10 w-10 border-2 border-primary cursor-pointer">
                    {usuario?.foto && (
                      <AvatarImage
                        src={
                          usuario?.foto
                            ? `${(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "")}${usuario.foto}`
                            : undefined
                        }
                        alt={usuario?.nome}
                        onError={() =>
                          console.warn("Erro ao carregar imagem do avatar")
                        }
                      />
                    )}

                    <AvatarFallback>
                      {usuario?.nome
                        ? usuario.nome
                            .split(" ")
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase()
                        : "?"}
                    </AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={logout}>Sair</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      </header>

      <div className={`fixed bottom-5 right-5 z-[200] rounded-xl border border-border bg-background shadow-xl p-4 min-w-[220px]${translatorOpen ? "" : " hidden"}`}>
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold flex items-center gap-2">
            <Languages className="h-4 w-4" /> Traduzir página
          </span>
          <button
            type="button"
            onClick={() => setTranslatorOpen(false)}
            className="rounded-full p-1 hover:bg-accent transition-colors"
            aria-label="Fechar tradutor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div id="google_translate_element" />
        {!translatorLoaded && (
          <p className="text-xs text-muted-foreground mt-2">Carregando tradutor...</p>
        )}
        <p className="text-[10px] text-muted-foreground mt-2 leading-snug">
          Após traduzir, cliques podem recarregar a página automaticamente.
        </p>
      </div>

      {sugestaoAberta && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-lg rounded-xl border border-border bg-background shadow-xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex gap-1 rounded-lg bg-muted p-1">
                <button
                  type="button"
                  onClick={() => setSugestaoAba("nova")}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${sugestaoAba === "nova" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Nova sugestão
                </button>
                <button
                  type="button"
                  onClick={() => { setSugestaoAba("minhas"); carregarMinhasSugestoes(); }}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${sugestaoAba === "minhas" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Minhas sugestões
                </button>
              </div>
              <button
                type="button"
                onClick={fecharModalSugestao}
                className="rounded-full p-2 hover:bg-accent transition-colors"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Aba: Minhas sugestões */}
            {sugestaoAba === "minhas" && (() => {
              const STATUS_LABEL: Record<string, string> = {
                nova: "Nova",
                em_analise: "Em análise",
                em_desenvolvimento: "Em desenvolvimento",
                resolvida: "Resolvida",
                recusada: "Recusada",
              };
              const STATUS_CLASS: Record<string, string> = {
                nova: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
                em_analise: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
                em_desenvolvimento: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
                resolvida: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
                recusada: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
              };
              const TIPO_LABEL: Record<string, string> = {
                melhoria: "Melhoria",
                bug: "Bug",
                duvida: "Dúvida",
                outro: "Outro",
              };
              const abertos = ["nova", "em_analise", "em_desenvolvimento"];
              const filtradas = minhasSugestoes.filter((s) =>
                filtroMinhas === "abertos" ? abertos.includes(s.status) : !abertos.includes(s.status)
              );
              return (
                <div className="flex flex-col px-5 py-4 gap-4" style={{ minHeight: 320 }}>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setFiltroMinhas("abertos")}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors border ${filtroMinhas === "abertos" ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-accent"}`}
                    >
                      Em aberto
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiltroMinhas("resolvidos")}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors border ${filtroMinhas === "resolvidos" ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-accent"}`}
                    >
                      Resolvidas / Recusadas
                    </button>
                  </div>
                  {carregandoMinhas ? (
                    <p className="text-sm text-muted-foreground text-center mt-8">Carregando...</p>
                  ) : filtradas.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center mt-8">
                      {filtroMinhas === "abertos" ? "Nenhuma sugestão em aberto." : "Nenhuma sugestão resolvida."}
                    </p>
                  ) : (
                    <div className="space-y-2 overflow-y-auto max-h-80">
                      {filtradas.map((s) => (
                        <div key={s.id_sugestao} className="flex items-start justify-between gap-3 rounded-lg border border-border px-4 py-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{s.titulo}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{TIPO_LABEL[s.tipo] ?? s.tipo} · {new Date(s.criada_em).toLocaleDateString("pt-BR")}</p>
                          </div>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_CLASS[s.status] ?? ""}`}>
                            {STATUS_LABEL[s.status] ?? s.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Aba: Nova sugestão */}
            {sugestaoAba === "nova" && <form
              onSubmit={handleEnviarSugestao}
              className="space-y-4 px-5 py-5"
            >
              <div className="space-y-2">
                <label className="text-sm font-medium">Tipo</label>

                <select
                  value={sugestaoTipo}
                  onChange={(e) => setSugestaoTipo(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="melhoria">Sugestão de melhoria</option>
                  <option value="bug">Relatar bug</option>
                  <option value="duvida">Dúvida operacional</option>
                  <option value="outro">Outro</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Título</label>

                <Input
                  value={sugestaoTitulo}
                  onChange={(e) => setSugestaoTitulo(e.target.value)}
                  placeholder="Ex: Erro ao gerar PDF da proposta"
                  maxLength={150}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Descrição</label>

                <textarea
                  value={sugestaoDescricao}
                  onChange={(e) => setSugestaoDescricao(e.target.value)}
                  placeholder="Descreva o que aconteceu ou qual melhoria você sugere..."
                  rows={5}
                  className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Anexar imagens</label>

                <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-border px-3 py-4 hover:bg-accent transition-colors">
                  <ImagePlus className="h-5 w-5 text-muted-foreground" />

                  <div className="flex flex-col">
                    <span className="text-sm font-medium">
                      Selecionar prints ou imagens
                    </span>
                    <span className="text-xs text-muted-foreground">
                      PNG, JPG ou JPEG — até {MAX_ANEXOS} imagens de{" "}
                      {MAX_TAMANHO_MB}MB
                    </span>
                  </div>

                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      adicionarImagensSugestao(files);
                      e.target.value = "";
                    }}
                  />
                </label>

                {sugestaoImagens.length > 0 && (
                  <div className="space-y-2 rounded-md border border-border p-2">
                    {sugestaoImagens.map((file, index) => (
                      <div
                        key={`${file.name}-${file.size}-${index}`}
                        className="flex items-center justify-between gap-3 rounded-md bg-accent px-3 py-2 text-xs"
                      >
                        <span className="truncate">{file.name}</span>

                        <button
                          type="button"
                          onClick={() => removerImagemSugestao(index)}
                          className="shrink-0 text-red-500 hover:underline"
                        >
                          remover
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={fecharModalSugestao}
                  className="rounded-md border border-border px-4 py-2 text-sm hover:bg-accent transition-colors"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={enviandoSugestao}
                  className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  {enviandoSugestao ? "Enviando..." : "Enviar sugestão"}
                </button>
              </div>
            </form>}
          </div>
        </div>
      )}
    </>
  );
};
