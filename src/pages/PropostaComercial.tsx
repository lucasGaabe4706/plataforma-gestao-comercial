import React from "react";
import { useProposal } from "@/context/ProposalContext";
import noImage from "@/assets/products/noImage.png";

interface ResumoCalculosPDF {
  totalBruto: number;
  descontoFaixa?: number;
  bonusFidelidade?: number;
  bonusCampanha?: number;
  descontoPagamento: number;
  acrescimoPagamento?: number;
  descontoIE: number;
  subtotal: number;
  frete: number;
  freteStatus?: string;
  totalGeral: number;
}

interface PropostaProps {
  modoPDF?: boolean;
  pdfData?: {
    selectedProducts?: any[];
    clientData?: any;
    numero_proposta?: string;
    nome_vendedor?: string;
    resumoCalculos?: ResumoCalculosPDF | null;
  };
}

const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const PLACEHOLDER = noImage as unknown as string;

const resolveImgSrc = (img?: string) => {
  if (!img) return PLACEHOLDER;
  const clean = String(img).trim();
  if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
  if (clean.startsWith("/assets/")) return clean;
  if (clean.startsWith("/api/uploads/")) return `${API}${clean.replace(/^\/api/, "")}`;
  if (clean.startsWith("/uploads/")) return `${API}${clean}`;
  if (clean.startsWith("uploads/")) return `${API}/${clean}`;
  const pareceUpload = /_\d{10,}/.test(clean);
  if (pareceUpload) return `${API}/uploads/fotos/${clean.replace(/^\/+/, "")}`;
  return `${API}/uploads/fotos/${clean.replace(/^\/+/, "")}`;
};

