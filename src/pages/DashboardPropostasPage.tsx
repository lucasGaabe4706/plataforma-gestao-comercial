import React from "react";
import { useNavigate } from "react-router-dom";
import DashboardPropostas from "@/components/DashboardPropostas";

export default function DashboardPropostasPage() {
  const navigate = useNavigate();

  const handleEditarProposta = (propostaId: string) => {
    // adiciona o id da proposta na query string para a página de criação
    navigate(`/produtos?editar=${propostaId}`);
  };

  return <DashboardPropostas onEditarProposta={handleEditarProposta} />;
}
