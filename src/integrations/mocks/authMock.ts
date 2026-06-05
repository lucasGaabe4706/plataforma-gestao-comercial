import { mockUsers, User } from "./usersMock";

export const mockAuth = {
  async login(email: string, senha: string): Promise<{ user?: User; error?: string }> {
    const user = mockUsers.find((u) => u.email === email && u.senha === senha && u.ativo);
    if (!user) return { error: "Credenciais inválidas" };
    return { user };
  },

  async logout(): Promise<void> {
    console.log("Usuário deslogado (mock)");
  },
};
