-- Custos, condições de pagamento e lead time saem de supply_product_configs
-- e vão para a PO — pois cada pedido pode ter valores diferentes.

-- Condições de pagamento no cabeçalho da PO
ALTER TABLE supply_purchase_plans
  ADD COLUMN percentual_pagamento_entrada      DECIMAL(5,2)  NOT NULL DEFAULT 30.00 AFTER observacao,
  ADD COLUMN percentual_pagamento_saldo        DECIMAL(5,2)  NOT NULL DEFAULT 70.00 AFTER percentual_pagamento_entrada,
  ADD COLUMN prazo_pagamento_entrada_dias      INT           NOT NULL DEFAULT 30    AFTER percentual_pagamento_saldo,
  ADD COLUMN prazo_pagamento_saldo_dias        INT           NOT NULL DEFAULT 150   AFTER prazo_pagamento_entrada_dias,
  ADD COLUMN prazo_pagamento_nacionalizacao_dias INT         NOT NULL DEFAULT 90    AFTER prazo_pagamento_saldo_dias;

-- Custos individuais por item da PO
ALTER TABLE supply_purchase_plan_items
  ADD COLUMN custo_frete_usd          DECIMAL(15,4) NOT NULL DEFAULT 0 AFTER custo_unitario_usd,
  ADD COLUMN custo_nacionalizacao_usd DECIMAL(15,4) NOT NULL DEFAULT 0 AFTER custo_frete_usd,
  ADD COLUMN taxa_cambio              DECIMAL(10,4) NOT NULL DEFAULT 5.50 AFTER custo_nacionalizacao_usd;
