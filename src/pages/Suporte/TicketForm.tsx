import { useState, useRef, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { PROBLEM_LABELS } from "./suporte-constants";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Upload, X } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL ?? "";

interface Props {
  source: "cliente" | "interno";
  onCreated?: (ticketId: number, code: string) => void;
}

function maskCpfCnpj(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11)
    return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  return d.replace(/(\d{2})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1/$2").replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function maskPhone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10)
    return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d{1,4})$/, "$1-$2");
  return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d{1,4})$/, "$1-$2");
}

export function TicketForm({ source, onCreated }: Props) {
  const [loading, setLoading] = useState(false);
  const [sameAddress, setSameAddress] = useState(true);
  const [customerDocument, setCustomerDocument] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupFound, setLookupFound] = useState<boolean | null>(null);
  const lookupRef = useRef<AbortController | null>(null);
  const [problemType, setProblemType] = useState("outros");
  const [files, setFiles] = useState<File[]>([]);
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

  async function handleDocumentChange(raw: string) {
    const masked = maskCpfCnpj(raw);
    setCustomerDocument(masked);
    const digits = masked.replace(/\D/g, "");
    if (digits.length !== 11 && digits.length !== 14) {
      setLookupFound(null);
      return;
    }
    lookupRef.current?.abort();
    const ctrl = new AbortController();
    lookupRef.current = ctrl;
    setLookupLoading(true);
    try {
      const data = await apiFetch(`/api/clientes/documento/${digits}`);
      if (ctrl.signal.aborted) return;
      if (data?.found && data.cliente) {
        const c = data.cliente;
        setCustomerName(c.nome ?? "");
        setCustomerEmail(c.email ?? "");
        setCustomerPhone(maskPhone(c.telefone ?? ""));
        const parts = [c.logradouro, c.numero, c.complemento].filter(Boolean).join(", ");
        const bairro = c.bairro ? ` - ${c.bairro}` : "";
        const cidade = [c.cidade, c.uf].filter(Boolean).join("/");
        const cep = c.cep ? ` - CEP ${c.cep}` : "";
        setCustomerAddress(`${parts}${bairro}${cidade ? `, ${cidade}` : ""}${cep}`);
        setLookupFound(true);
      } else {
        setLookupFound(false);
      }
    } catch {
      if (!ctrl.signal.aborted) setLookupFound(null);
    } finally {
      if (!ctrl.signal.aborted) setLookupLoading(false);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    try {
      const fd = new FormData(e.currentTarget);
      const installAddress = sameAddress ? customerAddress : String(fd.get("install_address") || "");
      fd.set("customer_name", customerName);
      fd.set("customer_email", customerEmail);
      fd.set("customer_address", customerAddress);
      fd.set("install_address", installAddress);
      fd.set("problem_type", problemType);
      fd.set("source", source);
      if (invoiceFile) fd.append("invoice_file", invoiceFile);
      for (const f of files) fd.append("files", f);

      let id: number, code: string;
      if (source === "cliente") {
        const resp = await fetch(`${API_URL}/api/suporte/tickets/publico`, { method: "POST", body: fd });
        const data = await resp.json();
        if (!data?.ok) throw new Error(data?.error ?? "Erro ao enviar chamado.");
        id = data.id; code = data.public_code;
      } else {
        const data = await apiFetch("/api/suporte/tickets", { method: "POST", body: fd });
        if (!data?.ok) throw new Error(data?.error ?? "Erro ao criar ticket.");
        id = data.id; code = data.public_code;
      }

      toast.success(`Chamado ${code} aberto com sucesso!`);
      onCreated?.(id, code);
      (e.target as HTMLFormElement).reset();
      setFiles([]); setInvoiceFile(null);
      setCustomerDocument(""); setCustomerName(""); setCustomerEmail("");
      setCustomerPhone(""); setCustomerAddress(""); setLookupFound(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível abrir o chamado.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">Dados do cliente</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="customer_document">CPF / CNPJ *</Label>
            <div className="relative">
              <Input
                id="customer_document"
                name="customer_document"
                required
                value={customerDocument}
                onChange={(e) => handleDocumentChange(e.target.value)}
                placeholder="000.000.000-00"
                className={lookupFound === true ? "pr-8 border-green-500 focus-visible:ring-green-500" : "pr-8"}
              />
              {lookupLoading && (
                <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
              )}
              {!lookupLoading && lookupFound === true && (
                <CheckCircle2 className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-green-500" />
              )}
            </div>
            {!lookupLoading && lookupFound === false && (
              <p className="mt-1 text-xs text-muted-foreground">Cliente não encontrado na base</p>
            )}
          </div>
          <div>
            <Label htmlFor="customer_name">Nome / Razão Social *</Label>
            <Input
              id="customer_name"
              name="customer_name"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="customer_email">E-mail</Label>
            <Input
              id="customer_email"
              name="customer_email"
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="customer_phone">Telefone</Label>
            <Input
              id="customer_phone"
              name="customer_phone"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(maskPhone(e.target.value))}
              placeholder="(00) 0000-0000"
            />
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="customer_address">Endereço do cliente *</Label>
            <Input
              id="customer_address"
              name="customer_address"
              required
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold">Produto</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="purchase_date">Data da compra</Label>
            <Input id="purchase_date" name="purchase_date" type="date" autoComplete="off" />
          </div>
          <div>
            <Label htmlFor="invoice_number">Nota fiscal — número</Label>
            <Input id="invoice_number" name="invoice_number" placeholder="Nº da NF" />
          </div>
          <div>
            <Label htmlFor="charger_id">ID do carregador</Label>
            <Input id="charger_id" name="charger_id" placeholder="Identificador do carregador" />
          </div>
          <div className="md:col-span-2">
            <Label>Nota fiscal — arquivo</Label>
            <div className="mt-2 flex items-center gap-3">
              <label
                htmlFor="invoice_file"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-input bg-background px-4 py-2 text-sm hover:bg-accent/10"
              >
                <Upload className="h-4 w-4" /> Anexar nota fiscal
              </label>
              <input
                id="invoice_file"
                type="file"
                accept=".pdf,.xml,image/*"
                className="hidden"
                onChange={(e) => setInvoiceFile(e.target.files?.[0] ?? null)}
              />
              <span className="text-sm text-muted-foreground">
                {invoiceFile ? invoiceFile.name : "Nenhum arquivo selecionado"}
              </span>
            </div>
          </div>
          <div>
            <Label htmlFor="product_pn">PN do item *</Label>
            <Input id="product_pn" name="product_pn" required />
          </div>
          <div>
            <Label htmlFor="product_description">Descrição do item *</Label>
            <Input id="product_description" name="product_description" required />
          </div>
          {source === "interno" && (
            <div>
              <Label>Prioridade</Label>
              <Select name="priority" defaultValue="media">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="baixa">Baixa</SelectItem>
                  <SelectItem value="media">Média</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                  <SelectItem value="critica">Crítica</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold">Local de instalação</h3>
        <div className="flex items-center gap-2">
          <Checkbox
            id="same_addr"
            checked={sameAddress}
            onCheckedChange={(v) => setSameAddress(!!v)}
          />
          <Label htmlFor="same_addr" className="cursor-pointer font-normal">
            Mesmo endereço informado acima
          </Label>
        </div>
        {!sameAddress && (
          <div>
            <Label htmlFor="install_address">Endereço de instalação *</Label>
            <Input id="install_address" name="install_address" required={!sameAddress} />
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold">Problema</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label>Tipo de problema *</Label>
            <Select value={problemType} onValueChange={setProblemType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(PROBLEM_LABELS).map(([v, l]) => (
                  <SelectItem key={v} value={v}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor="problem_description">Descrição do problema *</Label>
          <Textarea id="problem_description" name="problem_description" required rows={4} />
        </div>
        <div>
          <Label>Evidências (fotos, vídeos, documentos)</Label>
          <div className="mt-2 space-y-2">
            <label
              htmlFor="evidence"
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-input bg-background px-4 py-2 text-sm hover:bg-accent/10"
            >
              <Upload className="h-4 w-4" /> Adicionar arquivos
            </label>
            <input
              id="evidence"
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const novos = Array.from(e.target.files || []);
                setFiles((prev) => [...prev, ...novos]);
                e.target.value = "";
              }}
            />
            {files.length > 0 && (
              <ul className="space-y-1">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center justify-between rounded-md border bg-muted/30 px-3 py-1.5 text-sm">
                    <span className="truncate max-w-xs text-muted-foreground">{f.name}</span>
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                      className="ml-2 shrink-0 text-muted-foreground hover:text-destructive"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <Button type="submit" size="lg" className="w-full md:w-auto" disabled={loading}>
        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Abrir chamado
      </Button>
    </form>
  );
}
