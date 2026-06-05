import { useState } from "react";
import { Check, X, ChevronUp } from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";

const formatarMoeda = (valor: number) => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor);
};

interface Produto {
  id: number;
  descricao:string;
  quantidade: number;
  valorUnitario: number;
  total: number;
  prazo?: string;
}

interface Proposta {
  id: number;
  vendedor: { nome: string; foto: string };
  cliente: string;
  produtos?: Produto[];
}

interface CardAprovacaoProps {
  proposta: Proposta;
  onAprovar: (id: number) => void;
  onRecusar: (id: number) => void;
}

const CardAprovacao = ({ proposta, onAprovar, onRecusar }: CardAprovacaoProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [novoPreco, setNovoPreco] = useState("");

  const handleAprovar = () => {
    toast({
      title: "Proposta aprovada com sucesso",
      description: `A proposta de ${proposta.vendedor.nome} foi aprovada.`,
    });
    onAprovar(proposta.id);
  };

  const handleRecusar = () => {
    if (!isExpanded) {
      setIsExpanded(true);
      toast({
        title: "Proposta recusada",
        description: "Aguardando retorno do vendedor.",
        variant: "destructive",
      });
      onRecusar(proposta.id);
    }
  };

  const handleEnviarSugestao = () => {
    if (!novoPreco || parseFloat(novoPreco) <= 0) {
      toast({
        title: "Valor inválido",
        description: "Por favor, informe um valor válido.",
        variant: "destructive",
      });
      return;
    }

    toast({
      title: "Sugestão enviada ao vendedor",
      description: `Novo preço sugerido: R$ ${parseFloat(novoPreco).toFixed(2)}`,
    });
    setIsExpanded(false);
    setNovoPreco("");
  };

  return (
    <Card className="overflow-hidden hover:shadow-lg transition-shadow">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3 mb-4">
          <Avatar className="h-12 w-12">
            <AvatarImage src={proposta.vendedor.foto} />
            <AvatarFallback>{proposta.vendedor.nome.split(' ').map(n => n[0]).join('')}</AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <h3 className="font-semibold text-lg">{proposta.vendedor.nome}</h3>
            <p className="text-sm text-muted-foreground">{proposta.cliente}</p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pb-4">
        {proposta.produtos && proposta.produtos.length > 0 ? (
          proposta.produtos.map((produto) => {
            

            return (
              <div key={produto.id} className="grid grid-cols-2 gap-4 mb-4 p-2 border rounded">
                <div>
                  <p className="text-sm text-muted-foreground">Produto</p>
                  <p className="font-medium leading-snug line-clamp-2">
    {produto.descricao || "—"}
  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Preço Base</p>
                 <p className="font-semibold text-lg">
  {formatarMoeda(produto.valorUnitario)}
</p>

                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Valor Aplicado</p>
                  <p className="font-semibold text-lg text-primary">
  {formatarMoeda(produto.total)}
</p>

                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Prazo</p>
                  <p className="font-medium">{produto.prazo || "-"}</p>
                </div>
              </div>
            );
          })
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum produto adicionado.</p>
        )}
      </CardContent>

      <CardFooter className="flex flex-col gap-2 pt-4 border-t">
        <div className="flex gap-2 w-full">
          <Button
            onClick={handleAprovar}
            className="flex-1 bg-green-600 hover:bg-green-700"
            size="lg"
          >
            <Check className="h-4 w-4 mr-2" />
            Aprovar
          </Button>
          <Button
            onClick={handleRecusar}
            variant="destructive"
            className="flex-1"
            size="lg"
          >
            <X className="h-4 w-4 mr-2" />
            Recusar
          </Button>
        </div>

        {isExpanded && (
          <div className="w-full pt-4 border-t animate-in slide-in-from-top-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor={`novo-preco-${proposta.id}`} className="text-sm font-medium">
                  Sugerir novo preço
                </Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsExpanded(false)}
                >
                  <ChevronUp className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex gap-2">
                <Input
                  id={`novo-preco-${proposta.id}`}
                  type="number"
                  step="0.01"
                  placeholder="Ex: 3800.00"
                  value={novoPreco}
                  onChange={(e) => setNovoPreco(e.target.value)}
                  className="flex-1"
                />
                <Button onClick={handleEnviarSugestao} size="default">
                  Enviar
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardFooter>
    </Card>
  );
};

export default CardAprovacao;
