import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, Camera, Package, Save,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import apiFetch from "@/lib/apiFetch";
import { toast } from "sonner";

const resolveImageSrc = (img?: string | null) => {
  if (!img) return "";
  const c = String(img).trim();
  if (c.startsWith("http://") || c.startsWith("https://")) return c;
  if (c.startsWith("/assets/")) return c;
  if (c.startsWith("/api/uploads/")) return c;
  if (c.startsWith("/uploads/")) return `/api${c}`;
  if (c.startsWith("uploads/")) return `/api/${c}`;
  return `/api/uploads/fotos/${c.replace(/^\/+/, "")}`;
};

function parseBRL(v: string): number | null {
  if (!v.trim()) return null;
  const n = parseFloat(v.replace(/\./g, "").replace(",", "."));
  return isNaN(n) || n < 0 ? null : n;
}

export default function CadastroProduto() {
  const navigate = useNavigate();
  const { id } = useParams();
  const modoEdicao = Boolean(id);
  const imagemInputRef = useRef<HTMLInputElement>(null);

  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [partNumber, setPartNumber] = useState("");
  const [precoBruto, setPrecoBruto] = useState("");
  const [etiquetas, setEtiquetas] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [imagem, setImagem] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function clearError(field: string) {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleImagem(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setImagem(file);
    setPreview(file ? URL.createObjectURL(file) : "");
  }

  function removerImagem() {
    setImagem(null);
    setPreview("");
    if (imagemInputRef.current) imagemInputRef.current.value = "";
  }

  function validate() {
    const errs: Record<string, string> = {};
    if (!nome.trim()) errs.nome = "Nome é obrigatório";
    if (!partNumber.trim()) errs.part_number = "Part number é obrigatório";
    if (precoBruto.trim() && parseBRL(precoBruto) === null) {
      errs.preco_base = "Preço inválido";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  useEffect(() => {
    if (!id) return;
    setCarregando(true);
    apiFetch(`/api/produtos/${id}`)
      .then((json: { success: boolean; message?: string; produto?: { nome?: string; descricao?: string; part_number?: string; preco_base?: number | null; etiquetas?: string[]; ativo?: number | boolean; imagem?: string | null } }) => {
        if (!json?.success) throw new Error(json?.message);
        const p = json.produto;
        setNome(p?.nome ?? "");
        setDescricao(p?.descricao ?? "");
        setPartNumber(p?.part_number ?? "");
        setPrecoBruto(p?.preco_base != null ? String(p.preco_base) : "");
        setEtiquetas(Array.isArray(p?.etiquetas) ? p.etiquetas.join(", ") : "");
        setAtivo(!!p?.ativo);
        setPreview(resolveImageSrc(p?.imagem));
      })
      .catch(() => toast.error("Não foi possível carregar o produto."))
      .finally(() => setCarregando(false));
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setSalvando(true);
    try {
      const fd = new FormData();
      fd.append("nome", nome.trim());
      fd.append("descricao", descricao.trim());
      fd.append("part_number", partNumber.trim());
      fd.append("ativo", ativo ? "1" : "0");

      const preco = parseBRL(precoBruto);
      if (preco !== null) fd.append("preco_base", String(preco));

      const tagsArray = etiquetas.split(",").map((t) => t.trim()).filter(Boolean);
      fd.append("etiquetas", JSON.stringify(tagsArray));

      if (imagem) fd.append("imagem", imagem);

      const url = modoEdicao ? `/api/produtos/${id}` : "/api/produtos";
      const result = await apiFetch(url, { method: modoEdicao ? "PUT" : "POST", body: fd });

      if (!result?.success) throw new Error(result?.message);

      toast.success(modoEdicao ? "Produto atualizado." : `${nome.trim()} cadastrado com sucesso.`);
      navigate("/ti/produtos");
    } catch (err: unknown) {
      const e = err as { message?: string };
      toast.error(
        e?.message ??
        (modoEdicao ? "Não foi possível atualizar o produto." : "Não foi possível cadastrar o produto.")
      );
    } finally {
      setSalvando(false);
    }
  }

  if (carregando) {
    return (
      <div className="space-y-6 max-w-xl">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded bg-muted animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-4 w-32 rounded bg-muted animate-pulse" />
            <div className="h-3 w-48 rounded bg-muted animate-pulse" />
          </div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card p-5 space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-9 rounded bg-muted animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost" size="icon" className="h-9 w-9 shrink-0"
          onClick={() => navigate("/ti/produtos")}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold">{modoEdicao ? "Editar produto" : "Novo produto"}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {modoEdicao ? "Atualize as informações do produto." : "Adicione um produto ao catálogo."}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Imagem */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => imagemInputRef.current?.click()}
            className="relative group shrink-0"
          >
            <div className="h-20 w-20 rounded-xl border border-border/60 bg-muted/40 flex items-center justify-center overflow-hidden">
              {preview ? (
                <img src={preview} alt="Preview" className="h-full w-full object-cover" />
              ) : (
                <Package className="h-8 w-8 text-muted-foreground/50" />
              )}
            </div>
            <div className="absolute inset-0 rounded-xl bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <Camera className="h-5 w-5 text-white" />
            </div>
          </button>
          <input
            ref={imagemInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImagem}
          />
          <div>
            <p className="text-sm font-medium">Imagem do produto</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {imagem ? imagem.name : "Clique na miniatura para selecionar"}
            </p>
            {(imagem || (preview && !imagem)) && (
              <button
                type="button"
                onClick={removerImagem}
                className="text-xs text-rose-500 hover:underline mt-1"
              >
                Remover imagem
              </button>
            )}
          </div>
        </div>

        {/* Informações */}
        <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
          <div className="px-5 py-3 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Informações</p>
          </div>

          <div className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="nome" className="text-sm">
                Nome do produto <span className="text-destructive">*</span>
              </Label>
              <Input
                id="nome"
                value={nome}
                onChange={(e) => { setNome(e.target.value); clearError("nome"); }}
                placeholder="Ex: Carregador EV 22kW"
                className={`h-9 text-sm ${errors.nome ? "border-destructive" : ""}`}
              />
              {errors.nome && <p className="text-xs text-destructive">{errors.nome}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="part_number" className="text-sm">
                Part number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="part_number"
                value={partNumber}
                onChange={(e) => { setPartNumber(e.target.value); clearError("part_number"); }}
                placeholder="Ex: AR-CHG-22KW-001"
                className={`h-9 text-sm font-mono ${errors.part_number ? "border-destructive" : ""}`}
              />
              {errors.part_number && <p className="text-xs text-destructive">{errors.part_number}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="descricao" className="text-sm">Descrição</Label>
              <Textarea
                id="descricao"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Descrição técnica ou comercial do produto"
                rows={3}
                className="text-sm resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="etiquetas" className="text-sm">Etiquetas</Label>
              <Input
                id="etiquetas"
                value={etiquetas}
                onChange={(e) => setEtiquetas(e.target.value)}
                placeholder="ev, carregador, 22kw (separadas por vírgula)"
                className="h-9 text-sm"
              />
              <p className="text-xs text-muted-foreground">Separe com vírgula</p>
            </div>
          </div>
        </div>

        {/* Preço e status */}
        <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
          <div className="px-5 py-3 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Precificação e status</p>
          </div>

          <div className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="preco_base" className="text-sm">Preço base (R$)</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground select-none">R$</span>
                <Input
                  id="preco_base"
                  inputMode="decimal"
                  value={precoBruto}
                  onChange={(e) => { setPrecoBruto(e.target.value); clearError("preco_base"); }}
                  placeholder="0,00"
                  className={`h-9 text-sm pl-9 tabular-nums ${errors.preco_base ? "border-destructive" : ""}`}
                />
              </div>
              {errors.preco_base && <p className="text-xs text-destructive">{errors.preco_base}</p>}
              <p className="text-xs text-muted-foreground">Use ponto ou vírgula como separador decimal</p>
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <p className="text-sm font-medium">Produto ativo</p>
                <p className="text-xs text-muted-foreground">Disponível para uso em propostas</p>
              </div>
              <Switch checked={ativo} onCheckedChange={setAtivo} />
            </div>
          </div>
        </div>

        {/* Ações */}
        <div className="flex gap-3 pt-1">
          <Button
            type="button" variant="outline" className="flex-1"
            onClick={() => navigate("/ti/produtos")}
            disabled={salvando}
          >
            Cancelar
          </Button>
          <Button type="submit" className="flex-1 gap-2" disabled={salvando}>
            <Save className="h-4 w-4" />
            {salvando ? "Salvando..." : modoEdicao ? "Salvar alterações" : "Criar produto"}
          </Button>
        </div>
      </form>
    </div>
  );
}
