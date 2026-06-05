export type Cargo =
  | "vendedor"
  | "gestor"
  | "admin"
  | "ti"
  | "operacoes"
  | "backoffice"
  | "adm_empreendimentos";

export interface Usuario {
  id_user: number;
  nome: string;
  email: string;
  cargo: string; // VARCHAR slug — mantido por compatibilidade
  id_cargo: number | null;
  cargo_nome: string | null;
  setor_nome: string | null;
  ativo: boolean;
  foto: string | null;
  sap_slp_code: number | null;
  sap_slp_name: string | null;
}
