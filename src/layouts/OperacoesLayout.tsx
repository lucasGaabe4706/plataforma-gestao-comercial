import { useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Package, Ship, Menu, Truck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/context/ThemeContext";

import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

const menuItems = [
  { path: "/operacoes/estoque", icon: Package, label: "Estoque" },
  { path: "/operacoes/importacoes", icon: Ship, label: "Importações" },
  { path: "/operacoes/logistica", icon: Truck, label: "Logística" },
  { path: "/operacoes/governanca-estoque", icon: ShieldCheck, label: "Governança" },
];

export function OperacoesLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    navigate("/auth");
  };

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
          <nav className="flex-1 space-y-1 p-4">
            {menuItems.map((item) => {
              const isActive = location.pathname === item.path;
              const Icon = item.icon;

              return (
                <Link key={item.path} to={item.path}>
                  <Button
                    variant={isActive ? "secondary" : "ghost"}
                    className={`w-full justify-start ${
                      !sidebarOpen && "justify-center px-2"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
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
        {/* Header GLOBAL */}
        <Header showUser />


        {/* Page Content */}
        <main className="flex-1 p-6">
          <Outlet />
        </main>

        <Footer />
      </div>
    </div>
  );
}

export default OperacoesLayout;
