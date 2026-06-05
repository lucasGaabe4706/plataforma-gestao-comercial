import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Eye, EyeOff, UserPlus, Camera, Save, Link2, ChevronDown,
} from "lucide-react";
import { useSapSalespersons } from "@/hooks/useSapSalespersons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";

interface CargoOption { id: number; nome: string; slug: string; }
interface SetorOption  { id: number; nome: string; cargos: CargoOption[]; }

const AVATAR_COLORS = [
  "bg-blue-500", "bg-violet-500", "bg-emerald-500", "bg-orange-500",
  "bg-rose-500", "bg-cyan-500", "bg-amber-500", "bg-pink-500",
];

function getInitials(nome: string) {
  return nome.split(" ").filter(Boolean).slice(0, 2).map((n) => n[0]).join("").toUpperCase();
}

export default function CadastroUsuario() {
  const navigate = useNavigate();
  const fotoInputRef = useRef<HTMLInputElement>(null);

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [foto, setFoto] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [senhaVisivel, setSenhaVisivel] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Setor → Cargo cascade
  const [setores, setSetores] = useState<SetorOption[]>([]);
  const [setorId, setSetorId] = useState<string>("");
  const [cargoId, setCargoId] = useState<string>("");

  const [sapSlpCode, setSapSlpCode] = useState<string>("__none__");
  const { items: sapPersons, loading: loadingSap, loadingMore, hasMore, loadMore } = useSapSalespersons();

  useEffect(() => {
    apiFetch("/api/organizacao/setores")
      .then((data) => {
        if (data?.ok) setSetores(data.setores ?? []);
      })
      .catch(() => toast.error("Não foi possível carregar os setores."));
  }, []);

  const cargosDoSetor: CargoOption[] = setores.find((s) => String(s.id) === setorId)?.cargos ?? [];

  function handleSetorChange(val: string) {
    setSetorId(val);
    setCargoId(""); // reset cargo ao trocar setor
    clearError("cargo");
  }

  function clearError(field: string) {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setFoto(file);
    setFotoPreview(file ? URL.createObjectURL(file) : null);
  }

  function removerFoto() {
    setFoto(null);
    setFotoPreview(null);
    if (fotoInputRef.current) fotoInputRef.current.value = "";
  }

  function validate() {
    const errs: Record<string, string> = {};
    if (!nome.trim()) errs.nome = "Nome é obrigatório";
    if (!email.trim()) errs.email = "E-mail é obrigatório";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = "E-mail inválido";
    if (!senha) errs.senha = "Senha é obrigatória";
    else if (senha.length < 8) errs.senha = "Mínimo 8 caracteres";
    if (!cargoId) errs.cargo = "Selecione um cargo";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setSalvando(true);
    try {
      const fd = new FormData();
      fd.append("nome", nome.trim());
      fd.append("email", email.trim());
      fd.append("senha", senha);
      fd.append("id_cargo", cargoId);
      fd.append("ativo", ativo ? "1" : "0");
      if (foto) fd.append("foto", foto);
      const selectedSap = sapSlpCode !== "__none__" ? sapPersons.find((p) => p.value === sapSlpCode) : undefined;
      if (selectedSap) {
        fd.append("sap_slp_code", selectedSap.value);
        fd.append("sap_slp_name", selectedSap.label);
      }

      await apiFetch("/api/usuarios", { method: "POST", body: fd });
      toast.success(`${nome.trim()} cadastrado com sucesso.`);
      navigate("/ti/usuarios");
    } catch (err: unknown) {
      const e = err as { message?: string; error?: string };
      toast.error(e?.message ?? e?.error ?? "Não foi possível cadastrar o usuário.");
    } finally {
      setSalvando(false);
    }
  }

  const avatarColor = AVATAR_COLORS[nome.length % AVATAR_COLORS.length];
  const initials = getInitials(nome);

  return (
    <div className="space-y-6 max-w-xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0"
          onClick={() => navigate("/ti/usuarios")}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold">Novo usuário</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Cadastre um colaborador no sistema.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Avatar */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fotoInputRef.current?.click()}
            className="relative group shrink-0"
          >
            <div className={`h-20 w-20 rounded-full ${!fotoPreview ? avatarColor : ""} flex items-center justify-center overflow-hidden`}>
              {fotoPreview ? (
                <img src={fotoPreview} alt="Preview" className="h-full w-full object-cover" />
              ) : initials ? (
                <span className="text-2xl font-semibold text-white">{initials}</span>
              ) : (
                <UserPlus className="h-7 w-7 text-white/80" />
              )}
            </div>
            <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <Camera className="h-5 w-5 text-white" />
            </div>
          </button>
          <input
            ref={fotoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFoto}
          />
          <div>
            <p className="text-sm font-medium">Foto do perfil</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {foto ? foto.name : "Clique no avatar para selecionar"}
            </p>
            {foto && (
              <button
                type="button"
                onClick={removerFoto}
                className="text-xs text-rose-500 hover:underline mt-1"
              >
                Remover foto
              </button>
            )}
          </div>
        </div>

        {/* Dados pessoais */}
        <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
          <div className="px-5 py-3 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Dados pessoais</p>
          </div>

          <div className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="nome" className="text-sm">
                Nome completo <span className="text-destructive">*</span>
              </Label>
              <Input
                id="nome"
                value={nome}
                onChange={(e) => { setNome(e.target.value); clearError("nome"); }}
                placeholder="Nome e sobrenome"
                className={`h-9 text-sm ${errors.nome ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
              />
              {errors.nome && <p className="text-xs text-destructive">{errors.nome}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm">
                E-mail <span className="text-destructive">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
                placeholder="nome@empresa.com"
                className={`h-9 text-sm ${errors.email ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
            </div>
          </div>
        </div>

        {/* Acesso ao sistema */}
        <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
          <div className="px-5 py-3 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Acesso ao sistema</p>
          </div>

          <div className="px-5 py-4 space-y-4">
            {/* Setor */}
            <div className="space-y-1.5">
              <Label className="text-sm">Setor</Label>
              <Select value={setorId} onValueChange={handleSetorChange}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Selecione o setor" />
                </SelectTrigger>
                <SelectContent>
                  {setores.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Cargo */}
            <div className="space-y-1.5">
              <Label className="text-sm">
                Cargo <span className="text-destructive">*</span>
              </Label>
              <Select
                value={cargoId}
                onValueChange={(v) => { setCargoId(v); clearError("cargo"); }}
                disabled={!setorId}
              >
                <SelectTrigger className={`h-9 text-sm ${errors.cargo ? "border-destructive" : ""}`}>
                  <SelectValue placeholder={setorId ? "Selecione o cargo" : "Selecione o setor primeiro"} />
                </SelectTrigger>
                <SelectContent>
                  {cargosDoSetor.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.cargo && <p className="text-xs text-destructive">{errors.cargo}</p>}
              {cargoId && (
                <p className="text-xs text-muted-foreground">
                  As permissões de módulo configuradas para este cargo serão aplicadas automaticamente.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="senha" className="text-sm">
                Senha <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="senha"
                  type={senhaVisivel ? "text" : "password"}
                  value={senha}
                  onChange={(e) => { setSenha(e.target.value); clearError("senha"); }}
                  placeholder="Mínimo 8 caracteres"
                  className={`h-9 text-sm pr-10 ${errors.senha ? "border-destructive focus-visible:ring-destructive/30" : ""}`}
                />
                <button
                  type="button"
                  onClick={() => setSenhaVisivel((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {senhaVisivel ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.senha && <p className="text-xs text-destructive">{errors.senha}</p>}
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
                Vendedor no SAP
              </Label>
              <Select value={sapSlpCode} onValueChange={setSapSlpCode} disabled={loadingSap}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder={loadingSap ? "Carregando..." : "Sem vínculo SAP"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Sem vínculo</SelectItem>
                  {sapPersons.map((p) => (
                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                  ))}
                  {hasMore && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); loadMore(); }}
                      disabled={loadingMore}
                      className="w-full px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground flex items-center justify-center gap-1 disabled:opacity-50 transition-colors"
                    >
                      <ChevronDown className="h-3 w-3" />
                      {loadingMore ? "Carregando..." : "Carregar mais"}
                    </button>
                  )}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Vincule ao vendedor do SAP para calcular metas corretamente.
              </p>
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <p className="text-sm font-medium">Conta ativa</p>
                <p className="text-xs text-muted-foreground">O usuário poderá fazer login imediatamente</p>
              </div>
              <Switch checked={ativo} onCheckedChange={setAtivo} />
            </div>
          </div>
        </div>

        {/* Ações */}
        <div className="flex gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => navigate("/ti/usuarios")}
            disabled={salvando}
          >
            Cancelar
          </Button>
          <Button type="submit" className="flex-1 gap-2" disabled={salvando}>
            <Save className="h-4 w-4" />
            {salvando ? "Cadastrando..." : "Criar usuário"}
          </Button>
        </div>
      </form>
    </div>
  );
}
