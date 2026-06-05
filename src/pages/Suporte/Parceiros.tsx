import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import {
  Plus, Pencil, Trash2, Globe, Instagram, Linkedin,
  FileText, Download, CheckCircle2, XCircle, ChevronDown, ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

// ─── tipos ───────────────────────────────────────────────────────────────────

type Partner = {
  id: number;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  document: string | null;
  city: string | null;
  state: string | null;
  endereco: string | null;
  estados_atuacao: string | null;
  obs_regiao: string | null;
  equipe_disponivel: string | null;
  tem_engenheiro: number | null;
  nr10: number;
  nr35: number;
  ferramentas: string | null;
  veiculo_eletrico: number;
  tipos_servico: string | null;
  cartao_cnpj_path: string | null;
  politica_precos_path: string | null;
  site_url: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
  notes: string | null;
  active: number;
};

type FormState = {
  name: string;
  document: string;
  contact_name: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  endereco: string;
  estados_atuacao: string[];
  obs_regiao: string;
  equipe_disponivel: string;
  tem_engenheiro: "" | "1" | "0";
  nr10: boolean;
  nr35: boolean;
  ferramentas: string;
  veiculo_eletrico: boolean;
  tipos_servico: string[];
  site_url: string;
  instagram_url: string;
  linkedin_url: string;
  notes: string;
};

// ─── constantes ──────────────────────────────────────────────────────────────

const UFS = [
  "AC","AL","AM","AP","BA","CE","DF","ES","GO","MA",
  "MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN",
  "RO","RR","RS","SC","SE","SP","TO",
];

const TIPOS_SERVICO: { key: string; label: string }[] = [
  { key: "instalacao_evse",       label: "Instalação de EVSE" },
  { key: "comissionamento",       label: "Comissionamento" },
  { key: "manutencao_preventiva", label: "Manutenção preventiva" },
  { key: "manutencao_corretiva",  label: "Manutenção corretiva" },
  { key: "diagnostico_tecnico",   label: "Diagnóstico técnico" },
  { key: "troca_componentes",     label: "Troca de componentes" },
  { key: "laudo_tecnico",         label: "Laudo técnico" },
  { key: "vistoria",              label: "Vistoria" },
  { key: "suporte_remoto",        label: "Suporte remoto" },
];

function emptyForm(): FormState {
  return {
    name: "", document: "", contact_name: "", phone: "", email: "",
    city: "", state: "", endereco: "",
    estados_atuacao: [], obs_regiao: "",
    equipe_disponivel: "", tem_engenheiro: "",
    nr10: false, nr35: false, ferramentas: "",
    veiculo_eletrico: false, tipos_servico: [],
    site_url: "", instagram_url: "", linkedin_url: "",
    notes: "",
  };
}

function partnerToForm(p: Partner): FormState {
  return {
    name: p.name,
    document: p.document ?? "",
    contact_name: p.contact_name ?? "",
    phone: p.phone ?? "",
    email: p.email ?? "",
    city: p.city ?? "",
    state: p.state ?? "",
    endereco: p.endereco ?? "",
    estados_atuacao: parseJson(p.estados_atuacao),
    obs_regiao: p.obs_regiao ?? "",
    equipe_disponivel: p.equipe_disponivel ?? "",
    tem_engenheiro: p.tem_engenheiro === null ? "" : p.tem_engenheiro === 1 ? "1" : "0",
    nr10: !!p.nr10,
    nr35: !!p.nr35,
    ferramentas: p.ferramentas ?? "",
    veiculo_eletrico: !!p.veiculo_eletrico,
    tipos_servico: parseJson(p.tipos_servico),
    site_url: p.site_url ?? "",
    instagram_url: p.instagram_url ?? "",
    linkedin_url: p.linkedin_url ?? "",
    notes: p.notes ?? "",
  };
}

function parseJson(v: string | null): string[] {
  if (!v) return [];
  try { return JSON.parse(v); } catch { return []; }
}

function toggleItem(arr: string[], item: string): string[] {
  return arr.includes(item) ? arr.filter((i) => i !== item) : [...arr, item];
}

// ─── componente principal ────────────────────────────────────────────────────

export default function Parceiros() {
  const [items, setItems] = useState<Partner[]>([]);
  const [open, setOpen] = useState(false);
  const [editando, setEditando] = useState<Partner | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [salvando, setSalvando] = useState(false);
  const cartaoCnpjRef = useRef<HTMLInputElement>(null);
  const politicaRef = useRef<HTMLInputElement>(null);

  async function load() {
    const data = await apiFetch("/api/suporte/partners");
    if (data?.ok) setItems(data.partners ?? []);
  }
  useEffect(() => { load(); }, []);

  function abrir(p?: Partner) {
    setEditando(p ?? null);
    setForm(p ? partnerToForm(p) : emptyForm());
    setOpen(true);
  }

  function fechar() {
    setOpen(false);
    setEditando(null);
  }

  function setF<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((prev) => ({ ...prev, [k]: v }));
  }

  async function salvar() {
    if (!form.name.trim()) { toast.error("Razão social é obrigatória."); return; }

    setSalvando(true);
    try {
      const fd = new FormData();

      // campos texto
      const textFields: (keyof FormState)[] = [
        "name", "document", "contact_name", "phone", "email",
        "city", "state", "endereco", "obs_regiao", "equipe_disponivel",
        "tem_engenheiro", "ferramentas", "site_url", "instagram_url",
        "linkedin_url", "notes",
      ];
      textFields.forEach((k) => fd.append(k, String(form[k])));

      // arrays como JSON
      fd.append("estados_atuacao", JSON.stringify(form.estados_atuacao));
      fd.append("tipos_servico", JSON.stringify(form.tipos_servico));

      // booleans
      fd.append("nr10", form.nr10 ? "1" : "0");
      fd.append("nr35", form.nr35 ? "1" : "0");
      fd.append("veiculo_eletrico", form.veiculo_eletrico ? "1" : "0");

      // arquivos
      const cartao = cartaoCnpjRef.current?.files?.[0];
      const politica = politicaRef.current?.files?.[0];
      if (cartao)   fd.append("cartao_cnpj", cartao);
      if (politica) fd.append("politica_precos", politica);

      const url    = editando ? `/api/suporte/partners/${editando.id}` : "/api/suporte/partners";
      const method = editando ? "PATCH" : "POST";
      const data   = await apiFetch(url, { method, body: fd });

      if (!data?.ok) throw new Error(data?.error ?? "Erro ao salvar.");
      toast.success(editando ? "Parceiro atualizado." : "Parceiro cadastrado.");
      fechar();
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function remove(id: number) {
    if (!confirm("Excluir este parceiro?")) return;
    await apiFetch(`/api/suporte/partners/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Parceiros</h1>
          <p className="text-muted-foreground">Prestadores de serviço de pós-venda.</p>
        </div>
        <Button onClick={() => abrir()}>
          <Plus className="mr-2 h-4 w-4" /> Novo parceiro
        </Button>
      </div>

      {/* Cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((p) => <PartnerCard key={p.id} partner={p} onEdit={() => abrir(p)} onDelete={() => remove(p.id)} />)}
        {items.length === 0 && (
          <p className="col-span-full text-center text-muted-foreground py-16">
            Nenhum parceiro cadastrado.
          </p>
        )}
      </div>

      {/* Modal */}
      <Dialog open={open} onOpenChange={(v) => { if (!v) fechar(); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar parceiro" : "Novo parceiro"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-6 py-2">

            {/* Dados da empresa */}
            <Secao titulo="Dados da empresa">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label>Razão social *</Label>
                  <Input className="mt-1" value={form.name} onChange={(e) => setF("name", e.target.value)} />
                </div>
                <div>
                  <Label>CNPJ</Label>
                  <Input className="mt-1" value={form.document} onChange={(e) => setF("document", e.target.value)} placeholder="00.000.000/0000-00" />
                </div>
              </div>
            </Secao>

            {/* Responsável */}
            <Secao titulo="Responsável">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label>Nome</Label>
                  <Input className="mt-1" value={form.contact_name} onChange={(e) => setF("contact_name", e.target.value)} />
                </div>
                <div>
                  <Label>Telefone / WhatsApp</Label>
                  <Input className="mt-1" value={form.phone} onChange={(e) => setF("phone", e.target.value)} placeholder="+55 (11) 99999-9999" />
                </div>
                <div>
                  <Label>E-mail</Label>
                  <Input className="mt-1" type="email" value={form.email} onChange={(e) => setF("email", e.target.value)} />
                </div>
              </div>
            </Secao>

            {/* Endereço e atuação */}
            <Secao titulo="Endereço e atuação">
              <div className="space-y-3">
                <div>
                  <Label>Endereço</Label>
                  <Input className="mt-1" value={form.endereco} onChange={(e) => setF("endereco", e.target.value)} placeholder="Rua, número, bairro, cidade/UF, CEP" />
                </div>

                <div>
                  <Label>Estados em que pode atuar</Label>
                  <div className="mt-2 grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                    {UFS.map((uf) => (
                      <button
                        key={uf}
                        type="button"
                        onClick={() => setF("estados_atuacao", toggleItem(form.estados_atuacao, uf))}
                        className={`rounded px-2 py-1 text-xs font-medium border transition-colors
                          ${form.estados_atuacao.includes(uf)
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-card text-muted-foreground border-border hover:border-primary/50"
                          }`}
                      >
                        {uf}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label>Observação sobre limitação de região <span className="text-muted-foreground">(opcional)</span></Label>
                  <Textarea className="mt-1 resize-none" rows={2} value={form.obs_regiao} onChange={(e) => setF("obs_regiao", e.target.value)} placeholder="Ex: Não atende interior do AM" />
                </div>
              </div>
            </Secao>

            {/* Capacitação */}
            <Secao titulo="Capacitação técnica">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Equipe disponível</Label>
                    <Input className="mt-1" value={form.equipe_disponivel} onChange={(e) => setF("equipe_disponivel", e.target.value)} placeholder="Ex: 2 técnicos, 1 engenheiro" />
                  </div>
                  <div>
                    <Label>Responsabilidade técnica</Label>
                    <Select value={form.tem_engenheiro} onValueChange={(v) => setF("tem_engenheiro", v as FormState["tem_engenheiro"])}>
                      <SelectTrigger className="mt-1">
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Engenheiro — pode assinar ART</SelectItem>
                        <SelectItem value="0">Apenas técnico</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label className="mb-2 block">Certificações</Label>
                  <div className="flex gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox checked={form.nr10} onCheckedChange={(v) => setF("nr10", !!v)} />
                      <span className="text-sm">NR-10</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox checked={form.nr35} onCheckedChange={(v) => setF("nr35", !!v)} />
                      <span className="text-sm">NR-35</span>
                    </label>
                  </div>
                </div>

                <div>
                  <Label>Ferramentas para uso em campo</Label>
                  <Textarea className="mt-1 resize-none" rows={2} value={form.ferramentas} onChange={(e) => setF("ferramentas", e.target.value)} placeholder="Ex: multímetro, alicate amperímetro, laptop com software de diagnóstico..." />
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox checked={form.veiculo_eletrico} onCheckedChange={(v) => setF("veiculo_eletrico", !!v)} />
                  <span className="text-sm">Possui veículo elétrico para testes em campo</span>
                </label>
              </div>
            </Secao>

            {/* Tipos de serviço */}
            <Secao titulo="Tipos de serviço">
              <div className="grid grid-cols-2 gap-2">
                {TIPOS_SERVICO.map(({ key, label }) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <Checkbox
                      checked={form.tipos_servico.includes(key)}
                      onCheckedChange={() => setF("tipos_servico", toggleItem(form.tipos_servico, key))}
                    />
                    <span className="text-sm">{label}</span>
                  </label>
                ))}
              </div>
            </Secao>

            {/* Anexos */}
            <Secao titulo="Anexos">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Cartão CNPJ</Label>
                  <Input ref={cartaoCnpjRef} className="mt-1" type="file" accept=".pdf,.jpg,.jpeg,.png" />
                  {editando?.cartao_cnpj_path && (
                    <a href={editando.cartao_cnpj_path} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 text-xs text-primary hover:underline">
                      <Download className="h-3 w-3" /> Arquivo atual
                    </a>
                  )}
                </div>
                <div>
                  <Label>Política de preços</Label>
                  <Input ref={politicaRef} className="mt-1" type="file" accept=".pdf,.xlsx,.xls,.doc,.docx" />
                  {editando?.politica_precos_path && (
                    <a href={editando.politica_precos_path} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 text-xs text-primary hover:underline">
                      <Download className="h-3 w-3" /> Arquivo atual
                    </a>
                  )}
                </div>
              </div>
            </Secao>

            {/* Links */}
            <Secao titulo="Links">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-muted-foreground shrink-0" />
                  <Input value={form.site_url} onChange={(e) => setF("site_url", e.target.value)} placeholder="https://site.com.br" />
                </div>
                <div className="flex items-center gap-2">
                  <Instagram className="h-4 w-4 text-muted-foreground shrink-0" />
                  <Input value={form.instagram_url} onChange={(e) => setF("instagram_url", e.target.value)} placeholder="https://instagram.com/usuario" />
                </div>
                <div className="flex items-center gap-2">
                  <Linkedin className="h-4 w-4 text-muted-foreground shrink-0" />
                  <Input value={form.linkedin_url} onChange={(e) => setF("linkedin_url", e.target.value)} placeholder="https://linkedin.com/company/..." />
                </div>
              </div>
            </Secao>

            {/* Observações */}
            <Secao titulo="Observações gerais">
              <Textarea className="resize-none" rows={3} value={form.notes} onChange={(e) => setF("notes", e.target.value)} />
            </Secao>

          </div>

          <DialogFooter>
            <Button variant="outline" onClick={fechar} disabled={salvando}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? "Salvando..." : editando ? "Salvar alterações" : "Cadastrar parceiro"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Card do parceiro ────────────────────────────────────────────────────────

function PartnerCard({ partner: p, onEdit, onDelete }: {
  partner: Partner;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [expandido, setExpandido] = useState(false);
  const estados   = parseJson(p.estados_atuacao);
  const servicos  = parseJson(p.tipos_servico);
  const MAX_ESTADOS  = 6;
  const MAX_SERVICOS = 3;

  return (
    <Card className="p-4 shadow-sm flex flex-col gap-3">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold leading-tight truncate">{p.name}</h3>
          {p.document && <p className="text-xs text-muted-foreground mt-0.5">{p.document}</p>}
        </div>
        <div className="flex gap-1 shrink-0">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Responsável */}
      {(p.contact_name || p.phone || p.email) && (
        <div className="text-sm space-y-0.5 text-muted-foreground">
          {p.contact_name && <p className="font-medium text-foreground">{p.contact_name}</p>}
          {p.phone  && <p>{p.phone}</p>}
          {p.email  && <p className="truncate">{p.email}</p>}
        </div>
      )}

      {/* Estados */}
      {estados.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {(expandido ? estados : estados.slice(0, MAX_ESTADOS)).map((uf) => (
            <span key={uf} className="rounded px-1.5 py-0.5 text-xs font-medium bg-primary/10 text-primary">
              {uf}
            </span>
          ))}
          {!expandido && estados.length > MAX_ESTADOS && (
            <span className="text-xs text-muted-foreground self-center">+{estados.length - MAX_ESTADOS}</span>
          )}
        </div>
      )}

      {/* Certificações e capacidades */}
      <div className="flex flex-wrap gap-1.5">
        {p.tem_engenheiro === 1 && <Badge variant="secondary" className="text-xs">Engenheiro (ART)</Badge>}
        {p.tem_engenheiro === 0 && <Badge variant="outline" className="text-xs">Técnico</Badge>}
        {!!p.nr10 && <Badge variant="secondary" className="text-xs">NR-10</Badge>}
        {!!p.nr35 && <Badge variant="secondary" className="text-xs">NR-35</Badge>}
        {!!p.veiculo_eletrico && <Badge variant="secondary" className="text-xs">VE p/ testes</Badge>}
      </div>

      {/* Tipos de serviço */}
      {servicos.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {(expandido ? servicos : servicos.slice(0, MAX_SERVICOS)).map((key) => {
            const label = TIPOS_SERVICO.find((t) => t.key === key)?.label ?? key;
            return (
              <span key={key} className="rounded-full px-2 py-0.5 text-xs bg-muted text-muted-foreground">
                {label}
              </span>
            );
          })}
          {!expandido && servicos.length > MAX_SERVICOS && (
            <span className="text-xs text-muted-foreground self-center">+{servicos.length - MAX_SERVICOS}</span>
          )}
        </div>
      )}

      {/* Expandido: ferramentas, equipe, obs */}
      {expandido && (
        <div className="space-y-1.5 text-sm text-muted-foreground border-t pt-2">
          {p.equipe_disponivel && <p><span className="font-medium text-foreground">Equipe:</span> {p.equipe_disponivel}</p>}
          {p.ferramentas       && <p><span className="font-medium text-foreground">Ferramentas:</span> {p.ferramentas}</p>}
          {p.obs_regiao        && <p><span className="font-medium text-foreground">Obs. região:</span> {p.obs_regiao}</p>}
          {p.notes             && <p><span className="font-medium text-foreground">Obs.:</span> {p.notes}</p>}
        </div>
      )}

      {/* Rodapé: links e arquivos */}
      <div className="flex items-center gap-2 flex-wrap border-t pt-2">
        {p.site_url      && <a href={p.site_url}      target="_blank" rel="noreferrer" title="Site"      className="text-muted-foreground hover:text-foreground transition-colors"><Globe     className="h-4 w-4" /></a>}
        {p.instagram_url && <a href={p.instagram_url} target="_blank" rel="noreferrer" title="Instagram" className="text-muted-foreground hover:text-foreground transition-colors"><Instagram className="h-4 w-4" /></a>}
        {p.linkedin_url  && <a href={p.linkedin_url}  target="_blank" rel="noreferrer" title="LinkedIn"  className="text-muted-foreground hover:text-foreground transition-colors"><Linkedin  className="h-4 w-4" /></a>}
        {p.cartao_cnpj_path    && <a href={p.cartao_cnpj_path}    target="_blank" rel="noreferrer" title="Cartão CNPJ"       className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"><FileText className="h-3.5 w-3.5" />Cartão CNPJ</a>}
        {p.politica_precos_path && <a href={p.politica_precos_path} target="_blank" rel="noreferrer" title="Política de preços" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"><FileText className="h-3.5 w-3.5" />Política</a>}

        <button
          type="button"
          onClick={() => setExpandido((v) => !v)}
          className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          {expandido ? <><ChevronUp className="h-3.5 w-3.5" />Menos</> : <><ChevronDown className="h-3.5 w-3.5" />Mais</>}
        </button>
      </div>
    </Card>
  );
}

// ─── helper de seção ─────────────────────────────────────────────────────────

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{titulo}</p>
      {children}
    </div>
  );
}
