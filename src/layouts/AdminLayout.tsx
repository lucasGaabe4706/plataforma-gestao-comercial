import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
	FileCheck,
	Menu,
	HandCoins,
	Percent,
	BarChart3,
	Target,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

const menuItems = [
	{
		path: "/admin/dashboard-gerencial",
		icon: BarChart3,
		label: "Dashboard",
	},
	{ path: "/admin/aprovacoes", icon: FileCheck, label: "Aprovações" },
	{ path: "/admin/fidelidade", icon: HandCoins, label: "Fidelidade" },

	// PRICE ENGINE
	{ path: "/admin/pricing", icon: Percent, label: "Price Engine" },

	{ path: "/admin/metas", icon: Target, label: "Metas" },
];

export const AdminLayout = () => {
	const location = useLocation();
	const [sidebarOpen, setSidebarOpen] = useState(false);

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
							const isActive = location.pathname.startsWith(item.path);

							return (
								<Link key={item.path} to={item.path}>
									<Button
										variant={isActive ? "secondary" : "ghost"}
										className={`w-full justify-start ${
											!sidebarOpen ? "justify-center px-2" : ""
										}`}
									>
										<Icon className="h-5 w-5" />
										{sidebarOpen && (
											<span className="ml-3">{item.label}</span>
										)}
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
};

export default AdminLayout;