const formatCurrency = (value: number) =>
  Number(value || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// ── Ilustração genérica de imagem ────────────────────────────────────────────
type IllustrationVariant = "landscape" | "team" | "city" | "abstract" | "chart";

const ILLUS_PALETTES: Record<IllustrationVariant, { bg: string; stroke: string; fill: string; fill2: string }> = {
  landscape: { bg: "#e8f4f8", stroke: "#4a90b8", fill: "#b8d8e8", fill2: "#7ab8d4" },
  team:       { bg: "#f0f0f8", stroke: "#6060a8", fill: "#c0c0e0", fill2: "#9090c8" },
  city:       { bg: "#f0f4e8", stroke: "#5a8a5a", fill: "#b8d4b8", fill2: "#7aac7a" },
  abstract:   { bg: "#f8f0e8", stroke: "#a87840", fill: "#e0c8a8", fill2: "#c8a870" },
  chart:      { bg: "#f0e8f8", stroke: "#8040a8", fill: "#d0b8e8", fill2: "#b080d0" },
};

const IllustrationImage = ({
  variant = "landscape",
  label = "Imagem Ilustrativa",
  className = "",
}: {
  variant?: IllustrationVariant;
  label?: string;
  className?: string;
}) => {
  const p = ILLUS_PALETTES[variant];
  return (
    <div
      className={`flex flex-col items-center justify-center overflow-hidden ${className}`}
      style={{ background: p.bg }}
    >
      {variant === "landscape" && (
        <svg aria-hidden="true" viewBox="0 0 240 140" width="180" height="105" xmlns="http://www.w3.org/2000/svg">
          <rect width="240" height="140" fill={p.bg} />
          {/* sky gradient */}
          <rect width="240" height="80" fill="#d0eaf8" />
          {/* sun */}
          <circle cx="190" cy="30" r="18" fill="#fce87c" opacity="0.9" />
          {/* mountains back */}
          <polygon points="0,85 50,35 100,85" fill={p.fill} />
          <polygon points="60,85 120,20 180,85" fill={p.fill2} />
          <polygon points="130,85 195,40 240,85" fill={p.fill} />
          {/* ground */}
          <rect y="85" width="240" height="55" fill="#c8dfc0" />
          {/* trees */}
          <polygon points="20,85 28,58 36,85" fill="#5a8a5a" />
          <polygon points="200,85 208,62 216,85" fill="#5a8a5a" />
        </svg>
      )}
      {variant === "team" && (
        <svg aria-hidden="true" viewBox="0 0 240 140" width="180" height="105" xmlns="http://www.w3.org/2000/svg">
          <rect width="240" height="140" fill={p.bg} />
          {/* background shapes */}
          <ellipse cx="120" cy="130" rx="110" ry="25" fill={p.fill} opacity="0.5" />
          {/* people silhouettes */}
          {[50, 90, 130, 170].map((x, i) => (
            <g key={x} transform={`translate(${x}, 40)`}>
              <circle cx="0" cy="0" r="14" fill={i % 2 === 0 ? p.stroke : p.fill2} />
              <rect x="-16" y="18" width="32" height="40" rx="8" fill={i % 2 === 0 ? p.fill2 : p.stroke} />
            </g>
          ))}
        </svg>
      )}
      {variant === "city" && (
        <svg aria-hidden="true" viewBox="0 0 240 140" width="180" height="105" xmlns="http://www.w3.org/2000/svg">
          <rect width="240" height="140" fill="#dce8f4" />
          {/* sky */}
          <rect width="240" height="90" fill="#d4e8f8" />
          {/* buildings */}
          <rect x="10"  y="50" width="30" height="90" fill={p.fill2} />
          <rect x="48"  y="30" width="40" height="110" fill={p.stroke} />
          <rect x="96"  y="55" width="25" height="85" fill={p.fill2} />
          <rect x="129" y="20" width="50" height="120" fill={p.stroke} />
          <rect x="187" y="45" width="35" height="95" fill={p.fill2} />
          {/* windows */}
          {[60, 75, 90].map((y) => [52, 62, 72, 82].map((x) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="6" height="8" fill="#fce87c" opacity="0.8" />
          )))}
          {[35, 52, 68, 85].map((y) => [133, 148, 163].map((x) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="8" height="10" fill="#fce87c" opacity="0.8" />
          )))}
          {/* ground */}
          <rect y="120" width="240" height="20" fill="#9ab4a0" />
        </svg>
      )}
      {variant === "abstract" && (
        <svg aria-hidden="true" viewBox="0 0 240 140" width="180" height="105" xmlns="http://www.w3.org/2000/svg">
          <rect width="240" height="140" fill={p.bg} />
          <circle cx="60"  cy="60"  r="50" fill={p.fill}  opacity="0.7" />
          <circle cx="150" cy="50"  r="40" fill={p.fill2} opacity="0.7" />
          <circle cx="110" cy="100" r="35" fill={p.stroke} opacity="0.5" />
          <circle cx="200" cy="100" r="30" fill={p.fill}  opacity="0.6" />
        </svg>
      )}
      {variant === "chart" && (
        <svg aria-hidden="true" viewBox="0 0 240 140" width="180" height="105" xmlns="http://www.w3.org/2000/svg">
          <rect width="240" height="140" fill={p.bg} />
          {/* axes */}
          <line x1="30" y1="10" x2="30"  y2="115" stroke={p.stroke} strokeWidth="2" />
          <line x1="30" y1="115" x2="225" y2="115" stroke={p.stroke} strokeWidth="2" />
          {/* bars */}
          {([[50,65,24],[90,40,24],[130,75,24],[170,50,24],[210,55,24]] as [number,number,number][]).map(
            ([x, h, w]) => (
              <rect key={x} x={x} y={115 - h} width={w} height={h} fill={p.fill2} opacity="0.85" rx="3" />
            )
          )}
          {/* trend line */}
          <polyline
            points="65,80 105,55 145,70 185,45 220,50"
            fill="none"
            stroke={p.stroke}
            strokeWidth="2.5"
            strokeDasharray="4 2"
          />
        </svg>
      )}
      <span className="mt-2 text-xs font-medium tracking-wide" style={{ color: p.stroke }}>
        {label}
      </span>
    </div>
  );
};

