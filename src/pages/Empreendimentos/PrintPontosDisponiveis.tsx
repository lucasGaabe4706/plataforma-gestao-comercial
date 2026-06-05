import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";

type Ponto = {
  id: number;
  empreendimento_nome: string;
  codigo_sap: string | null;
  nome: string | null;
  cidade: string | null;
  uf: string | null;
  endereco: string | null;
  concessionaria_energia: string | null;
  cpo_nome: string | null;
  responsavel: string | null;
  vendedor_nome: string | null;
  valor_aluguel: number | null;
};

const BRL = (v: number | null) =>
  v == null ? "—" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);

export default function PrintPontosDisponiveis() {
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroEmp, setFiltroEmp]     = useState<string>("");
  const [filtroCidade, setFiltroCidade] = useState<string>("");

  useEffect(() => {
    // Filtros passados via localStorage pelo puppeteer
    setFiltroEmp(localStorage.getItem("pdf_filtro_emp") ?? "");
    setFiltroCidade(localStorage.getItem("pdf_filtro_cidade") ?? "");

    async function carregar() {
      try {
        const params = new URLSearchParams({ status_ponto: "disponivel_para_venda" });
        const empId = localStorage.getItem("pdf_filtro_emp_id");
        if (empId) params.set("id_empreendimento", empId);

        const data = await apiFetch(`/api/empreendimentos/pontos?${params}`);
        if (!data?.ok) return;

        let lista: Ponto[] = data.pontos;

        const cidade = localStorage.getItem("pdf_filtro_cidade") ?? "";
        if (cidade) {
          const q = cidade.toLowerCase();
          lista = lista.filter((p) => p.cidade?.toLowerCase().includes(q));
        }

        setPontos(lista);
      } finally {
        setLoading(false);
      }
    }
    carregar();
  }, []);

  const dataGeracao = new Date().toLocaleDateString("pt-BR", {
    day: "2-digit", month: "long", year: "numeric",
  });

  if (loading) return <div style={{ padding: 40, fontFamily: "sans-serif" }}>Carregando...</div>;

  return (
    <div style={{ fontFamily: "Arial, sans-serif", fontSize: 11, color: "#111", background: "#fff", padding: "20mm 15mm" }}>

      {/* Cabeçalho */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24, borderBottom: "2px solid #0d9488", paddingBottom: 12 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#0d9488", letterSpacing: -0.5 }}>
            Pontos Disponíveis para Venda
          </div>
          <div style={{ fontSize: 10, color: "#555", marginTop: 4 }}>
            {filtroEmp && <span>Empreendimento: <strong>{filtroEmp}</strong> · </span>}
            {filtroCidade && <span>Cidade: <strong>{filtroCidade}</strong> · </span>}
            Gerado em {dataGeracao}
          </div>
        </div>
        <div style={{ fontSize: 10, color: "#555", textAlign: "right" }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: "#0d9488" }}>HubOS</div>
          <div>{pontos.length} ponto{pontos.length !== 1 ? "s" : ""}</div>
        </div>
      </div>

      {/* Tabela */}
      {pontos.length === 0 ? (
        <p style={{ color: "#666", textAlign: "center", marginTop: 40 }}>
          Nenhum ponto disponível com os filtros aplicados.
        </p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "#0d9488", color: "#fff" }}>
              {["Empreendimento", "Código SAP", "Nome / Local", "Cidade", "UF", "Concessionária", "CPO", "Aluguel/mês"].map((h) => (
                <th key={h} style={{ padding: "6px 8px", textAlign: "left", fontSize: 9, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5 }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pontos.map((p, i) => (
              <tr key={p.id} style={{ background: i % 2 === 0 ? "#fff" : "#f0fdfa", borderBottom: "1px solid #e5e7eb" }}>
                <td style={td}>{p.empreendimento_nome}</td>
                <td style={{ ...td, fontFamily: "monospace", fontSize: 9, color: "#555" }}>{p.codigo_sap ?? "—"}</td>
                <td style={{ ...td, maxWidth: 160 }}>{p.nome ?? "—"}</td>
                <td style={td}>{p.cidade ?? "—"}</td>
                <td style={td}>{p.uf ?? "—"}</td>
                <td style={td}>{p.concessionaria_energia ?? "—"}</td>
                <td style={td}>{p.cpo_nome ?? "—"}</td>
                <td style={{ ...td, fontWeight: 600, textAlign: "right" }}>{BRL(p.valor_aluguel)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: "2px solid #0d9488" }}>
              <td colSpan={7} style={{ padding: "6px 8px", fontSize: 10, color: "#555" }}>
                Total: {pontos.length} ponto{pontos.length !== 1 ? "s" : ""}
              </td>
              <td style={{ padding: "6px 8px", fontWeight: 700, textAlign: "right" }}>
                {BRL(pontos.reduce((s, p) => s + (p.valor_aluguel ?? 0), 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      )}

      <div style={{ marginTop: 32, fontSize: 9, color: "#aaa", borderTop: "1px solid #e5e7eb", paddingTop: 8 }}>
        Documento gerado pelo Hub de Vendas HubOS · Confidencial
      </div>
    </div>
  );
}

const td: React.CSSProperties = { padding: "5px 8px", fontSize: 10, verticalAlign: "top" };
