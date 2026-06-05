import { useState, type CSSProperties } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TicketForm } from "./TicketForm";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Stethoscope,
  Truck,
  Wrench,
  ShieldCheck,
  Award,
  Zap,
} from "lucide-react";
const logoWhite = "/assets/hubos-logo-white.svg";
import chargerImg from "@/assets/lscompany-factory.jpg";

// ── Inline CSS constants ──────────────────────────────────────────────────────
const HERO_GRADIENT = [
  "radial-gradient(ellipse at 20% 0%, oklch(0.35 0.18 260 / 0.9), transparent 60%)",
  "radial-gradient(ellipse at 90% 30%, oklch(0.55 0.20 220 / 0.55), transparent 60%)",
  "linear-gradient(160deg, oklch(0.14 0.04 255) 0%, oklch(0.10 0.03 250) 60%, oklch(0.08 0.02 250) 100%)",
].join(", ");

const GRID_TECH: CSSProperties = {
  backgroundImage:
    "linear-gradient(to right, oklch(1 0 0 / 0.06) 1px, transparent 1px), linear-gradient(to bottom, oklch(1 0 0 / 0.06) 1px, transparent 1px)",
  backgroundSize: "56px 56px",
};

const TECH_GRAD = "linear-gradient(135deg, oklch(0.55 0.20 220), oklch(0.72 0.18 145))";
const ACCENT = "oklch(0.72 0.18 145)";
const SHADOW_GLOW =
  "0 0 0 1px oklch(0.72 0.16 220 / 0.25), 0 20px 60px -10px oklch(0.55 0.20 220 / 0.45)";
// ─────────────────────────────────────────────────────────────────────────────

const journey = [
  {
    Icon: ClipboardCheck,
    title: "1. Você abre o chamado",
    text: "Em poucos minutos, sem cadastro. Descreva o que está acontecendo e anexe evidências do equipamento.",
  },
  {
    Icon: Stethoscope,
    title: "2. Avaliação técnica remota",
    text: "Nosso time entra em contato, analisa evidências, log de erros e conduz testes guiados para diagnosticar a causa.",
  },
  {
    Icon: Truck,
    title: "3. Logística de atendimento",
    text: "Se houver necessidade de troca de peças, organizamos o envio e mobilizamos nosso técnico ou um parceiro local homologado.",
  },
  {
    Icon: Wrench,
    title: "4. Intervenção em campo",
    text: "Atendimento presencial executado com procedimento padronizado, peças originais e relatório técnico completo.",
  },
  {
    Icon: CheckCircle2,
    title: "5. Validação e fechamento",
    text: "Realizamos testes de funcionamento e só encerramos o chamado depois de confirmar, com o cliente, que o problema foi resolvido.",
  },
];

const certs = [
  "OCPP 1.6J — Aliança OCA",
  "CE",
  "CB",
  "WEEE",
  "UKCA",
  "TR25",
  "AZE — TÜV Rheinland",
  "State Grid 16949",
];

