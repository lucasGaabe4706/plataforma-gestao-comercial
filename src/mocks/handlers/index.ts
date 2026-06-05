import { authHandlers } from "./auth";
import { produtosHandlers } from "./produtos";
import { propostasHandlers } from "./propostas";
import { adminHandlers } from "./admin";
import { executivoHandlers } from "./executivo";
import { suporteHandlers } from "./suporte";
import { sucessoHandlers } from "./sucesso";
import { supplyHandlers } from "./supply";
import { operacoesHandlers } from "./operacoes";
import { miscHandlers } from "./misc";

export const handlers = [
  ...authHandlers,
  ...produtosHandlers,
  ...propostasHandlers,
  ...adminHandlers,
  ...executivoHandlers,
  ...suporteHandlers,
  ...sucessoHandlers,
  ...supplyHandlers,
  ...operacoesHandlers,
  ...miscHandlers,
];
