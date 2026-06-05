export interface User {
  id_user: number;
  nome: string;
  email: string;
  senha: string;
  cargo: "vendedor";
  foto: string;
  ativo: boolean;
}

export const mockUsers: User[] = [
  {
    id_user: 1,
    nome: "Demo Vendedor",
    email: "vendedor@demo.com",
    senha: "123456",
    cargo: "vendedor",
    foto: "../../assets/users/avatar-demo.png",
    ativo: true,
  },
];