// ── Logotipo placeholder ──────────────────────────────────────────────────────
const LogoPlaceholder = ({ white = false, size = 90 }: { white?: boolean; size?: number }) => (
  <svg aria-hidden="true" width={size} height={size * 0.4} viewBox="0 0 90 36" xmlns="http://www.w3.org/2000/svg">
    <rect width="90" height="36" rx="6" fill={white ? "rgba(255,255,255,0.15)" : "#e8eef6"} />
    <rect x="8" y="9" width="18" height="18" rx="3" fill={white ? "rgba(255,255,255,0.8)" : "#4a90b8"} />
    <rect x="32" y="9" width="50" height="5" rx="2" fill={white ? "rgba(255,255,255,0.7)" : "#4a90b8"} />
    <rect x="32" y="17" width="38" height="4" rx="2" fill={white ? "rgba(255,255,255,0.5)" : "#94b8d0"} />
    <rect x="32" y="24" width="44" height="4" rx="2" fill={white ? "rgba(255,255,255,0.4)" : "#94b8d0"} />
  </svg>
);

// ── Lorem ipsum ───────────────────────────────────────────────────────────────
const LOREM = {
  short: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  medium: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
  long: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  clause: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum. Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium.",
};

// ── Componente principal ──────────────────────────────────────────────────────
const PropostaComercial = React.forwardRef<HTMLDivElement, PropostaProps>(
  ({ modoPDF = false, pdfData }, ref) => {
    const { selectedProducts: ctxProducts, clientData: ctxClient } = useProposal();

    const selectedProducts = modoPDF ? (pdfData?.selectedProducts ?? []) : ctxProducts;
    const clientData = modoPDF ? (pdfData?.clientData ?? {}) : ctxClient;

    const currentDate = new Date().toLocaleDateString("pt-BR");

    const totalValue = Array.isArray(selectedProducts)
      ? selectedProducts.reduce((sum, p) => sum + Number(p.total || 0), 0)
      : 0;

    const freteStatus = String((clientData as any)?.frete_status || "definido");
    const freteValor = Number((clientData as any)?.frete_valor ?? 0) || 0;
    const subtotalProdutos = totalValue;
    const totalValueComFrete =
      freteStatus === "sob_cotacao" ? subtotalProdutos : subtotalProdutos + freteValor;

    const observacoes = String((clientData as any)?.observacoes || "").trim();
    const pagamentoLabel = String((clientData as any)?.pagamento_label || "").trim();

    const numeroProposta = modoPDF
      ? pdfData?.numero_proposta || localStorage.getItem("numero_proposta") || ""
      : "";

    const nomeVendedor =
      JSON.parse(localStorage.getItem("usuario") || "{}")?.nome || "";

    const nomeVendedorFinal = modoPDF ? pdfData?.nome_vendedor || nomeVendedor : nomeVendedor;

    const resumoCalculos =
      pdfData?.resumoCalculos ??
      (modoPDF ? JSON.parse(localStorage.getItem("resumoCalculos") || "null") : null);

    return (
      <div ref={ref} className="bg-white">

        {/* ── Página 1 — Capa ── */}
        <div className="relative h-screen flex flex-col items-center justify-center page-break">
          <div
            className="absolute inset-0"
            style={{
              background: "linear-gradient(135deg, hsl(211,64%,41%) 0%, hsl(211,64%,25%) 100%)",
            }}
          >
            <div className="absolute inset-0 bg-black/20" />
            {/* padrão geométrico decorativo */}
            <svg aria-hidden="true" className="absolute inset-0 w-full h-full opacity-10" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
              <circle cx="650" cy="100" r="200" fill="none" stroke="white" strokeWidth="2"/>
              <circle cx="650" cy="100" r="300" fill="none" stroke="white" strokeWidth="1.5"/>
              <circle cx="150" cy="500" r="180" fill="none" stroke="white" strokeWidth="1.5"/>
              <polygon points="400,50 750,300 400,550 50,300" fill="none" stroke="white" strokeWidth="1"/>
            </svg>
          </div>

          {/* logo placeholder canto superior direito */}
          <div className="absolute top-8 right-8 z-10">
            <LogoPlaceholder white size={120} />
          </div>

          <div className="relative z-10 text-center px-12">
            <h1 className="text-white font-bold text-[48px] mb-4 tracking-wide">
              PROPOSTA COMERCIAL
            </h1>
            <p className="text-white/90 text-[20px] tracking-[0.2em]">
              Empresa Demonstração &amp; {clientData.nomeRazaoSocial || "Cliente"}
            </p>
          </div>

          <div className="absolute bottom-4 inset-x-0 flex justify-center border-t border-white/20 pt-4">
            <p className="text-white/70 text-sm text-center">
              www.exemplo.com.br · lorem ipsum dolor sit amet
            </p>
          </div>
        </div>

        {/* ── Página 2 — Sobre a Empresa ── */}
        <div className="min-h-screen bg-white px-12 py-10 page-break flex flex-col">
          <div className="flex-1">

            {/* imagem de ilustração principal */}
            <div className="w-full h-[280px] mb-10 rounded-xl overflow-hidden">
              <IllustrationImage
                variant="city"
                label="Sede da Empresa — Imagem Ilustrativa"
                className="w-full h-full"
              />
            </div>

            <div className="mb-10">
              <h2 className="text-[hsl(211,64%,41%)] text-3xl font-bold mb-6 text-center">
                Sobre a Empresa
              </h2>

              <div className="flex flex-col gap-5 max-w-[85%] mx-auto text-gray-700 leading-[1.6] text-justify">
                <p>
                  {LOREM.long}
                </p>
                <p>
                  <strong>Empresa Demonstração</strong> — {LOREM.medium}
                </p>
                <p>
                  {LOREM.medium}
                </p>
                <p>
                  {LOREM.medium}
                </p>
              </div>
            </div>

            <div className="mb-6">
              <h2 className="text-[hsl(211,64%,41%)] text-3xl font-bold mb-6 text-center">
                Por que nos Escolher
              </h2>

              <div className="flex flex-col gap-5 max-w-[85%] mx-auto text-gray-700 leading-[1.55] text-justify">
                <p>
                  {LOREM.long}
                </p>
                <p>
                  {LOREM.medium}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-auto flex justify-end pb-6 pr-4">
            <LogoPlaceholder size={90} />
          </div>
        </div>

        {/* ── Página 3 — Contexto e Parcerias ── */}
        <div className="min-h-screen bg-white px-12 py-10 page-break flex flex-col">
          <div className="max-w-4xl mx-auto flex-1 flex flex-col">

            <h2 className="text-center text-[hsl(211,64%,41%)] text-3xl font-bold mb-10">
              Inovação e Mercado
            </h2>
            <div className="space-y-5 text-gray-700 leading-relaxed text-justify mb-16">
              <p>{LOREM.long}</p>
              <p>{LOREM.medium}</p>
            </div>

            <h2 className="text-center text-[hsl(211,64%,41%)] text-3xl font-bold mb-10">
              Regulamentação e Normas
            </h2>
            <div className="space-y-5 text-gray-700 leading-relaxed text-justify mb-16">
              <p>{LOREM.long}</p>
            </div>

            <h2 className="text-center text-[hsl(211,64%,41%)] text-3xl font-bold mb-10">
              Qualidade em Cada Parceria
            </h2>
            <div className="space-y-5 text-gray-700 leading-relaxed text-justify mb-10">
              <p>{LOREM.medium}</p>
              <p>
                <strong>Parcerias que comprovam nosso valor</strong>
                <br />{LOREM.short}
              </p>
              <p>
                <strong>Presença nacional</strong>
                <br />{LOREM.medium}
              </p>
            </div>

            {/* grade de imagens de ilustração */}
            <div className="grid grid-cols-3 gap-6 mb-10">
              <div className="aspect-video rounded-lg shadow-md overflow-hidden">
                <IllustrationImage variant="landscape" label="Ilustração 1" className="w-full h-full" />
              </div>
              <div className="aspect-video rounded-lg shadow-md overflow-hidden">
                <IllustrationImage variant="team" label="Ilustração 2" className="w-full h-full" />
              </div>
              <div className="aspect-video rounded-lg shadow-md overflow-hidden">
                <IllustrationImage variant="abstract" label="Ilustração 3" className="w-full h-full" />
              </div>
            </div>

            <div className="mt-auto flex justify-end pb-6">
              <LogoPlaceholder size={90} />
            </div>
          </div>
        </div>

        {/* ── Página 4 — Dados da Proposta (dados reais) ── */}
        <div className="min-h-screen bg-white px-16 py-12 page-break flex flex-col">
          <h2 className="text-[hsl(211,64%,41%)] text-3xl font-bold mb-10 text-center">
            Dados da Proposta
          </h2>

          <div className="grid grid-cols-2 gap-x-12 gap-y-5 mb-10">
            <div className="border border-gray-200 rounded-lg p-4 min-h-[88px]">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-1">
                Número da Proposta
              </span>
              <p className="font-medium">{numeroProposta || "—"}</p>
            </div>

            <div className="border border-gray-200 rounded-lg p-4 min-h-[88px]">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-1">
                Responsável
              </span>
              <p className="font-medium">{nomeVendedorFinal || "—"}</p>
            </div>

            <div className="border border-gray-200 rounded-lg p-4 min-h-[88px]">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-1">
                Nome / Razão Social
              </span>
              <p className="text-gray-900 font-medium">{clientData.nomeRazaoSocial || "—"}</p>
            </div>

            <div className="border border-gray-200 rounded-lg p-4 min-h-[88px]">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-1">
                CNPJ
              </span>
              <p className="text-gray-900 font-medium">{clientData.cpfCnpj || "—"}</p>
            </div>

            <div className="border border-gray-200 rounded-lg p-4 min-h-[88px]">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-1">
                Data
              </span>
              <p className="text-gray-900 font-medium">{currentDate}</p>
            </div>

            <div className="border border-gray-200 rounded-lg p-4 min-h-[88px]">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-1">
                Validade
              </span>
              <p className="text-gray-900 font-medium">15 dias</p>
            </div>

            <div className="border border-gray-200 rounded-lg p-4 min-h-[88px]">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-1">
                Frete
              </span>
              <p className="text-gray-900 font-medium">
                {(clientData as any).frete || "CIF"}
              </p>
              <p className="text-sm text-gray-500">
                Valor do frete:{" "}
                {freteStatus === "sob_cotacao"
                  ? "Sob cotação"
                  : `R$ ${formatCurrency(freteValor)}`}
              </p>
            </div>

            <div className="border border-gray-200 rounded-lg p-4 min-h-[88px]">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-1">
                Total
              </span>
              <p className="text-gray-900 font-bold text-lg">
                R$ {formatCurrency(totalValueComFrete)}
              </p>
              {freteStatus === "sob_cotacao" && (
                <p className="text-xs text-amber-700 mt-1">
                  Total sem frete. Valor sujeito à cotação.
                </p>
              )}
              {pagamentoLabel && (
                <p className="text-xs text-gray-500 mt-1">{pagamentoLabel}</p>
              )}
            </div>
          </div>

          {observacoes && (
            <div className="mt-6 border border-gray-200 rounded-lg p-5">
              <span className="text-[hsl(211,64%,41%)] text-xs font-semibold block mb-2">
                Observações
              </span>
              <p className="text-gray-700 whitespace-pre-line text-sm leading-relaxed">
                {observacoes}
              </p>
            </div>
          )}

          <div className="mt-auto flex justify-end pb-6 pr-4">
            <LogoPlaceholder size={90} />
          </div>
        </div>

        {/* ── Página 5 — Produtos e Cálculos (dados reais) ── */}
        <div className="min-h-screen bg-white px-16 py-12 page-break flex flex-col">
          <div className="mb-10">
            <h3 className="text-[hsl(211,64%,41%)] text-2xl font-bold mb-4 text-center">
              RESUMO DOS PRODUTOS
            </h3>

            <div className="overflow-hidden border border-gray-200 rounded-lg">
              <table className="w-full">
                <thead className="bg-[hsl(211,64%,41%)] text-white">
                  <tr>
                    <th className="px-4 py-3 text-left text-sm font-semibold">PN</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold">Foto</th>
                    <th className="px-4 py-3 text-left text-sm font-semibold">Descrição</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold">Prazo</th>
                    <th className="px-4 py-3 text-center text-sm font-semibold">Qtd</th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">Valor Unitário</th>
                  </tr>
                </thead>

                <tbody>
                  {selectedProducts.length > 0 ? (
                    selectedProducts.map((product, index) => (
                      <tr
                        key={product.id || index}
                        className={index % 2 === 0 ? "bg-white" : "bg-gray-50"}
                      >
                        <td className="px-4 py-3 text-sm border-t border-gray-200">
                          {product.PartNumber}
                        </td>
                        <td className="px-4 py-3 text-sm border-t border-gray-200">
                          <div className="w-16 h-12 rounded-md overflow-hidden border border-gray-200 bg-white flex items-center justify-center">
                            <img
                              src={resolveImgSrc(product.Imagem)}
                              alt={product.Nome || "Produto"}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (img.dataset.fallback === "1") return;
                                img.dataset.fallback = "1";
                                img.onerror = null;
                                img.src = PLACEHOLDER;
                              }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm border-t border-gray-200">
                          {product.Descricao}
                        </td>
                        <td className="px-4 py-3 text-sm text-center border-t border-gray-200">
                          {product.prazo}
                        </td>
                        <td className="px-4 py-3 text-sm text-center border-t border-gray-200">
                          {product.quantidade}
                        </td>
                        <td className="px-4 py-3 text-sm text-right border-t border-gray-200">
                          R$ {formatCurrency(product.valorUnitario || 0)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Nenhum produto adicionado
                      </td>
                    </tr>
                  )}

                  <tr className="bg-[hsl(211,64%,95%)] font-bold">
                    <td colSpan={5} className="px-4 py-4 text-right text-[hsl(211,64%,41%)]">
                      VALOR TOTAL:
                    </td>
                    <td className="px-4 py-4 text-right text-[hsl(211,64%,41%)] text-lg">
                      R$ {formatCurrency(totalValueComFrete)}
                    </td>
                  </tr>

                  {freteStatus === "sob_cotacao" && (
                    <tr className="bg-amber-50">
                      <td colSpan={6} className="px-4 py-3 text-sm text-amber-800 border-t border-amber-200">
                        Frete sob cotação. O valor final da proposta poderá ser ajustado após definição do frete.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {modoPDF && resumoCalculos && (
            <div className="mt-8 border border-gray-200 rounded-lg p-6 w-full">
              <h3 className="text-[hsl(211,64%,41%)] text-xl font-bold mb-4">
                Resumo dos Cálculos
              </h3>
              <div className="space-y-2 text-sm [&>div]:grid [&>div]:grid-cols-[1fr_auto] [&>div]:gap-6">
                <div>
                  <span>Total bruto</span>
                  <span>R$ {formatCurrency(resumoCalculos.totalBruto)}</span>
                </div>
                {Number(resumoCalculos.descontoFaixa || 0) > 0 && (
                  <div>
                    <span>Desconto faixa</span>
                    <span>- R$ {formatCurrency(resumoCalculos.descontoFaixa || 0)}</span>
                  </div>
                )}
                {Number(resumoCalculos.bonusFidelidade || 0) > 0 && (
                  <div>
                    <span>Fidelidade</span>
                    <span>- R$ {formatCurrency(resumoCalculos.bonusFidelidade || 0)}</span>
                  </div>
                )}
                {Number(resumoCalculos.bonusCampanha || 0) > 0 && (
                  <div>
                    <span>Campanha</span>
                    <span>- R$ {formatCurrency(resumoCalculos.bonusCampanha || 0)}</span>
                  </div>
                )}
                {Number(resumoCalculos.descontoPagamento || 0) > 0 && (
                  <div>
                    <span>Desconto forma de pagamento</span>
                    <span>- R$ {formatCurrency(resumoCalculos.descontoPagamento)}</span>
                  </div>
                )}
                {Number(resumoCalculos.acrescimoPagamento || 0) > 0 && (
                  <div>
                    <span>Acréscimo forma de pagamento</span>
                    <span>+ R$ {formatCurrency(resumoCalculos.acrescimoPagamento || 0)}</span>
                  </div>
                )}
                {Number(resumoCalculos.descontoIE || 0) > 0 && (
                  <div>
                    <span>Desconto IE</span>
                    <span>- R$ {formatCurrency(resumoCalculos.descontoIE)}</span>
                  </div>
                )}
                <div className="border-t pt-2 mt-2">
                  <span>Subtotal</span>
                  <span>R$ {formatCurrency(resumoCalculos.subtotal)}</span>
                </div>
                <div>
                  <span>Frete</span>
                  <span>
                    {resumoCalculos.freteStatus === "sob_cotacao"
                      ? "Sob cotação"
                      : `R$ ${formatCurrency(resumoCalculos.frete)}`}
                  </span>
                </div>
                <div className="font-bold text-lg border-t pt-2 mt-2 text-[hsl(211,64%,41%)]">
                  <span>Total Geral</span>
                  <span>R$ {formatCurrency(resumoCalculos.totalGeral)}</span>
                </div>
              </div>
            </div>
          )}

          <div className="mt-auto flex justify-end pb-6 pr-4">
            <LogoPlaceholder size={90} />
          </div>
        </div>

        {/* ── Página 6 — Termos e Condições (lorem ipsum) ── */}
        <div className="min-h-screen bg-white px-16 py-12 page-break text-justify">
          <h2 className="text-[hsl(211,64%,41%)] text-3xl font-bold mb-8 text-center">
            Termos e Condições Comerciais
          </h2>

          <div className="space-y-4 text-gray-700 leading-relaxed mb-12 text-justify">
            {[
              "Validade da Proposta",
              "Confirmação do Pedido",
              "Armazenagem e Retirada",
              "Cancelamento",
              "Garantia",
              "Instalação e Responsabilidade Técnica",
              "Frete e Seguro",
            ].map((title, i) => (
              <p key={title}>
                <strong>{i + 1}. Cláusula de {title}</strong>
                <br />
                {LOREM.clause}
              </p>
            ))}

            <div className="mt-auto flex justify-end pb-6 pr-4">
              <LogoPlaceholder size={90} />
            </div>

            <br />

            {[
              "Reserva de Propriedade",
              "Alterações e Ajustes",
              "Aceite e Ciência",
              "Legislação e Foro",
              "Confidencialidade",
              "Impostos e Taxas",
              "Propriedade Intelectual",
              "Análise e Aprovação Financeira",
            ].map((title, i) => (
              <p key={title}>
                <strong>{i + 8}. Cláusula de {title}</strong>
                <br />
                {LOREM.clause}
              </p>
            ))}
          </div>

          <div className="h-px bg-gray-300 my-12" />

          <div className="mb-16">
            <h3 className="text-[hsl(211,64%,41%)] text-2xl font-bold mb-8">
              Aceite
            </h3>
            <div className="mb-8">
              <p className="text-gray-700 mb-2">Lorem Ipsum, {currentDate}</p>
            </div>
            <div className="mt-16">
              <div className="border-t-2 border-gray-400 w-96 mb-2" />
              <p className="text-gray-600 text-sm">Assinatura do Contratante</p>
            </div>
          </div>

          <div className="mt-auto flex justify-end pb-6 pr-4">
            <LogoPlaceholder size={90} />
          </div>
        </div>

        <style>{`
          .page-break { page-break-after: always; }
          .page-break-before { page-break-before: always; break-before: page; }
          @media print {
            .page-break { page-break-after: always; }
            .page-break-before { page-break-before: always; break-before: page; }
          }
          p, .text-gray-700, .leading-relaxed { text-align: justify; }
        `}</style>
      </div>
    );
  },
);

PropostaComercial.displayName = "PropostaComercial";
export default PropostaComercial;
