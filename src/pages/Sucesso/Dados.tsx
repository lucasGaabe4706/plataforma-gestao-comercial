import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "@/lib/apiFetch";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BarChart2, Send, CheckCircle2, TrendingUp } from "lucide-react";

type TemplateStats = {
  id: number; nome: string; descricao: string | null; criado_em: string;
  total_enviado: number; total_respondido: number; total_visualizado: number;
  taxa_resposta: number | null;
};

export default function Dados() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<TemplateStats[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch("/api/sucesso/dados").then((d) => {
      if (d?.ok) setTemplates(d.templates ?? []);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div className="p-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {[1,2,3].map(i => <div key={i} className="h-40 rounded-xl bg-muted animate-pulse" />)}
    </div>
  );

  return (
    <div className="p-6 md:p-10">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Resultados</h1>
        <p className="text-muted-foreground">Clique em um modelo para ver KPIs e respostas detalhadas.</p>
      </div>

      {templates.length === 0 && (
        <div className="flex h-64 items-center justify-center rounded-xl border border-dashed">
          <p className="text-muted-foreground text-sm">Nenhum modelo criado ainda.</p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {templates.map((t) => (
          <Card
            key={t.id}
            onClick={() => navigate(`/sucesso/dados/${t.id}`)}
            className="p-5 cursor-pointer hover:border-primary/50 hover:shadow-md transition-all"
          >
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <BarChart2 className="h-5 w-5 text-primary" />
              </div>
              {t.taxa_resposta !== null && (
                <Badge
                  className={`text-xs ${
                    t.taxa_resposta >= 60
                      ? "bg-green-50 text-green-700 border-green-200"
                      : t.taxa_resposta >= 30
                      ? "bg-yellow-50 text-yellow-700 border-yellow-200"
                      : "bg-red-50 text-red-600 border-red-200"
                  }`}
                  variant="outline"
                >
                  {t.taxa_resposta}% resposta
                </Badge>
              )}
            </div>

            <h3 className="font-semibold">{t.nome}</h3>
            {t.descricao && (
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{t.descricao}</p>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <Kpi icon={Send} label="Enviados" value={t.total_enviado} />
              <Kpi icon={CheckCircle2} label="Respondidos" value={t.total_respondido} color="text-green-600" />
              <Kpi icon={TrendingUp} label="Visualizados" value={t.total_visualizado} color="text-yellow-600" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function Kpi({
  icon: Icon, label, value, color = "text-primary",
}: { icon: typeof Send; label: string; value: number; color?: string }) {
  return (
    <div className="rounded-lg bg-muted/40 p-2">
      <Icon className={`mx-auto h-4 w-4 ${color}`} />
      <p className="mt-1 text-lg font-bold">{value}</p>
      <p className="text-[10px] text-muted-foreground leading-tight">{label}</p>
    </div>
  );
}
