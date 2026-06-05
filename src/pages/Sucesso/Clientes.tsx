import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import {
  Search, Send, Copy, Check, UserPlus,
  ChevronLeft, ChevronRight, ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type Cliente = {
  id_cliente: number; nome: string; cpf_cnpj: string;
  telefone: string | null; email: string | null;
};
type Template = { id: number; nome: string };

const APP_URL = window.location.origin;
const PAGE_SIZE = 50;

function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r.toLocaleDateString("pt-BR");
}

export default function Clientes() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [total, setTotal] = useState(0);
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);
  const [templates, setTemplates] = useState<Template[]>([]);

  // Modal envio NPS
  const [modalCliente, setModalCliente] = useState<Cliente | null>(null);
  const [templateSelecionado, setTemplateSelecionado] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [linkGerado, setLinkGerado] = useState<string | null>(null);
  const [linkExpira, setLinkExpira] = useState("");
  const [copiado, setCopiado] = useState(false);

  // Modal cadastro
  const [modalCadastrar, setModalCadastrar] = useState(false);
  const [cadastrando, setCadastrando] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoCpfCnpj, setNovoCpfCnpj] = useState("");
  const [novoTelefone, setNovoTelefone] = useState("");
  const [novoEmail, setNovoEmail] = useState("");

  async function carregar(q = "", pg = 1) {
    const data = await apiFetch(
      `/api/sucesso/clientes?q=${encodeURIComponent(q)}&page=${pg}&limit=${PAGE_SIZE}`
    );
    if (data?.ok) { setClientes(data.clientes ?? []); setTotal(data.total ?? 0); }
  }

  async function carregarTemplates() {
    const data = await apiFetch("/api/sucesso/templates");
    if (data?.ok) setTemplates(data.templates ?? []);
  }

  useEffect(() => { carregar(); carregarTemplates(); }, []);

  const buscaRef = useRef(false);
  useEffect(() => {
    if (!buscaRef.current) { buscaRef.current = true; return; }
    const pg = 1;
    setPagina(pg);
    const t = setTimeout(() => carregar(busca, pg), 300);
    return () => clearTimeout(t);
  }, [busca]);

  function mudarPagina(nova: number) {
    setPagina(nova);
    carregar(busca, nova);
  }

  async function enviarNPS() {
    if (!templateSelecionado || !modalCliente) return;
    setEnviando(true);
    const data = await apiFetch("/api/sucesso/envios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        template_id: Number(templateSelecionado),
        cliente_id: modalCliente.id_cliente,
      }),
    });
    setEnviando(false);
    if (!data?.ok) return toast.error(data?.error ?? "Erro ao gerar link.");
    setLinkExpira(addDays(new Date(), 15));
    setLinkGerado(`${APP_URL}/nps/${data.slug}`);
  }

  function copiar() {
    if (!linkGerado) return;
    navigator.clipboard.writeText(linkGerado).catch(() => {
      const el = document.createElement("textarea");
      el.value = linkGerado;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    });
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  function fecharModal() {
    setModalCliente(null);
    setTemplateSelecionado("");
    setLinkGerado(null);
    setLinkExpira("");
    setCopiado(false);
  }

  async function cadastrarCliente(e: React.FormEvent) {
    e.preventDefault();
    if (!novoNome.trim() || !novoCpfCnpj.trim())
      return toast.error("Nome e CPF/CNPJ são obrigatórios.");
    setCadastrando(true);
    const data = await apiFetch("/api/sucesso/clientes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: novoNome.trim(),
        cpf_cnpj: novoCpfCnpj.trim(),
        telefone: novoTelefone.trim() || null,
        email: novoEmail.trim() || null,
      }),
    });
    setCadastrando(false);
    if (!data?.ok) return toast.error(data?.error ?? "Erro ao cadastrar.");
    toast.success("Cliente cadastrado com sucesso.");
    setModalCadastrar(false);
    setNovoNome(""); setNovoCpfCnpj(""); setNovoTelefone(""); setNovoEmail("");
    carregar(busca, pagina);
  }

  const totalPaginas = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="p-6 md:p-10">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Clientes</h1>
          <p className="text-muted-foreground">
            {total} cliente{total !== 1 ? "s" : ""} na base · Envie NPS diretamente por link.
          </p>
        </div>
        <Button onClick={() => setModalCadastrar(true)}>
          <UserPlus className="mr-2 h-4 w-4" /> Cadastrar Cliente
        </Button>
      </div>

      <div className="mb-4 relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Buscar por nome, CPF/CNPJ ou e-mail..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3 text-left font-medium">Razão Social / Nome</th>
              <th className="px-4 py-3 text-left font-medium">CPF / CNPJ</th>
              <th className="px-4 py-3 text-left font-medium">Telefone</th>
              <th className="px-4 py-3 text-left font-medium">E-mail</th>
              <th className="px-4 py-3 text-right font-medium">Ação</th>
            </tr>
          </thead>
          <tbody>
            {clientes.map((c) => (
              <tr key={c.id_cliente} className="border-t hover:bg-muted/20">
                <td className="px-4 py-3 font-medium">{c.nome}</td>
                <td className="px-4 py-3 font-mono text-xs">{c.cpf_cnpj}</td>
                <td className="px-4 py-3 text-muted-foreground">{c.telefone ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{c.email ?? "—"}</td>
                <td className="px-4 py-3 text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setModalCliente(c)}
                    disabled={templates.length === 0}
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" /> Enviar NPS
                  </Button>
                </td>
              </tr>
            ))}
            {clientes.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                  Nenhum cliente encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Paginação */}
      {totalPaginas > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Página {pagina} de {totalPaginas} · {total} clientes
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline" size="sm"
              disabled={pagina === 1}
              onClick={() => mudarPagina(pagina - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-8 text-center font-medium text-foreground">{pagina}</span>
            <Button
              variant="outline" size="sm"
              disabled={pagina === totalPaginas}
              onClick={() => mudarPagina(pagina + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {templates.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">
          Nenhum modelo de NPS criado ainda. Crie um em <strong>Modelos de NPS</strong> primeiro.
        </p>
      )}

      {/* ── Modal envio NPS ─────────────────────────────────────────── */}
      <Dialog open={!!modalCliente} onOpenChange={(v) => !v && fecharModal()}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Enviar NPS</DialogTitle>
          </DialogHeader>

          {!linkGerado ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/40 px-4 py-3">
                <p className="font-medium text-sm">{modalCliente?.nome}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{modalCliente?.cpf_cnpj}</p>
              </div>
              <div className="space-y-1.5">
                <Label>Modelo de NPS</Label>
                <Select value={templateSelecionado} onValueChange={setTemplateSelecionado}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um modelo..." />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>{t.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                className="w-full"
                disabled={!templateSelecionado || enviando}
                onClick={enviarNPS}
              >
                {enviando ? "Gerando link..." : "Gerar link"}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <Badge className="bg-green-50 text-green-700 border-green-200" variant="outline">
                Link gerado com sucesso
              </Badge>
              <p className="text-sm text-muted-foreground">
                Envie ao cliente via WhatsApp ou e-mail. O link expira em{" "}
                <strong className="text-foreground">{linkExpira}</strong>.
              </p>
              <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">Link de acesso</p>
                  <div className="flex gap-1">
                    <Button
                      size="icon" variant="ghost" className="h-7 w-7"
                      onClick={copiar} title="Copiar link"
                    >
                      {copiado
                        ? <Check className="h-3.5 w-3.5 text-green-500" />
                        : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                    <a href={linkGerado} target="_blank" rel="noopener noreferrer">
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Abrir em nova aba">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                </div>
                <p className="text-xs font-mono text-primary break-all leading-relaxed">
                  {linkGerado}
                </p>
              </div>
              <Button variant="outline" className="w-full" onClick={fecharModal}>
                Fechar
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Modal cadastrar cliente ──────────────────────────────────── */}
      <Dialog open={modalCadastrar} onOpenChange={(v) => { if (!v) setModalCadastrar(false); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cadastrar Cliente</DialogTitle>
          </DialogHeader>
          <form onSubmit={cadastrarCliente} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome / Razão Social *</Label>
              <Input
                placeholder="Ex: Empresa ABC Ltda"
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>CPF / CNPJ *</Label>
              <Input
                placeholder="00.000.000/0001-00"
                value={novoCpfCnpj}
                onChange={(e) => setNovoCpfCnpj(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Telefone</Label>
                <Input
                  placeholder="(00) 00000-0000"
                  value={novoTelefone}
                  onChange={(e) => setNovoTelefone(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>E-mail</Label>
                <Input
                  type="email"
                  placeholder="contato@empresa.com"
                  value={novoEmail}
                  onChange={(e) => setNovoEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="flex gap-3 pt-1">
              <Button
                type="button" variant="outline" className="flex-1"
                onClick={() => setModalCadastrar(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" className="flex-1" disabled={cadastrando}>
                {cadastrando ? "Salvando..." : "Cadastrar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
