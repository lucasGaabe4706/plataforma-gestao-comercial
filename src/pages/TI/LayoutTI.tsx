import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  Users,
  Package,
  Menu,
  ShieldCheck,
  MessageSquareWarning,
  Activity,
  Zap,
  BookOpen,
  Building2,
  BellRing,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

const menuItems = [
  { path: "/ti/usuarios",     icon: Users,                label: "Usuários" },
  { path: "/ti/organizacao",  icon: Building2,            label: "Organização" },
  { path: "/ti/autorizacoes", icon: ShieldCheck,          label: "Autorizações" },
  { path: "/ti/produtos",     icon: Package,              label: "Produtos" },
  { path: "/ti/notificacoes", icon: BellRing,              label: "Notificações" },
  { path: "/ti/sugestoes",    icon: MessageSquareWarning, label: "Sugestões" },
  { path: "/ti/sync-monitor", icon: Activity,             label: "Monitor Sync" },
  { path: "/ti/sync-panel",   icon: Zap,                  label: "Painel Sync" },
  { path: "/documentacao",    icon: BookOpen,             label: "Documentação" },
];

export function LayoutTI() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-40 h-screen border-r bg-card transition-all duration-300 ${
          sidebarOpen ? "w-64" : "w-20"
        }`}
      >
        <div className="flex h-full flex-col">
          {/* Topo da sidebar */}
          <div className="flex h-16 items-center justify-between border-b px-4">
            {sidebarOpen && (
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  TI & Suporte
                </span>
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
                      !sidebarOpen ? "justify-center px-2" : ""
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
}

export default LayoutTI;