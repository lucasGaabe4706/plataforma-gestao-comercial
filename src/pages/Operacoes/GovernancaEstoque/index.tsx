import { useState } from "react";
import { RefreshCw, Warehouse, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useGovernancaEstoque } from "@/hooks/useGovernancaEstoque";
import PVsEmAberto from "./PVsEmAberto";
import VisaoEstoque from "./VisaoEstoque";

export default function GovernancaEstoque() {
  const {
    estoque,
    pvs,
    loadingEstoque,
    loadingPVs,
    carregarEstoque,
    carregarPVs,
    carregarAlocacoes,
    carregarSources,
    alocar,
    cancelarAlocacao,
  } = useGovernancaEstoque();

  const pendentes  = pvs.filter((p) => !p.totalmente_alocada).length;
  const alocadas   = pvs.filter((p) => p.totalmente_alocada).length;
  const semSaldo   = estoque.filter((e) => e.saldo_livre === 0 && e.total > 0).length;

  const atualizar = () => {
    carregarEstoque();
    carregarPVs();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Backoffice</p>
          <h1 className="text-3xl font-bold">Governança de Estoque</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Alocação de estoque para PVs em aberto no SAP — físico, EADI e trânsito.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={atualizar} className="gap-1.5 w-fit">
          <RefreshCw className="h-3.5 w-3.5" />
          Atualizar
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">PVs pendentes</p>
            {loadingPVs ? (
              <Skeleton className="h-8 w-12 mt-1" />
            ) : (
              <p className="text-2xl font-bold text-amber-600">{pendentes}</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">PVs totalmente alocados</p>
            {loadingPVs ? (
              <Skeleton className="h-8 w-12 mt-1" />
            ) : (
              <p className="text-2xl font-bold text-green-600">{alocadas}</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Produtos sem saldo</p>
            {loadingEstoque ? (
              <Skeleton className="h-8 w-12 mt-1" />
            ) : (
              <p className="text-2xl font-bold text-red-600">{semSaldo}</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Total em estoque</p>
            {loadingEstoque ? (
              <Skeleton className="h-8 w-12 mt-1" />
            ) : (
              <p className="text-2xl font-bold">
                {estoque.reduce((s, e) => s + e.total, 0).toLocaleString("pt-BR")} un.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabs principais */}
      <Tabs defaultValue="pvs" className="w-full">
        <TabsList>
          <TabsTrigger value="pvs" className="gap-1.5">
            <TrendingUp className="h-4 w-4" />
            PVs em Aberto
            {pendentes > 0 && (
              <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-xs">
                {pendentes}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="estoque" className="gap-1.5">
            <Warehouse className="h-4 w-4" />
            Visão de Estoque
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pvs" className="mt-4">
          <PVsEmAberto
            pvs={pvs}
            loading={loadingPVs}
            onAlocar={alocar}
            onCancelarAlocacao={cancelarAlocacao}
            carregarAlocacoes={carregarAlocacoes}
            carregarSources={carregarSources}
          />
        </TabsContent>

        <TabsContent value="estoque" className="mt-4">
          <VisaoEstoque
            estoque={estoque}
            loading={loadingEstoque}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
