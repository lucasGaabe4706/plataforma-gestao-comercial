import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import apiFetch from "@/lib/apiFetch";
import { getSocket } from "@/lib/socket";

// ─── Types ────────────────────────────────────────────────────────────────────

export type ChatContexto = {
  tipo: "sugestao"; // extensível: "proposta" | "pedido" | etc
  id: number;
  titulo: string;
  descricao?: string;
  totalAnexos?: number;
};

export type Mensagem = {
  id: string | number;
  remetenteId: number;
  texto: string;
  criadoEm: Date;
  minha: boolean;
};

export type Conversa = {
  id: string; // "u_<userId>"
  userId: number;
  userName: string;
  contexto?: ChatContexto | null;
  mensagens: Mensagem[];
  naoLidas: number;
  carregada: boolean; // histórico já buscado?
};

type ChatState = {
  isOpen: boolean;
  conversas: Conversa[];
  activeId: string | null;
};

type ChatContextType = ChatState & {
  totalNaoLidas: number;
  abrirChat: (userId: number, userName: string, contexto?: ChatContexto | null) => void;
  setActive: (id: string | null) => void;
  togglePanel: () => void;
  fecharPainel: () => void;
  enviarMensagem: (convId: string, texto: string) => void;
};

// ─── Context ──────────────────────────────────────────────────────────────────

const ChatContext = createContext<ChatContextType | null>(null);

function getMeId(): number {
  try {
    return JSON.parse(localStorage.getItem("usuario") ?? "{}").id_user ?? 0;
  } catch {
    return 0;
  }
}

