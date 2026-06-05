import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard, Kanban, TicketPlus, Package,
  Users, Wrench, BarChart3, Menu, ListChecks,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { apiFetch } from "@/lib/apiFetch";

const BASE_ITEMS = [
  { path: "/suporte/kanban",     label: "Tickets",     icon: Kanban },
  { path: "/suporte/novo",       label: "Novo ticket", icon: TicketPlus },
  { path: "/suporte/pecas",      label: "Spare Parts", icon: Package },
  { path: "/suporte/parceiros",  label: "Parceiros",   icon: Users },
  { path: "/suporte/recursos",   label: "Recursos",    icon: Wrench },
  { path: "/suporte/dashboard",   label: "Dashboard",   icon: LayoutDashboard },
  { path: "/suporte/relatorios", label: "Relatórios",  icon: BarChart3 },
];

const ITEM_ATIVIDADES = { path: "/suporte/gestao-atividades", label: "Atividades", icon: ListChecks };

type NivelSuporte = "basico" | "matriz" | "comum" | "staff" | null;

export default function LayoutSuporte() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [nivel, setNivel] = useState<NivelSuporte>(null);

  useEffect(() => {
    const { id_user, cargo } = (() => { try { return JSON.parse(localStorage.getItem("usuario") ?? "{}"); } catch { return {}; } })();
    if (["admin", "ti"].includes(cargo)) { setNivel("staff"); return; }
    if (!id_user) return;
    apiFetch(`/api/autorizacoes/usuarios/${id_user}/modulos`).then((d) => {
      const mod = d?.modules?.find((m: { module_key: string }) => m.module_key === "suporte");
      if (!mod?.allowed) return;
      if (mod.can_edit) setNivel("staff");
      else if (mod.can_approve) setNivel("comum");
      else if (mod.can_comment) setNivel("matriz");
      else setNivel("basico");
    });
  }, []);

  const menuItems = nivel === "staff"
    ? [...BASE_ITEMS, ITEM_ATIVIDADES]
    : nivel === "basico" || nivel === "matriz"
    ? [BASE_ITEMS[0]]
    : BASE_ITEMS;

  return (
    <div className="min-h-screen bg-background">
      <aside
        className={`fixed left-0 top-0 z-40 h-screen border-r bg-card transition-all duration-300 ${
          sidebarOpen ? "w-64" : "w-20"
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b px-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="ml-auto"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </div>

          <nav className="flex-1 space-y-1 p-4">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = ('exact' in item && (item as { exact?: boolean }).exact)
                ? location.pathname === item.path
                : location.pathname.startsWith(item.path);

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
}
