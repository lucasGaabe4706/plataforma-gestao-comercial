import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProposal } from "@/context/ProposalContext";
import { useTheme } from "@/context/ThemeContext";
const teisonLogo = "/assets/lscompany-logo.svg";
const teisonLogoBranco = "/assets/lscompany-logo-white.svg";

import { Header } from "@/components/Header";

console.log(import.meta.env.VITE_API_URL);

const Home = () => {
  const navigate = useNavigate();
  const { setSearchQuery } = useProposal();
  const [localSearch, setLocalSearch] = useState("");
  const { theme } = useTheme();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (localSearch.trim()) {
      setSearchQuery(localSearch);
      navigate("/comercial/propostas/produtos");
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-background transition-colors duration-500">
      {/* 🔹 Header com sol/lua + avatar */}
      {/* 🔹 Conteúdo central */}
      <main className="flex-1 flex flex-col items-center justify-center px-4">
        <div className="w-full max-w-2xl text-center flex flex-col items-center space-y-3">
          {/* 🔹 LOGO CENTRAL — INTACTO */}
          {theme && (
            <img
              key={theme}
              src={theme === "dark" ? teisonLogoBranco : teisonLogo}
              alt="LS Company"
              className="h-full w-80 object-contain transition-opacity duration-500"
            />
          )}

          <form
            onSubmit={handleSearch}
            className="w-full max-w-lg space-y-4 mt-2"
          >
            <div className="relative">
              <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Buscar produtos..."
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                className="h-14 rounded-full border-2 pl-12 text-lg shadow-md transition-all focus:border-primary focus:shadow-lg"
              />
            </div>

            <Button
              type="submit"
              size="lg"
              className="h-12 w-full rounded-full text-base font-medium shadow-md hover-scale md:w-auto md:px-12"
            >
              Buscar Produtos
            </Button>
          </form>

          <p className="text-sm text-muted-foreground mt-2">
            O Processo de Vendas em um só lugar
          </p>
        </div>
      </main>

    </div>
  );
};

export default Home;