function rowToMensagem(row: {
  id: number;
  id_remetente: number;
  texto: string;
  criado_em: string | Date;
}, meId: number): Mensagem {
  return {
    id: row.id,
    remetenteId: row.id_remetente,
    texto: row.texto,
    criadoEm: new Date(row.criado_em),
    minha: row.id_remetente === meId,
  };
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ChatState>({
    isOpen: false,
    conversas: [],
    activeId: null,
  });

  const meId = useRef(getMeId());

  // ─── Carrega conversas na inicialização ───────────────────────────────────
  useEffect(() => {
    meId.current = getMeId();
    if (!meId.current) return;

    apiFetch("/api/chat/conversas")
      .then((data: { ok: boolean; conversas: Array<{ outro_id: number; outro_nome: string; ultima_mensagem: string | null; nao_lidas: number }> }) => {
        if (!data.ok) return;
        setState((prev) => {
          const existentes = new Set(prev.conversas.map((c) => c.id));
          const novas = data.conversas
            .filter((c) => !existentes.has(`u_${c.outro_id}`))
            .map((c): Conversa => ({
              id: `u_${c.outro_id}`,
              userId: c.outro_id,
              userName: c.outro_nome,
              contexto: null,
              mensagens: [],
              naoLidas: c.nao_lidas,
              carregada: false,
            }));
          const atualizadas = prev.conversas.map((conv) => {
            const apiConv = data.conversas.find((c) => `u_${c.outro_id}` === conv.id);
            if (!apiConv) return conv;
            return { ...conv, naoLidas: apiConv.nao_lidas };
          });
          return { ...prev, conversas: [...atualizadas, ...novas] };
        });
      })
      .catch(() => {});
  }, []);

  // ─── Socket.IO — recebe mensagens em tempo real ───────────────────────────
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    function onMensagem(msg: { id: number; id_remetente: number; id_destinatario: number; texto: string; criado_em: string }) {
      const me = meId.current;
      const outroId = msg.id_remetente === me ? msg.id_destinatario : msg.id_remetente;
      const convId = `u_${outroId}`;
      const nova = rowToMensagem(msg, me);

      setState((prev) => {
        const existe = prev.conversas.find((c) => c.id === convId);
        const estaAtiva = prev.activeId === convId && prev.isOpen;

        if (existe) {
          return {
            ...prev,
            conversas: prev.conversas.map((c) =>
              c.id === convId
                ? {
                    ...c,
                    mensagens: [...c.mensagens, nova],
                    naoLidas: estaAtiva ? 0 : c.naoLidas + (nova.minha ? 0 : 1),
                  }
                : c
            ),
          };
        }

        // Nova conversa iniciada pelo outro lado
        const novaConv: Conversa = {
          id: convId,
          userId: outroId,
          userName: `Usuário #${outroId}`,
          contexto: null,
          mensagens: [nova],
          naoLidas: estaAtiva ? 0 : 1,
          carregada: true,
        };
        return { ...prev, conversas: [novaConv, ...prev.conversas] };
      });
    }

    socket.on("chat:mensagem", onMensagem);
    return () => { socket.off("chat:mensagem", onMensagem); };
  }, []);

  // ─── Ações ────────────────────────────────────────────────────────────────

  const abrirChat = useCallback((userId: number, userName: string, contexto?: ChatContexto | null) => {
    const convId = `u_${userId}`;

    setState((prev) => {
      const existe = prev.conversas.find((c) => c.id === convId);
      const conversas = existe
        ? prev.conversas.map((c) =>
            c.id === convId ? { ...c, contexto: contexto ?? c.contexto } : c
          )
        : [
            ...prev.conversas,
            {
              id: convId,
              userId,
              userName,
              contexto: contexto ?? null,
              mensagens: [],
              naoLidas: 0,
              carregada: false,
            },
          ];
      return { isOpen: true, conversas, activeId: convId };
    });

    // Busca histórico se ainda não carregado
    apiFetch(`/api/chat/mensagens/${userId}`)
      .then((data: { ok: boolean; mensagens: Array<{ id: number; id_remetente: number; texto: string; criado_em: string }> }) => {
        if (!data.ok) return;
        const me = meId.current;
        setState((prev) => ({
          ...prev,
          conversas: prev.conversas.map((c) =>
            c.id === convId && !c.carregada
              ? {
                  ...c,
                  mensagens: data.mensagens.map((m) => rowToMensagem(m, me)),
                  naoLidas: 0,
                  carregada: true,
                }
              : c
          ),
        }));
      })
      .catch(() => {});
  }, []);

  const setActive = useCallback((id: string | null) => {
    setState((prev) => ({
      ...prev,
      activeId: id,
      conversas: id
        ? prev.conversas.map((c) => (c.id === id ? { ...c, naoLidas: 0 } : c))
        : prev.conversas,
    }));

    // Carrega histórico se ainda não carregado
    if (id) {
      setState((prev) => {
        const conv = prev.conversas.find((c) => c.id === id);
        if (!conv || conv.carregada) return prev;
        apiFetch(`/api/chat/mensagens/${conv.userId}`)
          .then((data: { ok: boolean; mensagens: Array<{ id: number; id_remetente: number; texto: string; criado_em: string }> }) => {
            if (!data.ok) return;
            const me = meId.current;
            setState((s) => ({
              ...s,
              conversas: s.conversas.map((c) =>
                c.id === id
                  ? {
                      ...c,
                      mensagens: data.mensagens.map((m) => rowToMensagem(m, me)),
                      naoLidas: 0,
                      carregada: true,
                    }
                  : c
              ),
            }));
          })
          .catch(() => {});
        return prev;
      });
    }
  }, []);

  const togglePanel = useCallback(() => {
    setState((prev) => ({ ...prev, isOpen: !prev.isOpen }));
  }, []);

  const fecharPainel = useCallback(() => {
    setState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const enviarMensagem = useCallback((convId: string, texto: string) => {
    if (!texto.trim()) return;
    const userId = parseInt(convId.replace("u_", ""), 10);
    if (!userId) return;

    const me = meId.current;
    const tempId = `tmp_${Date.now()}_${Math.random()}`;
    const tempMsg: Mensagem = {
      id: tempId,
      remetenteId: me,
      texto: texto.trim(),
      criadoEm: new Date(),
      minha: true,
    };

    // Otimista: adiciona imediatamente
    setState((prev) => ({
      ...prev,
      conversas: prev.conversas.map((c) =>
        c.id === convId ? { ...c, mensagens: [...c.mensagens, tempMsg] } : c
      ),
    }));

    apiFetch(`/api/chat/mensagens/${userId}`, {
      method: "POST",
      body: JSON.stringify({ texto: texto.trim() }),
    })
      .then((data: { ok: boolean; mensagem: { id: number; id_remetente: number; texto: string; criado_em: string } }) => {
        if (!data.ok) return;
        const confirmada = rowToMensagem(data.mensagem, me);
        setState((prev) => ({
          ...prev,
          conversas: prev.conversas.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  mensagens: c.mensagens.map((m) =>
                    m.id === tempId ? confirmada : m
                  ),
                }
              : c
          ),
        }));
      })
      .catch(() => {});
  }, []);

  const totalNaoLidas = state.conversas.reduce((sum, c) => sum + c.naoLidas, 0);

  return (
    <ChatContext.Provider
      value={{
        ...state,
        totalNaoLidas,
        abrirChat,
        setActive,
        togglePanel,
        fecharPainel,
        enviarMensagem,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat deve ser usado dentro de ChatProvider");
  return ctx;
}
