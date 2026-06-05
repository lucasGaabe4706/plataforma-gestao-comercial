import { useEffect, useRef, useState } from "react";
import { X, ArrowLeft, Send, MessageSquare, Link2, Image, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { useChat, type Conversa, type ChatContexto } from "@/contexts/ChatContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import apiFetch from "@/lib/apiFetch";

// ─── Utilitários ─────────────────────────────────────────────────────────────

function iniciais(nome: string) {
  return nome.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase();
}

function horaFormatada(date: Date) {
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// ─── Card de referência ───────────────────────────────────────────────────────

const TIPO_LABEL: Record<string, string> = {
  sugestao: "Sugestão",
  proposta: "Proposta",
  pedido: "Pedido",
};

type Anexo = { id_anexo: number; caminho_arquivo: string; nome_original: string; mime_type: string };

function ReferenciaCard({ ctx }: { ctx: ChatContexto }) {
  const [expandido, setExpandido] = useState(false);
  const [imagens, setImagens] = useState<Anexo[] | null>(null);
  const [carregandoImagens, setCarregandoImagens] = useState(false);
  const [imagensAbertas, setImagensAbertas] = useState(false);

  const temDescricaoLonga = (ctx.descricao?.length ?? 0) > 130;
  const apiBase = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

  async function verImagens() {
    if (imagensAbertas) { setImagensAbertas(false); return; }
    if (imagens !== null) { setImagensAbertas(true); return; }
    setCarregandoImagens(true);
    try {
      const data = await apiFetch(`/api/sugestoes/${ctx.id}`);
      setImagens(data.anexos ?? []);
      setImagensAbertas(true);
    } catch {
      setImagens([]);
    } finally {
      setCarregandoImagens(false);
    }
  }

  return (
    <div className="mx-3 mt-3 mb-1 rounded-xl border border-border bg-muted/40 overflow-hidden">
      {/* Topo colorido */}
      <div className="flex items-center gap-2 bg-primary/8 px-3 py-2 border-b border-border">
        <Link2 className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="text-[10px] font-semibold uppercase tracking-widest text-primary">
          {TIPO_LABEL[ctx.tipo] ?? ctx.tipo}
        </span>
      </div>

      {/* Corpo */}
      <div className="px-3 py-2.5">
        <p className="text-sm font-semibold leading-snug">{ctx.titulo}</p>

        {ctx.descricao && (
          <p className={`mt-1 text-xs text-muted-foreground leading-relaxed ${expandido ? "" : "line-clamp-2"}`}>
            {ctx.descricao}
          </p>
        )}

        {/* Ações */}
        <div className="flex items-center gap-3 mt-2">
          {temDescricaoLonga && (
            <button
              type="button"
              onClick={() => setExpandido((v) => !v)}
              className="inline-flex items-center gap-0.5 text-[11px] text-primary hover:underline"
            >
              {expandido ? <><ChevronUp className="h-3 w-3" /> Menos</> : <><ChevronDown className="h-3 w-3" /> Ver mais</>}
            </button>
          )}
          {(ctx.totalAnexos ?? 0) > 0 && (
            <button
              type="button"
              onClick={verImagens}
              disabled={carregandoImagens}
              className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline disabled:opacity-50"
            >
              <Image className="h-3 w-3" />
              {carregandoImagens ? "Carregando..." : imagensAbertas ? "Ocultar imagens" : `Ver imagens (${ctx.totalAnexos})`}
            </button>
          )}
        </div>

        {/* Galeria de imagens */}
        {imagensAbertas && imagens && imagens.length > 0 && (
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {imagens.map((img) => (
              <a
                key={img.id_anexo}
                href={`${apiBase}${img.caminho_arquivo}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative aspect-square rounded-lg overflow-hidden border border-border bg-muted"
                title={img.nome_original}
              >
                <img
                  src={`${apiBase}${img.caminho_arquivo}`}
                  alt={img.nome_original}
                  className="h-full w-full object-cover group-hover:opacity-80 transition-opacity"
                />
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <ExternalLink className="h-4 w-4 text-white drop-shadow" />
                </div>
              </a>
            ))}
          </div>
        )}
        {imagensAbertas && imagens?.length === 0 && (
          <p className="mt-2 text-xs text-muted-foreground">Nenhuma imagem encontrada.</p>
        )}
      </div>
    </div>
  );
}

// ─── Lista de conversas ───────────────────────────────────────────────────────

function ConversaItem({ conv, onClick }: { conv: Conversa; onClick: () => void }) {
  const ultima = conv.mensagens.at(-1);
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors text-left"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-semibold">
        {iniciais(conv.userName)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1">
          <span className="text-sm font-medium truncate">{conv.userName}</span>
          {conv.naoLidas > 0 && (
            <Badge className="h-4 min-w-4 px-1 text-[10px] shrink-0">{conv.naoLidas}</Badge>
          )}
        </div>
        {conv.contexto && (
          <p className="text-[11px] text-muted-foreground truncate">💡 {conv.contexto.titulo}</p>
        )}
        {ultima && (
          <p className="text-xs text-muted-foreground truncate">
            {ultima.minha ? "Você: " : ""}{ultima.texto}
          </p>
        )}
        {!ultima && !conv.contexto && (
          <p className="text-xs text-muted-foreground">Nova conversa</p>
        )}
      </div>
    </button>
  );
}

// ─── Visualização da conversa ─────────────────────────────────────────────────

function ConversaView({ conv }: { conv: Conversa }) {
  const { enviarMensagem, setActive } = useChat();
  const [texto, setTexto] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conv.mensagens.length]);

  function enviar() {
    if (!texto.trim()) return;
    enviarMensagem(conv.id, texto);
    setTexto("");
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header da conversa */}
      <div className="flex items-center gap-2 border-b px-3 py-2 shrink-0">
        <button
          type="button"
          onClick={() => setActive(null)}
          className="p-1 rounded hover:bg-accent transition-colors"
          title="Voltar"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] font-semibold shrink-0">
          {iniciais(conv.userName)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{conv.userName}</p>
          {conv.contexto && (
            <p className="text-[10px] text-muted-foreground truncate">💡 {conv.contexto.titulo}</p>
          )}
        </div>
      </div>

      {/* Card de referência */}
      {conv.contexto && <ReferenciaCard ctx={conv.contexto} />}

      {/* Mensagens */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
        {!conv.carregada && (
          <p className="text-center text-xs text-muted-foreground mt-4">Carregando...</p>
        )}
        {conv.carregada && conv.mensagens.length === 0 && (
          <p className="text-center text-xs text-muted-foreground mt-4">
            Início da conversa com {conv.userName}
          </p>
        )}
        {conv.mensagens.map((msg) => (
          <div key={msg.id} className={`flex ${msg.minha ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-sm ${
                msg.minha
                  ? "bg-primary text-primary-foreground rounded-br-sm"
                  : "bg-muted text-foreground rounded-bl-sm"
              }`}
            >
              <p className="break-words">{msg.texto}</p>
              <p className={`text-[10px] mt-0.5 ${msg.minha ? "text-primary-foreground/60 text-right" : "text-muted-foreground"}`}>
                {horaFormatada(msg.criadoEm)}
              </p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t px-3 py-2 shrink-0 flex gap-2">
        <Input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          placeholder="Mensagem..."
          className="h-8 text-sm"
        />
        <Button size="icon" className="h-8 w-8 shrink-0" onClick={enviar} disabled={!texto.trim()}>
          <Send className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

// ─── Painel principal ─────────────────────────────────────────────────────────

export function ChatPanel() {
  const { isOpen, conversas, activeId, setActive, fecharPainel } = useChat();
  const activeConv = conversas.find((c) => c.id === activeId) ?? null;

  return (
    <div
      className={`fixed top-16 right-0 bottom-0 z-40 w-80 bg-background border-l border-border shadow-xl flex flex-col transition-transform duration-200 ease-in-out ${
        isOpen ? "translate-x-0" : "translate-x-full"
      }`}
    >
      {/* Header do painel */}
      {!activeConv && (
        <div className="flex items-center justify-between border-b px-4 py-3 shrink-0">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-semibold">Mensagens</span>
          </div>
          <button
            type="button"
            onClick={fecharPainel}
            className="p-1 rounded hover:bg-accent transition-colors"
            title="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Conteúdo */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {activeConv ? (
          <ConversaView conv={activeConv} />
        ) : conversas.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-muted-foreground px-4 text-center">
            <MessageSquare className="h-8 w-8 opacity-30" />
            <p className="text-sm">Nenhuma conversa ainda.</p>
            <p className="text-xs">Use "Falar sobre" em uma sugestão para iniciar.</p>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-y-auto flex-1">
            {conversas.map((conv) => (
              <ConversaItem key={conv.id} conv={conv} onClick={() => setActive(conv.id)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
