import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Package, Search, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import apiFetch from "@/lib/apiFetch";

interface ProdutoImportacao {
  id: number;
  nome: string;
  descricao: string;
  partNumber: string;
  quantidade: number;
}

interface Importacao {
  id: number;
  nomeProcesso: string;
  dataChegada: string;
  status: "em_andamento" | "concluida" | "finalizada";
  produtos: ProdutoImportacao[];
}

const statusMap = {
  em_andamento: { label: "Em andamento", variant: "default" as const },
  concluida: { label: "Concluída", variant: "secondary" as const },
  finalizada: { label: "Finalizada", variant: "secondary" as const },
};

const toNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const formatDate = (value?: string) => {
  if (!value) return "Não informado";

  const onlyDate = String(value).slice(0, 10);
  const [year, month, day] = onlyDate.split("-");

  if (!year || !month || !day) return "Não informado";

  return `${day}/${month}/${year}`;
};

const parseProdutos = (produtos: any): ProdutoImportacao[] => {
  if (!produtos) return [];

  if (Array.isArray(produtos)) {
    return produtos.map((p: any) => ({
      id: Number(p.id ?? p.id_produto),
      nome: p.nome ?? p.nome_produto ?? "Produto",
      descricao: p.descricao ?? "",
      partNumber: p.partNumber ?? p.part_number ?? "",
      quantidade: toNumber(p.quantidade),
    }));
  }

  if (typeof produtos === "string") {
    const str = produtos.trim();
    if (!str) return [];

    try {
      const arr = JSON.parse(str.startsWith("[") ? str : `[${str}]`);
      if (!Array.isArray(arr)) return [];

      return arr.map((p: any) => ({
        id: Number(p.id ?? p.id_produto),
        nome: p.nome ?? p.nome_produto ?? "Produto",
        descricao: p.descricao ?? "",
        partNumber: p.partNumber ?? p.part_number ?? "",
        quantidade: toNumber(p.quantidade),
      }));
    } catch {
      return [];
    }
  }

  return [];
};

const normalizarImportacao = (i: any): Importacao => ({
  id: Number(i.id ?? i.id_importacao),
  nomeProcesso: i.nomeProcesso ?? i.nome_processo ?? "Importação",
  dataChegada: i.dataChegada ?? i.data_chegada ?? "",
  status: (i.status ?? "em_andamento") as Importacao["status"],
  produtos: parseProdutos(i.produtos),
});

export default function Importacoes() {
  const [importacoes, setImportacoes] = useState<Importacao[]>([]);
  const [busca, setBusca] = useState("");
  const [loading, setLoading] = useState(true);

  const carregarImportacoes = async () => {
    try {
      setLoading(true);

      const data = await apiFetch("/api/importacoes");
      const lista = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];

      setImportacoes(lista.map(normalizarImportacao));
    } catch (err) {
      console.error(err);

      toast({
        title: "Erro",
        description: "Não foi possível carregar as importações.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarImportacoes();
  }, []);

  const importacoesFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    if (!termo) return importacoes;

    return importacoes.filter((importacao) => {
      const bateNoProcesso = importacao.nomeProcesso.toLowerCase().includes(termo);

      const bateNosProdutos = importacao.produtos.some((produto) => {
        return (
          produto.partNumber.toLowerCase().includes(termo) ||
          produto.descricao.toLowerCase().includes(termo) ||
          produto.nome.toLowerCase().includes(termo)
        );
      });

      return bateNoProcesso || bateNosProdutos;
    });
  }, [importacoes, busca]);

  const resumo = useMemo(() => {
    return importacoes.reduce(
      (acc, importacao) => {
        acc.processos += 1;
        acc.itens += importacao.produtos.length;
        acc.quantidade += importacao.produtos.reduce(
          (total, produto) => total + produto.quantidade,
          0
        );

        return acc;
      },
      {
        processos: 0,
        itens: 0,
        quantidade: 0,
      }
    );
  }, [importacoes]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Logística</p>
          <h1 className="text-3xl font-bold">Importações a caminho</h1>
          <p className="text-muted-foreground">
            Consulta dos produtos previstos para chegada, agrupados por importação.
          </p>
        </div>

        <Badge variant="secondary" className="w-fit">
          {importacoesFiltradas.length} importações encontradas
        </Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Truck className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Importações</p>
              <p className="text-2xl font-bold">{resumo.processos}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Package className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Itens diferentes</p>
              <p className="text-2xl font-bold">{resumo.itens}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <CalendarDays className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-sm text-muted-foreground">Quantidade total</p>
              <p className="text-2xl font-bold">{resumo.quantidade}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="relative max-w-xl">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Buscar por importação, part number ou descrição..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="pl-10"
        />
      </div>

      {loading ? (
        <div className="rounded-xl border py-12 text-center text-muted-foreground">
          Carregando importações...
        </div>
      ) : importacoesFiltradas.length === 0 ? (
        <div className="rounded-xl border py-12 text-center text-muted-foreground">
          Nenhuma importação encontrada.
        </div>
      ) : (
        <div className="space-y-5">
          {importacoesFiltradas.map((importacao) => {
            const quantidadeTotal = importacao.produtos.reduce(
              (acc, produto) => acc + produto.quantidade,
              0
            );

            const status =
              statusMap[importacao.status] ?? statusMap.em_andamento;

            return (
              <Card key={importacao.id} className="overflow-hidden">
                <CardHeader className="border-b bg-muted/40">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <CardTitle className="text-lg">
                        {importacao.nomeProcesso}
                      </CardTitle>

                      <p className="mt-1 text-sm text-muted-foreground">
                        Chegada prevista:{" "}
                        <span className="font-medium text-foreground">
                          {formatDate(importacao.dataChegada)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Badge variant={status.variant}>{status.label}</Badge>
                      <Badge variant="outline">
                        {importacao.produtos.length} itens
                      </Badge>
                      <Badge variant="outline">
                        {quantidadeTotal} unidades
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                      <thead className="bg-background">
                        <tr className="border-b">
                          <th className="px-4 py-3 text-left font-semibold">
                            Part Number
                          </th>
                          <th className="px-4 py-3 text-left font-semibold">
                            Descrição
                          </th>
                          <th className="px-4 py-3 text-right font-semibold">
                            Quantidade a chegar
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {importacao.produtos.length === 0 ? (
                          <tr>
                            <td
                              colSpan={3}
                              className="px-4 py-8 text-center text-muted-foreground"
                            >
                              Nenhum item vinculado a esta importação.
                            </td>
                          </tr>
                        ) : (
                          importacao.produtos.map((produto) => (
                            <tr
                              key={`${importacao.id}-${produto.id}-${produto.partNumber}`}
                              className="border-b last:border-b-0 hover:bg-muted/40"
                            >
                              <td className="px-4 py-3">
                                <span className="font-mono text-xs">
                                  {produto.partNumber || "—"}
                                </span>
                              </td>

                              <td className="px-4 py-3">
                                <div>
                                  <p className="font-medium">
                                    {produto.descricao || produto.nome || "Sem descrição"}
                                  </p>

                                  {produto.nome && produto.nome !== produto.descricao && (
                                    <p className="text-xs text-muted-foreground">
                                      {produto.nome}
                                    </p>
                                  )}
                                </div>
                              </td>

                              <td className="px-4 py-3 text-right">
                                <span className="text-lg font-bold">
                                  {produto.quantidade}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}