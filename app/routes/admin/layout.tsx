import { Outlet, redirect, useNavigate } from "react-router";
import type { Route } from "./+types/layout";
import { AdminShell } from "~/components/admin-shell";
import { apiRequest } from "~/lib/api-client";
import { cloudflareContext } from "~/lib/context.server";
import { countNewInquiries } from "~/lib/data/inquiries.server";
import { getDb } from "~/lib/db.server";
import { isAuthenticated } from "~/lib/session.server";

export const middleware: Route.MiddlewareFunction[] = [
	async ({ request, context }) => {
		const { env } = context.get(cloudflareContext);
		if (!(await isAuthenticated(request, env))) {
			throw redirect("/admin/login");
		}
	},
];

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	return { newInquiries: await countNewInquiries(getDb(env)) };
}

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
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
		<AdminShell onLogout={logout} newInquiries={loaderData.newInquiries}>
			<Outlet />
		</AdminShell>
	);
}
