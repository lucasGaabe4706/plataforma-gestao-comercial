import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  Briefcase, FileText, Trophy, BarChart3, FileCheck,
  HandCoins, Percent, Target, Users, Menu, Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { apiFetch } from "@/lib/apiFetch";

const BASE_ITEMS = [
  { path: "/comercial/propostas",     icon: Briefcase, label: "Propostas" },
  { path: "/comercial/orcamentos",    icon: FileText,  label: "Orçamentos" },
  { path: "/comercial/area-vendedor", icon: Users,     label: "Área do Vendedor" },
  { path: "/comercial/ranking",       icon: Trophy,    label: "Ranking de Vendas" },
];

const GESTAO_ITEMS = [
  { path: "/comercial/gestao/dashboard",  icon: BarChart3, label: "Dashboard" },
  { path: "/comercial/gestao/aprovacoes", icon: FileCheck, label: "Aprovações" },
  { path: "/comercial/gestao/fidelidade", icon: HandCoins, label: "Fidelidade" },
  { path: "/comercial/gestao/pricing",    icon: Percent,   label: "Price Engine" },
  { path: "/comercial/gestao/metas",      icon: Target,    label: "Metas" },
  { path: "/comercial/gestao/lixeira",   icon: Trash2,    label: "Lixeira" },
];

export const ComercialLayout = () => {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isGestaoStaff, setIsGestaoStaff] = useState(false);

  useEffect(() => {
    const usuario = JSON.parse(localStorage.getItem("usuario") ?? "{}");
    if (!usuario?.id_user) return;
    apiFetch(`/api/autorizacoes/usuarios/${usuario.id_user}/modulos`).then((d) => {
      const mod = d?.modules?.find((m: { module_key: string; can_edit: boolean }) => m.module_key === "comercial");
      setIsGestaoStaff(!!mod?.can_edit);
    });
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <aside
        className={`fixed left-0 top-0 z-40 h-screen border-r bg-card transition-all duration-300 ${
          sidebarOpen ? "w-64" : "w-20"
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center border-b px-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="ml-auto"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto p-4">
            {BASE_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname.startsWith(item.path);
              return (
                <Link key={item.path} to={item.path}>
                  <Button
                    variant={isActive ? "secondary" : "ghost"}
                    className={`w-full justify-start ${!sidebarOpen ? "justify-center px-2" : ""}`}
                  >
                    <Icon className="h-5 w-5" />
                    {sidebarOpen && <span className="ml-3">{item.label}</span>}
                  </Button>
                </Link>
              );
            })}

            {isGestaoStaff && (
              <>
                <div className={`${sidebarOpen ? "pt-4 pb-1" : "my-2 border-t"}`}>
                  {sidebarOpen && (
                    <p className="px-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Gestão Comercial
                    </p>
                  )}
                </div>
                {GESTAO_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname.startsWith(item.path);
                  return (
                    <Link key={item.path} to={item.path}>
                      <Button
                        variant={isActive ? "secondary" : "ghost"}
                        className={`w-full justify-start ${!sidebarOpen ? "justify-center px-2" : ""}`}
                      >
                        <Icon className="h-5 w-5" />
                        {sidebarOpen && <span className="ml-3">{item.label}</span>}
                      </Button>
                    </Link>
                  );
                })}
              </>
            )}
          </nav>
        </div>
      </aside>

      <div
        className={`flex min-h-screen flex-col transition-all duration-300 ${
          sidebarOpen ? "ml-64" : "ml-20"
        }`}
      >
        <Header showUser />
        <main className="flex-1 p-6">
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  );
};

export default ComercialLayout;
