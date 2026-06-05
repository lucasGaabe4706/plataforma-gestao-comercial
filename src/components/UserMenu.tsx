import { useNavigate } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext"
 // 👈 Hook de tema
import userAvatar from "@/assets/user-avatar.png";

export const UserMenu = () => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme(); // 👈 Obtém tema atual e função de alternância

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Avatar className="h-10 w-10 border-2 border-primary cursor-pointer">
          <AvatarImage src={userAvatar} alt="Usuário" />
          <AvatarFallback>US</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={() => navigate("/propostas")}>
          Minhas propostas
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {/* 👇 Alternância de tema */}
        <DropdownMenuItem onClick={toggleTheme} className="flex items-center justify-between">
          <span>{theme === "dark" ? "Tema claro" : "Tema escuro"}</span>
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-yellow-400" />
          ) : (
            <Moon className="h-4 w-4 text-blue-400" />
          )}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={() => console.log("Logout")}>
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
