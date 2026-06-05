import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Settings,
  ShoppingCart, Wallet, Menu, Package2, Target, PackageSearch, Warehouse, TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import apiFetch from "@/lib/apiFetch";

// Todos os itens com o role mínimo necessário para vê-los
// dashboard: sempre visível (qualquer allowed)
// role: undefined = dashboard apenas
const ALL_MENU_ITEMS = [
  { path: "/supply/dashboard",    icon: LayoutDashboard, label: "Dashboard",    roles: [] },
  { path: "/supply/vendas",       icon: Target,          label: "Vendas",       roles: ["vendas"] },
  { path: "/supply/estoque",      icon: Warehouse,       label: "Estoque",      roles: ["vendas","comex"] },
  { path: "/supply/necessidades", icon: PackageSearch,   label: "Necessidades", roles: ["comex"] },
  { path: "/supply/parametros",   icon: Settings,        label: "Parâmetros",   roles: ["comex"] },
  { path: "/supply/financeiro",   icon: Wallet,          label: "Financeiro",   roles: ["financeiro"] },
  { path: "/supply/comite",       icon: TrendingUp,      label: "Comitê",       roles: ["comite"] },
];

export function SupplyLayout() {
  const location  = useLocation();
  const navigate  = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [acesso, setAcesso] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    apiFetch("/api/supply/acesso")
      .then((data) => {
        setAcesso(data);
        // Sem nenhum acesso → volta para o hub
        const temQualquer = Object.values(data).some(Boolean);
        if (!temQualquer) navigate("/", { replace: true });
      })
      .catch(() => navigate("/", { replace: true }));
  }, []);

  // Enquanto carrega, mostra tudo (evita flash)
  const perms = acesso ?? { vendas: true, comex: true, financeiro: true, comite: true };

  const menuItems = ALL_MENU_ITEMS.filter(item => {
    if (item.roles.length === 0) return true; // dashboard sempre
    return item.roles.some(r => perms[r]);
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-40 h-screen transition-all duration-300 border-r bg-card ${
          sidebarOpen ? "w-64" : "w-20"
        }`}
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="flex h-16 items-center justify-between border-b px-4">
            {sidebarOpen && (
              <div className="flex items-center gap-2">
                <Package2 className="h-5 w-5 text-primary" />
                <span className="font-semibold text-sm">Supply Chain</span>
              </div>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="ml-auto"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>

          {/* Menu */}
          <nav className="flex-1 space-y-1 p-3">
            {menuItems.map((item) => {
              const isActive = location.pathname.startsWith(item.path);
              const Icon = item.icon;
              return (
                <Link key={item.path} to={item.path}>
                  <Button
                    variant={isActive ? "secondary" : "ghost"}
                    className={`w-full justify-start ${!sidebarOpen && "justify-center px-2"}`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    {sidebarOpen && <span className="ml-3">{item.label}</span>}
                  </Button>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <div
        className={`transition-all duration-300 flex flex-col min-h-screen ${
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
}

export default SupplyLayout;
