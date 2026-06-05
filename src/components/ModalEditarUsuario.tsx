import { useEffect, useRef, useState } from "react";
import {
  Dialog, DialogContent, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Camera, Link2, ChevronDown } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import type { Usuario } from "@/types/Usuario";
import { useSapSalespersons } from "@/hooks/useSapSalespersons";

const API_URL = import.meta.env.VITE_API_URL ?? "";

interface CargoOption { id: number; nome: string; slug: string; }
interface SetorOption  { id: number; nome: string; cargos: CargoOption[]; }

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  usuario: Usuario | null;
  onSuccess: (usuarioAtualizado: Usuario) => void;
}

const ModalEditarUsuario = ({ open, onOpenChange, usuario, onSuccess }: Props) => {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [uploadandoFoto, setUploadandoFoto] = useState(false);
  const [salvando, setSalvando] = useState(false);

  // Setor → Cargo cascade
  const [setores, setSetores] = useState<SetorOption[]>([]);
  const [setorId, setSetorId] = useState<string>("");
  const [cargoId, setCargoId] = useState<string>("");

  const [sapSlpCode, setSapSlpCode] = useState<string>("__none__");
  const { items: sapPersons, loading: loadingSap, loadingMore, hasMore, loadMore } = useSapSalespersons(open);

  const fotoInputRef = useRef<HTMLInputElement>(null);

  // Carrega setores quando o modal abre
  useEffect(() => {
    if (!open) return;
    apiFetch("/api/organizacao/setores")
      .then((data) => {
        if (data?.ok) setSetores(data.setores ?? []);
      })
      .catch(() => toast.error("Não foi possível carregar os setores."));
  }, [open]);

  // Pré-popula campos quando o usuário muda
  useEffect(() => {
    if (!usuario) return;
    setNome(usuario.nome);
    setEmail(usuario.email);
    setFoto(usuario.foto);
    setSapSlpCode(usuario.sap_slp_code ? String(usuario.sap_slp_code) : "__none__");
    setCargoId(usuario.id_cargo ? String(usuario.id_cargo) : "");
    // setorId é resolvido após setores carregarem
  }, [usuario]);

  // Resolve o setorId a partir do id_cargo do usuário e da lista de setores
  useEffect(() => {
    if (!usuario?.id_cargo || !setores.length) return;
    const setor = setores.find((s) => s.cargos.some((c) => c.id === usuario.id_cargo));
    if (setor) setSetorId(String(setor.id));
  }, [setores, usuario?.id_cargo]);

  const cargosDoSetor: CargoOption[] = setores.find((s) => String(s.id) === setorId)?.cargos ?? [];

  function handleSetorChange(val: string) {
    setSetorId(val);
    setCargoId("");
  }

  const handleFotoSelecionada = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !usuario) return;

    try {
      setUploadandoFoto(true);
      const formData = new FormData();
      formData.append("foto", file);

      const res = await fetch(`${API_URL}/api/usuarios/${usuario.id_user}/foto`, {
        method: "PATCH",
        body: formData,
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setFoto(data.foto);
    } catch {
      toast.error("Não foi possível atualizar a foto.");
    } finally {
      setUploadandoFoto(false);
    }
  };

  const handleSalvar = async () => {
    if (!usuario) return;
    if (!cargoId) {
      toast.error("Selecione um cargo.");
      return;
    }
    setSalvando(true);
    try {
      const selected = sapSlpCode !== "__none__" ? sapPersons.find((p) => p.value === sapSlpCode) : undefined;
      const body = {
        nome,
        email,
        id_cargo: cargoId ? Number(cargoId) : null,
        ativo: usuario.ativo,
        sap_slp_code: selected ? Number(selected.value) : null,
        sap_slp_name: selected ? selected.label : null,
      };

      const updated = await apiFetch(`/api/usuarios/${usuario.id_user}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      onSuccess(updated as Usuario);
      onOpenChange(false);
    } catch {
      toast.error("Erro ao salvar alterações.");
    } finally {
      setSalvando(false);
    }
  };

  const iniciais = nome
    ? nome.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()
    : "?";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar colaborador</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Foto */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <Avatar className="h-20 w-20">
                {foto && <AvatarImage src={`${(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "")}${foto}`} alt={nome} />}
                <AvatarFallback className="text-lg">{iniciais}</AvatarFallback>
              </Avatar>
              <button
                type="button"
                onClick={() => fotoInputRef.current?.click()}
                disabled={uploadandoFoto}
                className="absolute -bottom-1 -right-1 rounded-full bg-primary p-1.5 text-primary-foreground shadow hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>
            {uploadandoFoto && <span className="text-xs text-muted-foreground">Enviando foto...</span>}
            <input ref={fotoInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className="hidden" onChange={handleFotoSelecionada} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-nome" className="text-sm">Nome</Label>
            <Input id="edit-nome" value={nome} onChange={(e) => setNome(e.target.value)} className="h-9 text-sm" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-email" className="text-sm">E-mail</Label>
            <Input id="edit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 text-sm" />
          </div>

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
            <Label className="text-sm">Cargo</Label>
            <Select
              value={cargoId}
              onValueChange={setCargoId}
              disabled={!setorId}
            >
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder={setorId ? "Selecione o cargo" : "Selecione o setor primeiro"} />
              </SelectTrigger>
              <SelectContent>
                {cargosDoSetor.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {cargoId && (
              <p className="text-xs text-muted-foreground">
                Ao trocar o cargo, as permissões de módulo serão reaplicadas automaticamente.
              </p>
            )}
          </div>

          {/* Vínculo SAP */}
          <div className="space-y-1.5">
            <Label className="text-sm flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
              Vendedor no SAP
            </Label>
            <Select
              value={sapSlpCode}
              onValueChange={setSapSlpCode}
              disabled={loadingSap}
            >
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
        </div>

        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={salvando}>
            Cancelar
          </Button>
          <Button onClick={handleSalvar} disabled={salvando}>
            {salvando ? "Salvando..." : "Salvar alterações"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ModalEditarUsuario;
