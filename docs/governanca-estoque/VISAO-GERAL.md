# Governança de Estoque — Visão Geral

## O Problema

Com o crescimento das vendas, o processo de amarrar produtos a pedidos tornou-se
insustentável. Os sintomas:

- Produtos prometidos para mais de um cliente simultaneamente
- Controle de alocação feito em planilhas Excel
- Estoque ficando negativo no SAP após o faturamento
- Falta de visibilidade sobre o que está no navio, no porto seco e no físico
- Nacionalização feita sem saber quais clientes dependem daquele lote

---

## Os Três Pools de Estoque

```
┌─────────────────────┬──────────────────────────────────────────────────────┐
│ Pool                │ Descrição                                            │
├─────────────────────┼──────────────────────────────────────────────────────┤
│ Estoque Físico      │ Mercadoria no armazém, disponível imediatamente      │
│ Porto Seco (EADI)   │ Chegou no Brasil, aguarda desembaraço aduaneiro      │
│ Em Trânsito         │ Produto a caminho — ainda no navio                   │
└─────────────────────┴──────────────────────────────────────────────────────┘
```

Todos os três pools podem ser comprometidos com vendas — o Hub controla quem
tem direito a cada unidade.

---

## O Fluxo: Do Embarque ao Faturamento

```
COMPRA                    LOGÍSTICA                      COMERCIAL
──────                    ─────────                      ─────────

Ordem de Compra           Embarcado (navio)              Proposta criada
      │                         │                              │
      │                   Chega no porto                  Backoffice aloca
      │                   (02_EADI)                       produto à proposta
      │                         │                              │
      │                   Desembaraço                    Pedido de Venda (PV)
      │                   aduaneiro                           emitido
      │                         │                              │
      │                   Estoque físico                  Nota Fiscal
      └─────────────────────────┴──────────────────────── emitida no SAP
```

---

## O Papel de Cada Sistema

| Sistema | Responsabilidade |
|---------|-----------------|
| **SAP** | Fonte da verdade — quantidades reais, NF, pedidos de compra |
| **Hub** | Governança — quem pode vender o quê, alocações, aprovações |
| **Sync** | Hub lê estoque do SAP periodicamente e espelha no banco |

O Hub **não substitui** o SAP. Ele governa o processo *antes* de chegar no SAP.

---

## O Módulo de Governança de Estoque

### Para o Backoffice

**Painel de Propostas Pendentes**
- Lista todas as propostas aprovadas aguardando alocação de estoque
- Para cada proposta: quais produtos são necessários e em qual quantidade
- Permite alocar de qual pool cada produto vai sair (físico, EADI, trânsito)

**Visão de Estoque por Pool**
- Para cada produto: quanto tem no físico, EADI e a caminho
- Quanto já está alocado para outras propostas
- Saldo livre para novas vendas

**Fila de Nacionalização**
- Quais lotes no EADI têm vendas amarradas
- Prioridade de desembaraço baseada em comprometimento comercial

### Para o Vendedor

- Visibilidade de disponibilidade antes de criar a proposta
- Distinção clara entre pronta entrega e entrega futura

---

## Benefícios Esperados

| Antes | Depois |
|-------|--------|
| Excel para controle de alocação | Módulo dedicado no Hub |
| Estoque negativo no SAP | Alocação impede dupla venda |
| Nacionalização sem critério | Fila baseada em vendas comprometidas |
| Vendedor sem visibilidade de prazo | Prazo baseado em pool real |
| Proposta → PV sem controle | Gate de alocação antes do PV |

---

## Roadmap de Implantação

### Fase 1 — Visibilidade (MVP atual)
- Painel backoffice: estoque por pool + propostas pendentes
- Alocação manual pelo backoffice
- Sem bloqueio do fluxo atual

### Fase 2 — Gate
- Proposta só vira PV com alocação registrada
- Notificação automática ao backoffice quando proposta aprovada

### Fase 3 — Nacionalização
- Fila de desembaraço baseada em alocações
- Integração com módulo de Importações

### Fase 4 — Fechamento do Ciclo
- PV confirmado decrementa alocação
- NF emitida pelo SAP confirma no Hub
- Estoque atualizado via sync automático
