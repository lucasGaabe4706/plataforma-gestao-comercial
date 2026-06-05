# Governança de Estoque — Arquitetura Técnica

## Princípio Central

> SAP é a fonte da verdade para quantidades. O Hub adiciona a camada de
> governança: quem aloca o quê, quando e por quê. Toda decisão de negócio
> passa pelo Hub antes de chegar no SAP.

---

## Diagrama de Módulos

```
┌─────────────────────────────────────────────────────────┐
│                        SAP B1                           │
│  Items (WarehouseInfoCollection)                        │
│  WarehouseCodes: 01, 02, 02_EADI, 03, 04, ...          │
└────────────────────────┬────────────────────────────────┘
                         │ sync periódico
                         ▼
┌─────────────────────────────────────────────────────────┐
│                   executive_estoque                     │
│  empresa_id | item_code | deposito | quantidade         │
│  02_EADI → porto seco                                   │
│  01, 02, 03, 04 → estoque físico                        │
└──────────────┬──────────────────────────────────────────┘
               │ lido por
               ▼
┌─────────────────────────────────────────────────────────┐
│             estoqueGovernancaService.js                 │
│                                                         │
│  + visaoGeralEstoque()                                  │
│  + propostasPendentesAlocacao()                         │
│  + alocacoesParaProposta()                              │
│  + criarAlocacao()                                      │
│  + cancelarAlocacao()                                   │
└──────────────┬──────────────────────────────────────────┘
               │ chamado por
               ▼
┌─────────────────────────────────────────────────────────┐
│           /api/governanca-estoque (routes)              │
│                                                         │
│  GET  /visao-geral                                      │
│  GET  /propostas-pendentes                              │
│  GET  /alocacoes/:id_proposta                           │
│  POST /alocar                                           │
│  DELETE /alocacoes/:id                                  │
└──────────────┬──────────────────────────────────────────┘
               │ consumido por
               ▼
┌─────────────────────────────────────────────────────────┐
│      src/pages/Operacoes/GovernancaEstoque/             │
│                                                         │
│  useGovernancaEstoque.ts     → hook de dados            │
│  PropostasPendentes.tsx      → lista de propostas       │
│  VisaoEstoque.tsx            → painel por pool          │
│  ModalAlocacao.tsx           → ação de alocar           │
└─────────────────────────────────────────────────────────┘
```

---

## Tabelas Envolvidas

### Fonte SAP (read-only pelo Hub)
```sql
executive_estoque
  empresa_id   VARCHAR(20)   -- empresa SAP
  item_code    VARCHAR(50)   -- = part_number no Hub
  deposito     VARCHAR(50)   -- 02_EADI = porto seco; 01/02/03/04 = físico
  quantidade   DECIMAL(15,3)
  data_referencia DATE
```

### Alocações do Hub (read/write)
```sql
supply_inventory_sources
  part_number            VARCHAR(50)
  source_type            ENUM('estoque_atual','porto_seco','transito',...)
  status_fisico          ENUM('em_estoque','porto_seco','em_transito',...)
  quantidade_total       INT
  quantidade_disponivel  INT
  data_prevista_disponibilidade DATE

supply_inventory_allocations
  source_id              INT → supply_inventory_sources.id
  allocation_type        ENUM('proposta','pv','faturamento',...)
  allocation_reference_id INT -- = id_proposta
  part_number            VARCHAR(50)
  quantidade_alocada     INT
  prioridade             TINYINT  -- 1=faturado 2=pv 3=proposta
  status                 ENUM('ativo','cancelado')
```

### Propostas (existente)
```sql
propostas
  id_proposta, numero_proposta, nome_cliente, status, valor_total

itens_proposta
  id_proposta, id_produto, quantidade, preco_aplicado

produtos
  id_produto, part_number, nome
```

---

## Lógica de Pools

```javascript
// Depositos no SAP que mapeiam para EADI (porto seco)
const DEPOSITOS_EADI = ['02_EADI'];

// Depositos que mapeiam para estoque físico disponível
const DEPOSITOS_FISICO = ['01', '02', '02_EXPED', '03', '04', '04_EXPED', '04_VENDA'];

// Estoque em trânsito vem de supply_inventory_sources
// com status_fisico = 'em_transito'
```

---

## Cálculo de Saldo Disponível por Produto

```
saldo_livre = (físico + EADI + trânsito) - total_alocado_ativo
```

Onde:
- `físico` = Σ `executive_estoque.quantidade` WHERE `deposito IN DEPOSITOS_FISICO`
- `EADI` = Σ `executive_estoque.quantidade` WHERE `deposito IN DEPOSITOS_EADI`
- `trânsito` = Σ `supply_inventory_sources.quantidade_disponivel` WHERE `status_fisico = 'em_transito'`
- `total_alocado_ativo` = Σ `supply_inventory_allocations.quantidade_alocada` WHERE `status = 'ativo'`

---

## Regras de Negócio

1. **Alocação não bloqueia PV no MVP** — o backoffice aloca mas o fluxo
   de PV não é gatekeado ainda (Fase 2).

2. **Uma unidade não pode ser alocada duas vezes** — `quantidade_disponivel`
   em `supply_inventory_sources` deve ser decrementado ao alocar.

3. **EADI pode ser alocado antes do desembaraço** — o prazo de entrega
   ao cliente deve refletir isso.

4. **Trânsito pode ser alocado** — com data estimada de chegada visível.

5. **Cancelar proposta libera alocação** — alocações ligadas à proposta
   mudam para `status = 'cancelado'`.

---

## Estrutura de Pastas

```
backend/
├── services/
│   └── estoqueGovernancaService.js    ← lógica de negócio
├── routes/
│   └── governancaEstoque.js           ← handlers HTTP finos

src/
├── pages/
│   └── Operacoes/
│       └── GovernancaEstoque/
│           ├── index.tsx              ← página principal
│           ├── PropostasPendentes.tsx ← componente lista
│           ├── VisaoEstoque.tsx       ← componente painel
│           └── ModalAlocacao.tsx      ← componente ação
├── hooks/
│   └── useGovernancaEstoque.ts        ← hook de dados

docs/
└── governanca-estoque/
    ├── VISAO-GERAL.md                 ← este doc (apresentação)
    └── ARQUITETURA-TECNICA.md         ← este arquivo
```

---

## Extensão do Sync SAP

O `sapExecutiveEstoqueService.js` atual só sincroniza depósitos `_TERCE`.
Para incluir `02_EADI` e os físicos, o serviço precisa ser estendido para
processar todos os `WarehouseCode` presentes no `ItemWarehouseInfoCollection`,
não apenas os sufixados com `_TERCE`.

Isso é uma mudança no `sapExecutiveEstoqueService.js` — a ser feita com
validação do time antes de ir para produção.

---

## Integração Futura com Importações

O módulo de Importações (`/api/importacoes`) registra embarques com
`status: 'em_andamento' | 'concluida' | 'finalizada'`. O plano:

- `em_andamento` → criar `supply_inventory_source` com `status_fisico = 'em_transito'`
- Quando muda para `concluida` → `status_fisico = 'porto_seco'` (chegou no EADI)
- Quando desembaraçado → `status_fisico = 'em_estoque'` e atualiza `executive_estoque`

Isso fecha o loop: **Importações → supply_inventory_sources → executive_estoque**.
