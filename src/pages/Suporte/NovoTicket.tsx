import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { TicketForm } from "./TicketForm";

export default function NovoTicket() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col items-center">
      <div className="w-full max-w-2xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Novo ticket</h1>
        <p className="text-muted-foreground">Para registros que chegam por WhatsApp, e-mail ou telefone.</p>
      </div>
      <Card className="p-6 md:p-8 shadow-sm">
        <TicketForm
          source="interno"
          onCreated={(id) => navigate(`/suporte/tickets/${id}`)}
        />
      </Card>
      </div>
    </div>
  );
}
