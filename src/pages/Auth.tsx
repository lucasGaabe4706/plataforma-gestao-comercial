import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { useProposal } from "@/context/ProposalContext";
import apiFetch from "@/lib/apiFetch";

// Validation schema
const authSchema = z.object({
  email: z.string().email({ message: "Email inválido" }).max(255),
  password: z
    .string()
    .min(6, { message: "Senha deve ter no mínimo 6 caracteres" })
    .max(100),
});

const Auth = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { setUsuario } = useProposal();

  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const redirecionarAposLogin = () => {
    navigate("/hubos");
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      authSchema.parse({ email, password });
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({
          title: "Erro de validação",
          description: error.errors[0].message,
          variant: "destructive",
        });
        return;
      }
    }

    setLoading(true);

    try {
      if (isLogin) {
        // 🔥 login via apiFetch
        const result = await apiFetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            senha: password,
          }),
        });

        if (!result.success) {
          toast({
            title: "Erro ao fazer login",
            description: result.message || "Falha na autenticação",
            variant: "destructive",
          });
          return;
        }

        toast({
          title: `Bem-vindo, ${result.user.nome}!`,
          description: `Acesso: ${result.user.cargo.toUpperCase()}`,
        });

        // 🔥 salva no storage
        localStorage.setItem("usuario", JSON.stringify(result.user));
        localStorage.setItem("token", result.token);

        // 🔥 atualiza contexto global
        setUsuario(result.user);

        // 🔥 novo destino padrão
        redirecionarAposLogin();
      } else {
        toast({
          title: "Criação de conta desativada",
          description: "Entre em contato com o administrador.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Erro de conexão",
        description: "Não foi possível conectar ao servidor.",
        variant: "destructive",
      });
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-accent/20 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">
            {isLogin ? "Login" : "Criar conta"}
          </CardTitle>
          <CardDescription className="text-center">
            {isLogin
              ? "Entre com seu email e senha"
              : "Crie sua conta para começar"}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {import.meta.env.VITE_USE_MOCK === "true" && (
            <div className="mb-4 rounded-md border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/40 px-4 py-3 text-sm text-blue-700 dark:text-blue-300">
              <p className="font-semibold mb-1">Acesso demo</p>
              <p>Email: <span className="font-mono">admin@demo.com</span></p>
              <p>Senha: <span className="font-mono">demo123</span></p>
              <p className="mt-1 text-xs text-blue-500">Qualquer email/senha funciona neste modo.</p>
            </div>
          )}
          <form onSubmit={handleAuth} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="seu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Aguarde...
                </>
              ) : isLogin ? (
                "Entrar"
              ) : (
                "Criar conta"
              )}
            </Button>
          </form>

          <div className="mt-4 text-center text-sm">
            <button
              type="button"
              onClick={() => setIsLogin(!isLogin)}
              className="text-primary hover:underline"
              disabled={loading}
            >
              {isLogin
                ? "Não tem uma conta? Cadastre-se"
                : "Já tem uma conta? Faça login"}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Auth;