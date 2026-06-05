import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  ChevronDown, ChevronRight, Building2, Briefcase,
  Plus, Trash2, Save, Pencil,
} from "lucide-react";

// ─── Tipos ────────────────────────────────────────────────────────────────────

type Perm = { module_key: string; title: string; allowed: number; can_edit: number; can_approve: number };

type Cargo = { id: number; id_setor: number; nome: string; slug: string; total_usuarios: number };

type Setor = {
  id: number; nome: string; descricao: string | null;
  total_cargos: number; total_usuarios: number;
  cargos: Cargo[];
};

type Selection = { type: "setor" | "cargo"; id: number } | null;

// ─── Componente ───────────────────────────────────────────────────────────────

export default function Organizacao() {
  const [setores, setSetores] = useState<Setor[]>([]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [selection, setSelection] = useState<Selection>(null);

  // Form state
  const [editNome, setEditNome] = useState("");
  const [editDescricao, setEditDescricao] = useState("");
  const [editIdSetor, setEditIdSetor] = useState<number | "">("");
  const [perms, setPerms] = useState<Perm[]>([]);
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [saving, setSaving] = useState(false);

  // Novos itens inline
  const [newSetorNome, setNewSetorNome] = useState("");
  const [addingSetor, setAddingSetor] = useState(false);
  const [addingCargoForSetor, setAddingCargoForSetor] = useState<number | null>(null);
  const [newCargoNome, setNewCargoNome] = useState("");

  async function load() {
    const d = await apiFetch("/api/organizacao/setores");
    if (d?.ok) setSetores(d.setores);
  }

  useEffect(() => { load(); }, []);

  // Selecionar setor ou cargo e carregar dados
  async function select(type: "setor" | "cargo", id: number) {
    setSelection({ type, id });
    const item = type === "setor"
      ? setores.find((s) => s.id === id)
      : setores.flatMap((s) => s.cargos).find((c) => c.id === id);
    if (!item) return;

    if (type === "setor") {
      const s = item as Setor;
      setEditNome(s.nome);
      setEditDescricao(s.descricao ?? "");
    } else {
      const c = item as Cargo;
      setEditNome(c.nome);
      setEditIdSetor(c.id_setor);
    }

    setLoadingPerms(true);
    const d = await apiFetch(`/api/organizacao/${type === "setor" ? "setores" : "cargos"}/${id}/permissoes`);
    if (d?.ok) setPerms(d.permissoes);
    setLoadingPerms(false);
  }

  function toggleExpand(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function togglePerm(key: string, field: "allowed" | "can_edit" | "can_approve") {
    setPerms((prev) => prev.map((p) => {
      if (p.module_key !== key) return p;
      const next = { ...p, [field]: p[field] ? 0 : 1 };
      // Se desativar allowed, remove can_edit e can_approve
      if (field === "allowed" && !next.allowed) { next.can_edit = 0; next.can_approve = 0; }
      // Se ativar can_edit/can_approve, garante allowed
      if ((field === "can_edit" || field === "can_approve") && next[field]) next.allowed = 1;
      return next;
    }));
  }

  async function saveDetails() {
    if (!selection) return;
    setSaving(true);
    const url = selection.type === "setor"
      ? `/api/organizacao/setores/${selection.id}`
      : `/api/organizacao/cargos/${selection.id}`;
    const body = selection.type === "setor"
      ? { nome: editNome, descricao: editDescricao }
      : { nome: editNome, id_setor: editIdSetor };
    const d = await apiFetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (d?.ok) { toast.success("Salvo."); load(); } else toast.error(d?.error ?? "Erro ao salvar.");
    setSaving(false);
  }

  async function savePerms() {
    if (!selection) return;
    setSaving(true);
    const url = selection.type === "setor"
      ? `/api/organizacao/setores/${selection.id}/permissoes`
      : `/api/organizacao/cargos/${selection.id}/permissoes`;
    const d = await apiFetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ permissoes: perms }) });
    if (d?.ok) toast.success("Permissões salvas.");
    else toast.error(d?.error ?? "Erro ao salvar permissões.");
    setSaving(false);
  }

  async function deleteItem() {
    if (!selection) return;
    const label = selection.type === "setor" ? "setor" : "cargo";
    if (!confirm(`Excluir este ${label}?`)) return;
    const url = selection.type === "setor"
      ? `/api/organizacao/setores/${selection.id}`
      : `/api/organizacao/cargos/${selection.id}`;
    const d = await apiFetch(url, { method: "DELETE" });
    if (d?.ok) { toast.success(`${label.charAt(0).toUpperCase() + label.slice(1)} excluído.`); setSelection(null); load(); }
    else toast.error(d?.error ?? "Erro ao excluir.");
  }

  async function createSetor() {
    if (!newSetorNome.trim()) return;
    const d = await apiFetch("/api/organizacao/setores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome: newSetorNome.trim() }) });
    if (d?.ok) { toast.success("Setor criado."); setNewSetorNome(""); setAddingSetor(false); load(); }
    else toast.error(d?.error ?? "Erro.");
  }

  async function createCargo(id_setor: number) {
    if (!newCargoNome.trim()) return;
    const d = await apiFetch("/api/organizacao/cargos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id_setor, nome: newCargoNome.trim() }) });
    if (d?.ok) { toast.success("Cargo criado."); setNewCargoNome(""); setAddingCargoForSetor(null); load(); }
    else toast.error(d?.error ?? "Erro.");
  }

  const selectedSetor = selection?.type === "setor" ? setores.find((s) => s.id === selection.id) : null;
  const selectedCargo = selection?.type === "cargo" ? setores.flatMap((s) => s.cargos).find((c) => c.id === selection.id) : null;

  return (
    <div className="flex gap-6 h-[calc(100vh-8rem)]">
      {/* ── Painel esquerdo: árvore ── */}
      <div className="w-72 shrink-0 flex flex-col gap-3 overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Organização</h1>
            <p className="text-sm text-muted-foreground">Setores e cargos da empresa</p>
          </div>
        </div>

        <div className="space-y-1">
          {setores.map((setor) => (
            <div key={setor.id}>
              {/* Linha do setor */}
              <div className={`flex items-center gap-1 rounded-md px-2 py-1.5 cursor-pointer group hover:bg-muted/60 transition-colors ${selection?.type === "setor" && selection.id === setor.id ? "bg-secondary" : ""}`}>
                <button className="p-0.5 text-muted-foreground hover:text-foreground" onClick={() => toggleExpand(setor.id)}>
                  {expanded.has(setor.id)
                    ? <ChevronDown className="h-3.5 w-3.5" />
                    : <ChevronRight className="h-3.5 w-3.5" />}
                </button>
                <button className="flex items-center gap-2 flex-1 text-left" onClick={() => { toggleExpand(setor.id); select("setor", setor.id); }}>
                  <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-sm font-medium truncate">{setor.nome}</span>
                  <Badge variant="outline" className="ml-auto text-[10px] shrink-0">{setor.total_cargos}</Badge>
                </button>
                <button
                  className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-foreground"
                  title="Novo cargo"
                  onClick={() => { setAddingCargoForSetor(setor.id); setNewCargoNome(""); setExpanded((p) => new Set([...p, setor.id])); }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Cargos do setor */}
              {expanded.has(setor.id) && (
                <div className="ml-6 space-y-0.5 mt-0.5">
                  {setor.cargos.map((cargo) => (
                    <button
                      key={cargo.id}
                      onClick={() => select("cargo", cargo.id)}
                      className={`flex items-center gap-2 w-full rounded-md px-2 py-1.5 text-left hover:bg-muted/60 transition-colors ${selection?.type === "cargo" && selection.id === cargo.id ? "bg-secondary" : ""}`}
                    >
                      <Briefcase className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="text-sm truncate">{cargo.nome}</span>
                      {cargo.total_usuarios > 0 && (
                        <Badge variant="outline" className="ml-auto text-[10px] shrink-0">{cargo.total_usuarios}</Badge>
                      )}
                    </button>
                  ))}

                  {/* Inline: novo cargo */}
                  {addingCargoForSetor === setor.id && (
                    <div className="flex gap-1 px-2 py-1">
                      <Input
                        autoFocus
                        value={newCargoNome}
                        onChange={(e) => setNewCargoNome(e.target.value)}
                        placeholder="Nome do cargo"
                        className="h-7 text-xs"
                        onKeyDown={(e) => { if (e.key === "Enter") createCargo(setor.id); if (e.key === "Escape") setAddingCargoForSetor(null); }}
                      />
                      <Button size="sm" className="h-7 px-2 text-xs" onClick={() => createCargo(setor.id)}>OK</Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Inline: novo setor */}
          {addingSetor ? (
            <div className="flex gap-1 px-1 py-1">
              <Input
                autoFocus
                value={newSetorNome}
                onChange={(e) => setNewSetorNome(e.target.value)}
                placeholder="Nome do setor"
                className="h-7 text-xs"
                onKeyDown={(e) => { if (e.key === "Enter") createSetor(); if (e.key === "Escape") setAddingSetor(false); }}
              />
              <Button size="sm" className="h-7 px-2 text-xs" onClick={createSetor}>OK</Button>
            </div>
          ) : (
            <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-muted-foreground text-xs" onClick={() => setAddingSetor(true)}>
              <Plus className="h-3.5 w-3.5" /> Novo setor
            </Button>
          )}
        </div>
      </div>

      {/* ── Painel direito: detalhes + permissões ── */}
      <div className="flex-1 overflow-y-auto">
        {!selection && (
          <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
            Selecione um setor ou cargo para editar
          </div>
        )}

        {selection && (
          <div className="space-y-6">
            {/* Header com nome e ações */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                {selection.type === "setor"
                  ? <Building2 className="h-6 w-6 text-muted-foreground" />
                  : <Briefcase className="h-6 w-6 text-muted-foreground" />}
                <div>
                  <h2 className="text-xl font-semibold">
                    {selection.type === "setor" ? selectedSetor?.nome : selectedCargo?.nome}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {selection.type === "setor"
                      ? `${selectedSetor?.total_cargos ?? 0} cargo(s) · ${selectedSetor?.total_usuarios ?? 0} usuário(s)`
                      : `${selectedCargo?.total_usuarios ?? 0} usuário(s) · slug: ${selectedCargo?.slug}`}
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={deleteItem}>
                <Trash2 className="h-3.5 w-3.5" /> Excluir
              </Button>
            </div>

            {/* Form de detalhes */}
            <div className="rounded-lg border bg-card p-5 space-y-4">
              <h3 className="font-medium text-sm flex items-center gap-2"><Pencil className="h-4 w-4" /> Detalhes</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">Nome</label>
                  <Input value={editNome} onChange={(e) => setEditNome(e.target.value)} className="h-9" />
                </div>
                {selection.type === "setor" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Descrição</label>
                    <Input value={editDescricao} onChange={(e) => setEditDescricao(e.target.value)} placeholder="Opcional" className="h-9" />
                  </div>
                )}
                {selection.type === "cargo" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Setor</label>
                    <select
                      value={editIdSetor}
                      onChange={(e) => setEditIdSetor(Number(e.target.value))}
                      className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                    >
                      {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <Button size="sm" className="gap-1.5" onClick={saveDetails} disabled={saving}>
                <Save className="h-3.5 w-3.5" /> Salvar detalhes
              </Button>
            </div>

            {/* Grid de permissões */}
            <div className="rounded-lg border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-medium text-sm">Permissões por módulo</h3>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" className="gap-1.5 text-xs"
                    onClick={() => setPerms((p) => p.map((m) => ({
                      ...m,
                      allowed: 1,
                      can_edit: ["comercial", "empreendimentos", "suporte"].includes(m.module_key) ? 1 : m.can_edit,
                    })))}
                    disabled={loadingPerms}>
                    Liberar tudo
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5 text-xs text-destructive hover:text-destructive"
                    onClick={() => setPerms((p) => p.map((m) => ({ ...m, allowed: 0, can_edit: 0, can_approve: 0 })))}
                    disabled={loadingPerms}>
                    Remover tudo
                  </Button>
                  <Button size="sm" className="gap-1.5" onClick={savePerms} disabled={saving || loadingPerms}>
                    <Save className="h-3.5 w-3.5" /> Salvar
                  </Button>
                </div>
              </div>

              {loadingPerms ? (
                <div className="text-sm text-muted-foreground py-4">Carregando...</div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-xs text-muted-foreground">
                      <th className="text-left py-2 font-medium">Módulo</th>
                      <th className="text-center py-2 font-medium w-20">Comum</th>
                      <th className="text-center py-2 font-medium w-20">Staff</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perms.map((p) => {
                      const hasStaff = ["comercial", "empreendimentos", "suporte"].includes(p.module_key);
                      return (
                        <tr key={p.module_key} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-2.5 font-medium">{p.title}</td>
                          <td className="py-2.5 text-center">
                            <Switch checked={!!p.allowed} onCheckedChange={() => togglePerm(p.module_key, "allowed")} />
                          </td>
                          <td className="py-2.5 text-center">
                            {hasStaff
                              ? <Switch checked={!!p.can_edit} disabled={!p.allowed} onCheckedChange={() => togglePerm(p.module_key, "can_edit")} />
                              : <span className="text-muted-foreground/30 text-xs">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
