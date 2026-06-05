import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiFetch";
import { toast } from "sonner";
import { Plus, Trash2, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatDateTime } from "./suporte-constants";

type Resource = { id: number; name: string; type: string; identifier: string | null; description: string | null };
type Reservation = {
  id: number; resource_id: number; resource_name: string;
  starts_at: string; ends_at: string; notes: string | null; user_nome: string;
};

const TYPE_LABEL: Record<string, string> = {
  kit_ferramentas: "Kit ferramentas",
  carro: "Carro",
  outro: "Outro",
};

export default function Recursos() {
  const [items, setItems] = useState<Resource[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [open, setOpen] = useState(false);
  const [resOpen, setResOpen] = useState<number | null>(null);
  const [type, setType] = useState("kit_ferramentas");

  async function load() {
    const [r, rv] = await Promise.all([
      apiFetch("/api/suporte/resources"),
      apiFetch("/api/suporte/reservations"),
    ]);
    if (r?.ok)  setItems(r.resources ?? []);
    if (rv?.ok) setReservations(rv.reservations ?? []);
  }
  useEffect(() => { load(); }, []);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = await apiFetch("/api/suporte/resources", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: fd.get("name"), type,
        identifier: fd.get("identifier") || null,
        description: fd.get("description") || null,
      }),
    });
    if (!data?.ok) return toast.error(data?.error ?? "Erro.");
    toast.success("Recurso cadastrado."); setOpen(false); load();
  }

  async function reserve(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resOpen) return;
    const fd = new FormData(e.currentTarget);
    const data = await apiFetch("/api/suporte/reservations", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resource_id: resOpen,
        starts_at: fd.get("starts_at"),
        ends_at: fd.get("ends_at"),
        notes: fd.get("notes") || null,
      }),
    });
    if (!data?.ok) return toast.error(data?.error ?? "Erro.");
    toast.success("Reserva feita."); setResOpen(null); load();
  }

  async function remove(id: number) {
    if (!confirm("Excluir recurso?")) return;
    await apiFetch(`/api/suporte/resources/${id}`, { method: "DELETE" });
    load();
  }

  const agora = new Date();

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Recursos</h1>
          <p className="text-muted-foreground">Kits de ferramentas, carros e outros recursos compartilhados.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" /> Novo recurso</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Novo recurso</DialogTitle></DialogHeader>
            <form onSubmit={add} className="space-y-3">
              <div><Label>Nome *</Label><Input name="name" required /></div>
              <div>
                <Label>Tipo *</Label>
                <Select value={type} onValueChange={setType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TYPE_LABEL).map(([v, l]) => (
                      <SelectItem key={v} value={v}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Identificador (placa, código)</Label><Input name="identifier" /></div>
              <div><Label>Descrição</Label><Input name="description" /></div>
              <Button type="submit" className="w-full">Cadastrar</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {items.map((r) => {
          const myRes = reservations
            .filter((x) => x.resource_id === r.id && new Date(x.ends_at) >= agora)
            .slice(0, 3);
          return (
            <Card key={r.id} className="p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold">{r.name}</h3>
                  <p className="text-xs text-muted-foreground capitalize">{TYPE_LABEL[r.type] ?? r.type}</p>
                  {r.identifier && <p className="text-sm font-mono mt-1">{r.identifier}</p>}
                </div>
                <Button variant="ghost" size="sm" onClick={() => remove(r.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-3 w-full"
                onClick={() => setResOpen(r.id)}
              >
                <Calendar className="mr-2 h-3 w-3" /> Reservar
              </Button>
              {myRes.length > 0 && (
                <div className="mt-3 text-xs space-y-1 border-t pt-2">
                  {myRes.map((x) => (
                    <p key={x.id} className="text-muted-foreground">
                      {formatDateTime(x.starts_at)} → {formatDateTime(x.ends_at)}
                    </p>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
        {items.length === 0 && (
          <p className="col-span-full text-center text-muted-foreground py-12">Nenhum recurso cadastrado.</p>
        )}
      </div>

      <Dialog open={!!resOpen} onOpenChange={(v) => !v && setResOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova reserva</DialogTitle></DialogHeader>
          <form onSubmit={reserve} className="space-y-3">
            <div><Label>Início *</Label><Input name="starts_at" type="datetime-local" required /></div>
            <div><Label>Fim *</Label><Input name="ends_at" type="datetime-local" required /></div>
            <div><Label>Observações</Label><Input name="notes" /></div>
            <Button type="submit" className="w-full">Reservar</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