export default function AbrirChamado() {
  const [created, setCreated] = useState<{ id: number; code: string } | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ backgroundColor: "oklch(0.10 0.03 250)" }}>

      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <header className="relative overflow-hidden" style={{ backgroundImage: HERO_GRADIENT }}>
        <div className="absolute inset-0 pointer-events-none opacity-40" style={GRID_TECH} />
        <div
          className="absolute -top-40 -right-40 h-[420px] w-[420px] rounded-full blur-3xl pointer-events-none"
          style={{ background: "oklch(0.55 0.20 220 / 0.30)" }}
        />
        <div
          className="absolute -bottom-32 -left-20 h-[360px] w-[360px] rounded-full blur-3xl pointer-events-none"
          style={{ background: "oklch(0.72 0.18 145 / 0.20)" }}
        />

        {/* Nav */}
        <div className="relative mx-auto max-w-7xl px-6 py-5 flex items-center justify-between">
          <img src={logoWhite} alt="HubOS" className="h-9 w-auto" />
          <nav className="hidden md:flex items-center gap-6 text-sm text-white/80">
            <a href="#jornada" className="hover:text-white transition-colors">Jornada de atendimento</a>
            <a href="#homologacoes" className="hover:text-white transition-colors">Homologações</a>
            <a href="#certificacoes" className="hover:text-white transition-colors">Certificações</a>
            <a href="#login" className="hover:text-white transition-colors">Acesso restrito</a>
          </nav>
        </div>

        {/* Hero grid */}
        <div className="relative mx-auto max-w-7xl px-6 pt-10 pb-24 grid lg:grid-cols-[1.1fr_1fr] gap-10 items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 backdrop-blur px-3 py-1 text-xs uppercase tracking-[0.18em] text-white/80">
              <span
                className="h-2 w-2 rounded-full animate-pulse"
                style={{ background: ACCENT }}
              />
              Pós-venda oficial LS Company · Brasil
            </span>

            <h1 className="mt-5 text-4xl md:text-5xl lg:text-6xl font-bold leading-[1.05]">
              Eletromobilidade <br />
              com{" "}
              <span
                style={{
                  backgroundImage: TECH_GRAD,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                suporte técnico
              </span>{" "}
              de verdade.
            </h1>

            <p className="mt-5 text-lg text-white/70 max-w-xl">
              Cuidamos de cada carregador LS Company instalado no Brasil com diagnóstico
              remoto, logística de peças e atendimento em campo — tudo conduzido por
              uma equipe própria, com prazo monitorado e total transparência.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#form">
                <Button
                  size="lg"
                  style={{ background: ACCENT, color: "#fff", boxShadow: SHADOW_GLOW }}
                  className="hover:opacity-90"
                >
                  Abrir um chamado <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </a>
              <a href="#jornada">
                <Button
                  size="lg"
                  variant="outline"
                  className="bg-white/5 border-white/20 text-white hover:bg-white/10"
                >
                  Como funciona
                </Button>
              </a>
            </div>

            <div className="mt-10 grid grid-cols-2 gap-6 max-w-md">
              <Stat value="100%" label="Tickets com responsável" />
              <Stat value="BR" label="Estoque local de peças" />
            </div>
          </div>

          {/* Charger image */}
          <div className="relative">
            <div className="relative mx-auto w-full max-w-md">
              <div
                className="absolute inset-0 -z-10 rounded-[2rem] blur-3xl opacity-30"
                style={{ backgroundImage: TECH_GRAD }}
              />
              <div
                className="relative rounded-[2rem] border border-white/10 bg-white/5 backdrop-blur-xl p-6"
                style={{ boxShadow: SHADOW_GLOW }}
              >
                <img
                  src={chargerImg}
                  alt="Carregador EV LS Company"
                  className="mx-auto h-[420px] w-full object-cover rounded-2xl drop-shadow-[0_30px_50px_rgba(0,0,0,0.45)]"
                  loading="eager"
                />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ── Jornada ─────────────────────────────────────────────────────────── */}
      <section id="jornada" className="relative py-24">
        <div className="absolute inset-0 pointer-events-none opacity-[0.07]" style={GRID_TECH} />
        <div className="relative mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <span className="text-xs uppercase tracking-[0.2em]" style={{ color: ACCENT }}>
              Sua jornada
            </span>
            <h2 className="mt-3 text-3xl md:text-4xl font-bold">
              Do primeiro contato à confirmação de que está tudo funcionando.
            </h2>
            <p className="mt-4 text-white/70 text-lg">
              Você não fica no escuro. Cada etapa tem responsável, prazo e comunicação
              direta — e o chamado só é encerrado depois que <em>você</em> confirma a
              resolução.
            </p>
          </div>

          <ol className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-5">
            {journey.map(({ Icon, title, text }, i) => (
              <li
                key={title}
                className="relative rounded-2xl border border-white/10 bg-white/[0.03] p-6 hover:bg-white/[0.06] transition-colors"
              >
                <div
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-white"
                  style={{ backgroundImage: TECH_GRAD }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm text-white/65 leading-relaxed">{text}</p>
                {i < journey.length - 1 && (
                  <span
                    className="hidden lg:block absolute top-10 -right-3 h-px w-6"
                    style={{
                      background: `linear-gradient(to right, ${ACCENT}99, transparent)`,
                    }}
                  />
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Homologações ────────────────────────────────────────────────────── */}
      <section
        id="homologacoes"
        className="relative py-24 border-y border-white/5 bg-white/[0.02]"
      >
        <div className="mx-auto max-w-7xl px-6 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="text-xs uppercase tracking-[0.2em]" style={{ color: ACCENT }}>
              Homologações no Brasil
            </span>
            <h2 className="mt-3 text-3xl md:text-4xl font-bold">
              Aprovados por quem move a eletromobilidade brasileira.
            </h2>
            <p className="mt-4 text-white/70 text-lg">
              Os carregadores LS Company são homologados no Brasil pela{" "}
              <strong className="text-white">Volkswagen Caminhões e Ônibus</strong>, pela{" "}
              <strong className="text-white">Eletra</strong> e pela{" "}
              <strong className="text-white">Mercedes-Benz</strong> — referências nacionais
              em transporte elétrico.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {["Volkswagen Caminhões e Ônibus", "Eletra", "Mercedes-Benz"].map((name) => (
              <Card
                key={name}
                className="border-white/10 text-white p-6 flex flex-col items-start gap-3 transition-colors"
                style={{ background: "oklch(1 0 0 / 0.04)" }}
              >
                <div
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg"
                  style={{ background: `${ACCENT}26`, color: ACCENT }}
                >
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <p className="font-semibold leading-tight">{name}</p>
                <span className="text-xs uppercase tracking-wider text-white/50">Homologado</span>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── Linha de produtos + Certificações ──────────────────────────────── */}
      <section id="certificacoes" className="relative py-24">
        <div className="mx-auto max-w-7xl px-6 grid lg:grid-cols-2 gap-12">
          <div>
            <span className="text-xs uppercase tracking-[0.2em]" style={{ color: ACCENT }}>
              Linha LS Company
            </span>
            <h2 className="mt-3 text-3xl md:text-4xl font-bold">
              Conformidade global, do portátil ao DC de alta potência.
            </h2>
            <p className="mt-4 text-white/70 text-lg">
              O portfólio LS Company atende padrões internacionais e cobre toda a operação de
              recarga:{" "}
              <strong className="text-white">carregamento portátil</strong>,{" "}
              <strong className="text-white">smart residencial</strong> e{" "}
              <strong className="text-white">DC de alta potência</strong> para uso
              comercial.
            </p>
            <div className="mt-8 space-y-3">
              {[
                { t: "Portátil", d: "Mobilidade total para o motorista." },
                { t: "Smart residencial", d: "Recarga inteligente em casa, conectada à energia do imóvel." },
                { t: "DC alta potência", d: "Operações comerciais, frotas e corredores de recarga." },
              ].map((p) => (
                <div
                  key={p.t}
                  className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4"
                >
                  <Zap className="mt-0.5 h-5 w-5 shrink-0" style={{ color: ACCENT }} />
                  <div>
                    <p className="font-semibold">{p.t}</p>
                    <p className="text-sm text-white/65">{p.d}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <span className="text-xs uppercase tracking-[0.2em]" style={{ color: ACCENT }}>
              Certificações
            </span>
            <h3 className="mt-3 text-2xl md:text-3xl font-bold">
              Certificados pelas principais autoridades técnicas.
            </h3>
            <p className="mt-3 text-white/70">
              Certificação OCPP 1.6J pela Aliança OCA, CE, CB, WEEE, UKCA, TR25 e AZE pelo
              TÜV Rheinland da Alemanha, além da certificação State Grid 16949.
            </p>
            <ul className="mt-6 grid grid-cols-2 gap-3">
              {certs.map((c) => (
                <li
                  key={c}
                  className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-sm"
                >
                  <Award className="h-4 w-4 shrink-0" style={{ color: ACCENT }} />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── CTA ─────────────────────────────────────────────────────────────── */}
      <section
        id="login"
        className="relative py-24 bg-white/[0.02] border-t border-white/5"
      >
        <div className="mx-auto max-w-7xl px-6 text-center">
          <h2 className="text-3xl md:text-4xl font-bold">Precisa de suporte agora?</h2>
          <p className="mt-4 text-white/70 text-lg max-w-xl mx-auto">
            Abra um chamado online e receba um código de acompanhamento. Sem cadastro,
            sem login. Nosso time inicia a triagem assim que o ticket entra na fila.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href="#form">
              <Button
                size="lg"
                style={{ background: ACCENT, color: "#fff" }}
                className="hover:opacity-90"
              >
                Abrir chamado agora <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </a>
          </div>
        </div>
      </section>

      {/* ── Ticket Form ─────────────────────────────────────────────────────── */}
      <section
        id="form"
        className="relative py-24 border-t border-white/5"
        style={GRID_TECH}
      >
        <div className="relative mx-auto max-w-4xl px-6">
          <div className="mb-8">
            <span className="text-xs uppercase tracking-[0.2em]" style={{ color: ACCENT }}>
              Suporte técnico
            </span>
            <h2 className="mt-3 text-3xl md:text-4xl font-bold">Abrir chamado</h2>
            <p className="mt-3 text-white/70 text-lg">
              Conte o que está acontecendo com seu equipamento. Quanto mais detalhes e
              evidências, mais rápido conseguimos resolver.
            </p>
          </div>

          {created ? (
            <Card className="p-8 text-center shadow-sm bg-white text-foreground">
              <CheckCircle2 className="mx-auto h-12 w-12 text-green-500" />
              <h2 className="mt-4 text-2xl font-bold">Chamado aberto!</h2>
              <p className="mt-2 text-muted-foreground">Seu código de acompanhamento é</p>
              <p className="mt-2 font-mono text-3xl font-bold text-primary">{created.code}</p>
              <p className="mt-4 text-sm text-muted-foreground">
                Em breve nossa equipe entrará em contato.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Button onClick={() => setCreated(null)}>Abrir outro chamado</Button>
                <Button variant="outline" asChild>
                  <a href="/">Voltar ao início</a>
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="p-6 md:p-8 shadow-sm bg-white text-foreground">
              <TicketForm source="cliente" onCreated={(id, code) => setCreated({ id, code })} />
            </Card>
          )}
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <footer className="mx-auto max-w-7xl px-6 py-10 text-sm text-white/50">
        © {new Date().getFullYear()} LS Company — HubOS. Todos os direitos reservados.
      </footer>

      {/* ── WhatsApp flutuante ──────────────────────────────────────────────── */}
      <a
        href="https://wa.me/5511957702758"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Fale conosco pelo WhatsApp"
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-110 active:scale-95"
        style={{ backgroundColor: "#25D366" }}
      >
        <svg viewBox="0 0 24 24" fill="white" className="h-7 w-7">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      </a>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="text-2xl font-bold text-white">{value}</div>
      <div className="text-xs uppercase tracking-wider text-white/55 mt-1">{label}</div>
    </div>
  );
}
