// src/pages/FaturamentoBackofficeCriarBP.tsx
/**
 * FaturamentoBackofficeCriarBP.tsx
 * ------------------------------------------------------------
 * Objetivo (UI):
 * - Tela para criar Parceiro de Negócios (PN) quando não encontrado no SAP
 * - ULTRA minimalista: só o essencial
 *
 * Campos:
 * - Nome (Razão Social)
 * - Documento (CNPJ ou CPF) com toggle + MÁSCARA dinâmica
 * - Moeda fixa: BRL
 * - Vendedor: puxar de quem criou o pedido (não editável aqui; vem do state/Resumo)
 * - Grupo fixo: HUBOS
 *
 * Fluxo:
 * - Chega aqui via navigate(..., { state: { from, pedidoResumo, pnDraft } })
 * - Ao salvar (mock), volta para "from" passando state { pnCreated, pnCardCode, pnDraft }
 */

import React, { useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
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
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";

import { toast } from "sonner";
import { ArrowLeft, Building2, User2 } from "lucide-react";

import InputMask from "react-input-mask";

const onlyDigits = (v: string) => String(v || "").replace(/\D/g, "");

type DocTipo = "cnpj" | "cpf";

type PNForm = {
  nome: string;
  doc_tipo: DocTipo;
  cnpj: string; // com máscara (armazenamos como o usuário digitou)
  cpf: string;  // com máscara

  // fixos
  grupo: "HUBOS";
  moeda: "BRL";

  // vem do pedido (não editável aqui)
  vendedor_nome?: string;
  vendedor_id?: number | string;
};

type LocationState = {
  from?: string;
  pedidoResumo?: {
    id: number;
    cliente: string;
    cnpj?: string; // pode vir como CNPJ/CPF (aqui não importa, inferimos)
    vendedor_nome?: string;
    vendedor_id?: number | string;
  };
  pnDraft?: PNForm;
};

export default function FaturamentoBackofficeCriarBP() {
  const { idPedido } = useParams<{ idPedido: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state || {}) as LocationState;

  const from =
    state.from ||
    (idPedido ? `/backoffice/faturamento/${idPedido}` : "/backoffice/faturamento");

  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<PNForm>(() => {
    const draft = state.pnDraft;

    // tenta inferir doc vindo do resumo, se existir
    const docFromResumo = onlyDigits(state.pedidoResumo?.cnpj || "");
    const inferredTipo: DocTipo = docFromResumo.length === 11 ? "cpf" : "cnpj";

    // se vier número "seco" do resumo, jogamos no campo com máscara (o InputMask vai formatar enquanto digita,
    // mas não "autoformata" valor inicial perfeitamente). Aqui a gente só seta os dígitos e pronto.
    // O usuário pode ajustar se quiser.
    const initialCnpj = inferredTipo === "cnpj" ? docFromResumo : "";
    const initialCpf = inferredTipo === "cpf" ? docFromResumo : "";

    return (
      draft || {
        nome: state.pedidoResumo?.cliente || "",
        doc_tipo: inferredTipo,
        cnpj: initialCnpj,
        cpf: initialCpf,
        grupo: "HUBOS",
        moeda: "BRL",
        vendedor_nome: state.pedidoResumo?.vendedor_nome || "",
        vendedor_id: state.pedidoResumo?.vendedor_id,
      }
    );
  });

  const tituloTopo = useMemo(() => {
    if (state.pedidoResumo?.cliente) return state.pedidoResumo.cliente;
    return "Novo Parceiro de Negócios (PN)";
  }, [state.pedidoResumo]);

  const docLabel = form.doc_tipo === "cnpj" ? "CNPJ" : "CPF";
  const docPlaceholder =
    form.doc_tipo === "cnpj" ? "00.000.000/0000-00" : "000.000.000-00";

  const docValue = form.doc_tipo === "cnpj" ? form.cnpj : form.cpf;
  const docDigits = onlyDigits(docValue);

  const mask = form.doc_tipo === "cnpj" ? "99.999.999/9999-99" : "999.999.999-99";

  const validarMinimo = () => {
    if (!form.nome.trim()) return "Informe a Razão Social.";
    if (form.doc_tipo === "cnpj" && docDigits.length !== 14)
      return "CNPJ inválido (precisa ter 14 dígitos).";
    if (form.doc_tipo === "cpf" && docDigits.length !== 11)
      return "CPF inválido (precisa ter 11 dígitos).";
    return null;
  };

  const salvar = async () => {
    const err = validarMinimo();
    if (err) {
      toast.error(err);
      return;
    }

    setSaving(true);

    // UI MOCK: simula criação e volta
    setTimeout(() => {
      const pnCardCode = "C00000001"; // mock
      toast.success("PN criado com sucesso (mock).");

      // persistimos o draft "limpo" (somente os campos que importam)
      const pnDraft: PNForm = {
        nome: form.nome.trim(),
        doc_tipo: form.doc_tipo,
        cnpj: form.doc_tipo === "cnpj" ? docDigits : "",
        cpf: form.doc_tipo === "cpf" ? docDigits : "",
        grupo: "HUBOS",
        moeda: "BRL",
        vendedor_nome: form.vendedor_nome || "",
        vendedor_id: form.vendedor_id,
      };

      navigate(from, {
        replace: true,
        state: {
          pnCreated: true,
          pnCardCode,
          pnDraft,
        },
      });
    }, 600);
  };

  const onToggleDoc = (isCpf: boolean) => {
    // Switch: false => CNPJ, true => CPF
    const nextTipo: DocTipo = isCpf ? "cpf" : "cnpj";
    setForm((p) => ({ ...p, doc_tipo: nextTipo }));
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header showUser />

      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Topo */}
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <h1 className="text-3xl font-bold flex items-center gap-2">
                <Building2 className="h-7 w-7" />
                Criar Parceiro (PN)
              </h1>
              <p className="text-muted-foreground">
                {state.pedidoResumo?.id ? (
                  <>
                    Pedido #{state.pedidoResumo.id} •{" "}
                    <span className="font-medium">{tituloTopo}</span>
                  </>
                ) : (
                  <span className="font-medium">{tituloTopo}</span>
                )}
              </p>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => navigate(from)} disabled={saving}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Voltar
              </Button>
              <Button onClick={salvar} disabled={saving}>
                {saving ? "Criando..." : "Criar PN"}
              </Button>
            </div>
          </div>

          {/* Dados essenciais */}
          <Card>
            <CardHeader>
              <CardTitle>Dados essenciais</CardTitle>
              <CardDescription>
                Só o mínimo para o SAP aceitar o PN e liberar a criação do pedido de venda.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Razão social */}
              <div className="space-y-2">
                <Label>Nome (Razão Social) *</Label>
                <Input
                  value={form.nome}
                  placeholder="Ex: Empresa XYZ LTDA"
                  onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))}
                />
              </div>

              {/* Documento + Toggle + Máscara dinâmica */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <Label>{docLabel} *</Label>

                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">CNPJ</span>
                    <Switch
                      checked={form.doc_tipo === "cpf"}
                      onCheckedChange={onToggleDoc}
                      disabled={saving}
                    />
                    <span className="text-sm text-muted-foreground">CPF</span>
                  </div>
                </div>

                <InputMask
                  key={form.doc_tipo} // garante que a máscara troca “limpinho” ao alternar
                  mask={mask}
                  value={docValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    setForm((p) =>
                      p.doc_tipo === "cnpj" ? { ...p, cnpj: v } : { ...p, cpf: v }
                    );
                  }}
                  disabled={saving}
                >
                  {(inputProps: any) => (
                    <Input {...inputProps} placeholder={docPlaceholder} />
                  )}
                </InputMask>

                <p className="text-xs text-muted-foreground">
                  A máscara muda com o toggle. Ao salvar, a gente envia só os números.
                </p>
              </div>

              <Separator />

              {/* Fixos */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Moeda</Label>
                  <Input value="BRL (Real)" disabled />
                </div>

                <div className="space-y-2">
                  <Label>Grupo</Label>
                  <Input value="HUBOS" disabled />
                </div>
              </div>

              {/* Vendedor (somente visual) */}
              <div className="rounded-md border p-3 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <User2 className="h-4 w-4" />
                  <span>Vendedor (vem do pedido)</span>
                </div>

                <div className="mt-1">
                  <span className="font-medium">
                    {form.vendedor_nome?.trim()
                      ? form.vendedor_nome
                      : "— não informado no resumo —"}
                  </span>
                  {form.vendedor_id !== undefined && form.vendedor_id !== null && (
                    <span className="text-muted-foreground"> • ID: {String(form.vendedor_id)}</span>
                  )}
                </div>

                <p className="text-xs text-muted-foreground mt-2">
                  Isso será enviado pro backend e o SAP recebe o vendedor automaticamente.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Rodapé */}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => navigate(from)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={saving}>
              {saving ? "Criando..." : "Criar PN"}
            </Button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
