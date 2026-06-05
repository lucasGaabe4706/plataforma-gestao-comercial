import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, Loader2 } from "lucide-react";
const logoWhite = "/assets/lscompany-logo-white.svg";

const API = import.meta.env.VITE_API_URL ?? "";

const HERO_GRADIENT = [
  "radial-gradient(ellipse at 20% 0%, oklch(0.35 0.18 260 / 0.9), transparent 60%)",
  "radial-gradient(ellipse at 90% 30%, oklch(0.55 0.20 220 / 0.55), transparent 60%)",
  "linear-gradient(160deg, oklch(0.14 0.04 255) 0%, oklch(0.10 0.03 250) 60%, oklch(0.08 0.02 250) 100%)",
].join(", ");

type Campo = {
  id: number; tipo: string; label: string; obrigatorio: number;
  config: string | null; placeholder: string | null; ordem: number;
};

function parseConfig(raw: string | null | Record<string, unknown>): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "object") return raw as Record<string, unknown>;
  try { return JSON.parse(raw); } catch { return {}; }
}

export default function NPSPublico() {
  const { slug } = useParams<{ slug: string }>();
  const [estado, setEstado] = useState<"loading" | "form" | "respondido" | "erro">("loading");
  const [erro, setErro] = useState("");
  const [template_nome, setTemplateNome] = useState("");
  const [template_descricao, setTemplateDescricao] = useState<string | null>(null);
  const [cliente_nome, setClienteNome] = useState("");
  const [envio_id, setEnvioId] = useState<number | null>(null);
  const [campos, setCampos] = useState<Campo[]>([]);
  const [respostas, setRespostas] = useState<Record<number, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [jaRespondido, setJaRespondido] = useState(false);
  const inicioRef = useState<number>(() => Date.now())[0];

  useEffect(() => {
    fetch(`${API}/api/sucesso/formulario/${slug}`)
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) { setErro(d.error ?? "Link inválido."); setEstado("erro"); return; }
        if (d.ja_respondido) { setJaRespondido(true); setEstado("respondido"); return; }
        setTemplateNome(d.template_nome);
        setTemplateDescricao(d.template_descricao);
        setClienteNome(d.cliente_nome);
        setEnvioId(d.envio_id);
        setCampos(d.campos ?? []);
        setEstado("form");
      })
      .catch(() => { setErro("Erro de conexão."); setEstado("erro"); });
  }, [slug]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Validar obrigatórios
    for (const c of campos) {
      if (c.obrigatorio && !respostas[c.id] && respostas[c.id] !== "0") {
        const el = document.getElementById(`campo-${c.id}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus();
        return;
      }
    }
    setEnviando(true);
    try {
      const res = await fetch(`${API}/api/sucesso/formulario/${slug}/responder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ respostas, tempo_segundos: Math.round((Date.now() - inicioRef) / 1000) }),
      });
      const d = await res.json();
      if (!d.ok) throw new Error(d.error);
      setEstado("respondido");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao enviar.");
    } finally {
      setEnviando(false);
    }
  }

  function set(id: number, val: string) {
    setRespostas((p) => ({ ...p, [id]: val }));
  }

  // ── Estados de tela ─────────────────────────────────────────────────────────
  if (estado === "loading") return (
    <div className="flex min-h-screen items-center justify-center" style={{ backgroundColor: "oklch(0.10 0.03 250)" }}>
      <Loader2 className="h-8 w-8 animate-spin text-white/50" />
    </div>
  );

  if (estado === "erro") return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center"
      style={{ backgroundColor: "oklch(0.10 0.03 250)" }}>
      <img src={logoWhite} alt="LS Company" className="h-8 w-auto mb-2" />
      <p className="text-white/70">{erro}</p>
    </div>
  );

  if (estado === "respondido") return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-white"
      style={{ backgroundColor: "oklch(0.10 0.03 250)" }}>
      <img src={logoWhite} alt="LS Company" className="h-8 w-auto mb-4" />
      <CheckCircle2 className="h-16 w-16 text-green-400" />
      <h1 className="text-2xl font-bold">{jaRespondido ? "Já respondido!" : "Obrigado!"}</h1>
      <p className="text-white/70 max-w-sm">
        {jaRespondido
          ? "Este formulário já foi respondido anteriormente."
          : "Suas respostas foram registradas com sucesso. Agradecemos o seu feedback!"}
      </p>
    </div>
  );

  // ── Formulário ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen text-white" style={{ backgroundColor: "oklch(0.10 0.03 250)" }}>
      <header className="py-8 px-6 text-center" style={{ backgroundImage: HERO_GRADIENT }}>
        <img src={logoWhite} alt="LS Company" className="mx-auto h-8 w-auto mb-6" />
        <h1 className="text-2xl md:text-3xl font-bold">{template_nome}</h1>
        {template_descricao && (
          <p className="mt-2 text-white/70 max-w-xl mx-auto">{template_descricao}</p>
        )}
        {cliente_nome && (
          <p className="mt-3 text-sm text-white/50">Olá, <strong className="text-white/80">{cliente_nome}</strong></p>
        )}
      </header>

      <form onSubmit={onSubmit} className="mx-auto max-w-2xl px-6 py-10 space-y-8">
        {campos.map((c) => (
          <div key={c.id} className="space-y-3">
            <label className="block font-medium">
              {c.label}
              {!!c.obrigatorio && <span className="ml-1 text-red-400">*</span>}
            </label>
            <CampoRender
              campo={c}
              valor={respostas[c.id] ?? ""}
              onChange={(v) => set(c.id, v)}
            />
          </div>
        ))}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          style={{ background: "oklch(0.72 0.18 145)", color: "#fff" }}
          disabled={enviando}
        >
          {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Enviar respostas
        </Button>
      </form>

      <footer className="py-8 text-center text-xs text-white/30">
        © {new Date().getFullYear()} LS Company — HubOS
      </footer>
    </div>
  );
}

