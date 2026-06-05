// src/pages/FaturamentoBackoffice.tsx
/**
 * FaturamentoBackoffice.tsx
 * ------------------------------------------------------------
 * Objetivo:
 * - Lista do Backoffice (Letícia) para ver pedidos "P/ Faturar"
 * - Ao clicar, abre uma TELA dedicada do pedido (sem modal)
 *
 * Mudança (2026-02):
 * - Removido mock. Agora depende 100% do backend.
 */

import React, { useEffect, useMemo, useState } from "react";
import apiFetch from "@/lib/apiFetch";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

import { toast } from "sonner";
import { Search, RefreshCcw, ClipboardList, ChevronLeft, ChevronRight } from "lucide-react";

const PAGE_SIZE = 10;
import { useNavigate } from "react-router-dom";

type PedidoStatus =
  | "pendente_validacao"
  | "aprovado"
  | "reprovado"
  | "enviado_sap"
  | "erro_sap";

type PedidoListItem = {
  id: number; // id_envio
  id_proposta: number;
  cliente: string;
  cnpj?: string;
  modalidade?: "pronta_entrega" | "entrega_futura" | string;
  total: number;
  created_at: string; // ISO
  status: PedidoStatus;
  vendedor_nome?: string;
  vendedor_foto?: string | null;

  // atalhos úteis
  pagamento?: string;
  frete_pagador?: "cliente" | "lscompany" | string;
};

const formatBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(v) ? v : 0,
  );

const formatDateTimeBR = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR");
};
const getFotoVendedorUrl = (foto?: string | null) => {
  if (!foto) return null;

  if (foto.startsWith("http")) return foto;
  if (foto.startsWith("/uploads")) return `/api${foto}`;

  return `/api/uploads/${foto}`;
};
const labelModalidade = (m?: string) => {
  if (!m) return "—";
  if (m === "entrega_futura") return "Entrega futura";
  if (m === "pronta_entrega") return "Pronta entrega";
  return String(m).replace(/_/g, " ");
};

const statusUI: Record<
  PedidoStatus,
  {
    label: string;
    variant: "default" | "secondary" | "destructive" | "outline";
  }
> = {
  pendente_validacao: { label: "Pendente", variant: "secondary" },
  aprovado: { label: "Aprovado", variant: "default" },
  reprovado: { label: "Reprovado", variant: "destructive" },
  enviado_sap: { label: "Enviado SAP", variant: "outline" },
  erro_sap: { label: "Erro SAP", variant: "destructive" },
};

