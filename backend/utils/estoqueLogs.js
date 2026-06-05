// utils/estoqueLogs.js
// ==========================================================
// 🧩 Função utilitária para gerar mensagens padronizadas
// de origem de movimentações de estoque.
// ==========================================================

export function gerarOrigem(tipo, referencia = null) {
  const mensagens = {
    importacao: `Importação concluída${referencia ? ` (processo #${referencia})` : ""}`,
    proposta: `Reserva automática por proposta${referencia ? ` #${referencia}` : ""}`,
    cancelamento_proposta: `Cancelamento de reserva da proposta${referencia ? ` #${referencia}` : ""}`,
    faturamento: `Baixa automática após faturamento${referencia ? ` (NF #${referencia})` : ""}`,
    ajuste: `Ajuste manual via painel de estoque`,
    devolucao: `Devolução de produto${referencia ? ` (pedido #${referencia})` : ""}`,
    perda: `Baixa por perda ou dano físico`,
    correcao: `Correção de divergência sistêmica`,
  };

  return mensagens[tipo] || "Movimentação de estoque não especificada";
}