function CampoRender({
  campo, valor, onChange,
}: { campo: Campo; valor: string; onChange: (v: string) => void }) {
  const cfg = parseConfig(campo.config);
  const id = `campo-${campo.id}`;

  // NPS 0-10
  if (campo.tipo === "nps") {
    return (
      <div className="flex flex-wrap gap-2" id={id}>
        {Array.from({ length: 11 }, (_, i) => {
          const n = String(i);
          const sel = valor === n;
          const cor = i >= 9 ? "oklch(0.55 0.18 145)" : i >= 7 ? "oklch(0.72 0.16 80)" : "oklch(0.45 0.18 20)";
          return (
            <button
              key={i} type="button"
              onClick={() => onChange(n)}
              className="h-11 w-11 rounded-lg text-sm font-bold transition-all border border-white/20"
              style={{
                background: sel ? cor : "oklch(1 0 0 / 0.06)",
                color: "#fff",
                transform: sel ? "scale(1.1)" : "scale(1)",
              }}
            >
              {i}
            </button>
          );
        })}
        <div className="w-full flex justify-between text-xs text-white/40 mt-1">
          <span>Muito insatisfeito</span>
          <span>Muito satisfeito</span>
        </div>
      </div>
    );
  }

  // Rating 1-5
  if (campo.tipo === "rating") {
    const max = Number(cfg.max ?? 5);
    return (
      <div className="flex gap-2" id={id}>
        {Array.from({ length: max }, (_, i) => {
          const n = String(i + 1);
          const sel = Number(valor) >= i + 1;
          return (
            <button
              key={i} type="button"
              onClick={() => onChange(n)}
              className="text-3xl transition-transform hover:scale-110"
              style={{ color: sel ? "#facc15" : "oklch(1 0 0 / 0.2)" }}
            >
              ★
            </button>
          );
        })}
        {valor && <span className="ml-2 self-center text-sm text-white/60">{valor}/{max}</span>}
      </div>
    );
  }

  // Sim/Não
  if (campo.tipo === "simnao") {
    return (
      <div className="flex gap-3" id={id}>
        {["sim", "nao"].map((v) => (
          <button
            key={v} type="button"
            onClick={() => onChange(v)}
            className="flex-1 rounded-lg border py-3 font-medium text-sm transition-all"
            style={{
              background: valor === v ? "oklch(0.72 0.18 145)" : "oklch(1 0 0 / 0.06)",
              borderColor: valor === v ? "oklch(0.72 0.18 145)" : "oklch(1 0 0 / 0.2)",
              color: "#fff",
            }}
          >
            {v === "sim" ? "Sim" : "Não"}
          </button>
        ))}
      </div>
    );
  }

  // Múltipla escolha
  if (campo.tipo === "select") {
    const opcoes: string[] = Array.isArray(cfg.opcoes) ? cfg.opcoes : [];
    return (
      <div className="space-y-2" id={id}>
        {opcoes.map((op) => (
          <button
            key={op} type="button"
            onClick={() => onChange(op)}
            className="w-full rounded-lg border px-4 py-3 text-left text-sm transition-all"
            style={{
              background: valor === op ? "oklch(0.72 0.18 145 / 0.15)" : "oklch(1 0 0 / 0.04)",
              borderColor: valor === op ? "oklch(0.72 0.18 145)" : "oklch(1 0 0 / 0.2)",
              color: "#fff",
            }}
          >
            {op}
          </button>
        ))}
      </div>
    );
  }

  // Texto longo
  if (campo.tipo === "texto") {
    return (
      <Textarea
        id={id}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={campo.placeholder ?? ""}
        rows={4}
        className="bg-white/5 border-white/20 text-white placeholder:text-white/30 focus:border-white/40"
      />
    );
  }

  // Input curto (default)
  return (
    <Input
      id={id}
      value={valor}
      onChange={(e) => onChange(e.target.value)}
      placeholder={campo.placeholder ?? ""}
      className="bg-white/5 border-white/20 text-white placeholder:text-white/30 focus:border-white/40"
    />
  );
}