export default function FaturamentoBackoffice() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [pedidos, setPedidos] = useState<PedidoListItem[]>([]);

  // filtros
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<PedidoStatus | "todos">("todos");
  const [page, setPage] = useState(1);

  const carregarLista = async () => {
    setLoading(true);
    try {
      // ✅ Se quiser filtrar no backend depois: /api/faturamento/pedidos?status=...
      const qs =
        status !== "todos" ? `?status=${encodeURIComponent(status)}` : "";
      const data = await apiFetch(`/api/faturamento/pedidos${qs}`);

      const items = Array.isArray(data) ? data : (data?.items ?? []);
      setPedidos(items);
    } catch (e: any) {
      console.error(e);
      setPedidos([]);
      toast.error(
        e?.error ||
          e?.message ||
          "Não foi possível carregar os pedidos do backoffice.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarLista();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtrados = useMemo(() => {
    const term = q.trim().toLowerCase();
    return pedidos.filter((p) => {
      const bateTexto =
        term === ""
          ? true
          : `${p.id} ${p.id_proposta} ${p.cliente} ${p.cnpj ?? ""}`
              .toLowerCase()
              .includes(term);

      // ✅ frontend ainda filtra, mesmo que backend filtre também
      const bateStatus = status === "todos" ? true : p.status === status;

      return bateTexto && bateStatus;
    });
  }, [pedidos, q, status]);

  const totalPages = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginados = filtrados.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const abrirDetalhe = (item: PedidoListItem) => {
    navigate(`/backoffice/faturamento/${item.id}`);
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header showUser />

      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Topo */}
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <h1 className="text-3xl font-bold flex items-center gap-2">
                <ClipboardList className="h-7 w-7" />
                Backoffice • Faturamento
              </h1>
              <p className="text-muted-foreground">
                Clique em um pedido para validar e enviar para o SAP.
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={carregarLista}
                disabled={loading}
              >
                <RefreshCcw className="h-4 w-4 mr-2" />
                Atualizar
              </Button>
            </div>
          </div>

          {/* Filtros */}
          <Card>
            <CardHeader>
              <CardTitle>Filtros</CardTitle>
              <CardDescription>
                Busque por cliente, CNPJ, ID do pedido ou ID da proposta.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex flex-col md:flex-row gap-3 md:items-center">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                  <Input
                    value={q}
                    onChange={(e) => { setQ(e.target.value); setPage(1); }}
                    placeholder="Buscar por cliente, CNPJ, #pedido, #proposta..."
                    className="pl-9"
                  />
                </div>

                <div className="flex gap-2 flex-wrap">
                  {(
                    [
                      ["todos", "Todos"],
                      ["pendente_validacao", "Pendentes"],
                      ["enviado_sap", "Enviados SAP"],
                    ] as const
                  ).map(([val, label]) => (
                    <Button
                      key={val}
                      type="button"
                      variant={status === val ? "default" : "outline"}
                      onClick={() => { setStatus(val as any); setPage(1); }}
                      className="h-9"
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Lista */}
          <Card>
            <CardHeader>
              <CardTitle>Pedidos</CardTitle>
              <CardDescription>
                Selecione um pedido para abrir a tela de validação.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Mobile: cards */}
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="text-sm text-muted-foreground">
                    Carregando...
                  </div>
                ) : filtrados.length === 0 ? (
                  <div className="text-sm text-muted-foreground">
                    Nenhum pedido encontrado.
                  </div>
                ) : (
                  paginados.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => abrirDetalhe(p)}
                      className="text-left rounded-lg border p-4 hover:bg-muted/40 transition"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">{p.cliente}</p>
                          <div className="mt-1 flex items-center gap-2">
                            {getFotoVendedorUrl(p.vendedor_foto) ? (
                              <img
                                src={getFotoVendedorUrl(p.vendedor_foto)!}
                                alt={p.vendedor_nome || "Vendedor"}
                                className="h-6 w-6 rounded-full object-cover border"
                              />
                            ) : (
                              <div className="h-6 w-6 rounded-full border bg-muted flex items-center justify-center text-[10px] font-semibold">
                                {(p.vendedor_nome || "?")
                                  .charAt(0)
                                  .toUpperCase()}
                              </div>
                            )}

                            <span className="text-xs text-muted-foreground">
                              {p.vendedor_nome || "—"} • Pedido #{p.id} •
                              Proposta #{p.id_proposta}
                            </span>
                          </div>
                        </div>
                        <Badge variant={statusUI[p.status].variant}>
                          {statusUI[p.status].label}
                        </Badge>
                      </div>

                      <Separator className="my-3" />

                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <p className="text-xs text-muted-foreground">Total</p>
                          <p className="font-medium">{formatBRL(p.total)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">
                            Modalidade
                          </p>
                          <p className="font-medium">
                            {labelModalidade(p.modalidade)}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-xs text-muted-foreground">
                            Criado em
                          </p>
                          <p className="font-medium">
                            {formatDateTimeBR(p.created_at)}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Desktop: tabela */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-muted-foreground">
                    <tr className="border-b">
                      <th className="text-left py-2 pr-2">Pedido</th>
                      <th className="text-left py-2 pr-2">Cliente</th>
                      <th className="text-left py-2 pr-2">Modalidade</th>
                      <th className="text-left py-2 pr-2">Status</th>
                      <th className="text-right py-2 pr-2">Total</th>
                      <th className="text-left py-2">Criado em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-muted-foreground">
                          Carregando...
                        </td>
                      </tr>
                    ) : filtrados.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-4 text-muted-foreground">
                          Nenhum pedido encontrado.
                        </td>
                      </tr>
                    ) : (
                      paginados.map((p) => (
                        <tr
                          key={p.id}
                          className="border-b hover:bg-muted/40 cursor-pointer"
                          onClick={() => abrirDetalhe(p)}
                        >
                          <td className="py-2 pr-2">
                            <div className="flex items-center gap-3">
                              {getFotoVendedorUrl(p.vendedor_foto) ? (
                                <img
                                  src={getFotoVendedorUrl(p.vendedor_foto)!}
                                  alt={p.vendedor_nome || "Vendedor"}
                                  className="h-9 w-9 rounded-full object-cover border"
                                />
                              ) : (
                                <div className="h-9 w-9 rounded-full border bg-muted flex items-center justify-center text-xs font-semibold">
                                  {(p.vendedor_nome || "?")
                                    .charAt(0)
                                    .toUpperCase()}
                                </div>
                              )}

                              <div>
                                <div className="font-medium">
                                  {p.vendedor_nome || "—"}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  Pedido #{p.id} • Proposta #{p.id_proposta}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2 pr-2">
                            <div className="font-medium">{p.cliente}</div>
                            <div className="text-xs text-muted-foreground">
                              {p.cnpj ?? "—"}
                            </div>
                          </td>
                          <td className="py-2 pr-2">
                            {labelModalidade(p.modalidade)}
                          </td>
                          <td className="py-2 pr-2">
                            <Badge variant={statusUI[p.status].variant}>
                              {statusUI[p.status].label}
                            </Badge>
                          </td>
                          <td className="py-2 pr-2 text-right font-semibold">
                            {formatBRL(p.total)}
                          </td>
                          <td className="py-2">
                            {formatDateTimeBR(p.created_at)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t">
                  <p className="text-xs text-muted-foreground">
                    {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtrados.length)} de {filtrados.length} pedidos
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline" size="sm" className="h-7 w-7 p-0"
                      disabled={safePage === 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="px-2 text-xs">{safePage} / {totalPages}</span>
                    <Button
                      variant="outline" size="sm" className="h-7 w-7 p-0"
                      disabled={safePage === totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  );
}
