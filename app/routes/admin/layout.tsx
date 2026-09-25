import { NavLink, Outlet, redirect, useNavigate } from "react-router";
import type { Route } from "./+types/layout";
import { ThemeToggle } from "~/components/theme-toggle";
import { apiRequest } from "~/lib/api-client";
import { cloudflareContext } from "~/lib/context.server";
import { isAuthenticated } from "~/lib/session.server";

export const middleware: Route.MiddlewareFunction[] = [
	async ({ request, context }) => {
		const { env } = context.get(cloudflareContext);
		if (!(await isAuthenticated(request, env))) {
			throw redirect("/admin/login");
		}
	},
];

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
	`text-sm transition-colors ${
		isActive
			? "font-semibold text-neutral-900 dark:text-neutral-100"
			: "text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
	}`;

const headerActionClass =
	"text-sm text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100";

export default function AdminLayout() {
	const navigate = useNavigate();

	async function logout() {
		const result = await apiRequest("/api/auth/logout", { method: "POST" });
		if (!result.ok) {
			// The session is still live server-side; don't pretend otherwise
			window.alert(`Log out failed: ${result.error}`);
			return;
		}
		navigate("/admin/login", { replace: true });
	}

	return (
		<div className="mx-auto w-full max-w-3xl px-6 py-10">
			<header className="flex items-center justify-between border-b border-neutral-100 pb-5 dark:border-neutral-800">
				<nav className="flex items-center gap-5">
					<NavLink to="/admin" end className={navLinkClass}>
						Posts
					</NavLink>
					<NavLink to="/admin/projects" className={navLinkClass}>
						Projects
					</NavLink>
					<NavLink to="/admin/about" className={navLinkClass}>
						About
					</NavLink>
					<NavLink to="/admin/settings" className={navLinkClass}>
						Settings
					</NavLink>
				</nav>
				<div className="flex items-center gap-3">
					<a href="/" target="_blank" rel="noreferrer" className={headerActionClass}>
						View site ↗
					</a>
					<button type="button" onClick={logout} className={headerActionClass}>
						Log out
					</button>
					<ThemeToggle />
				</div>
			</header>
			<div className="py-8">
				<Outlet />
			</div>
		</div>
	);
}
