import { Outlet } from "react-router";
import type { Route } from "./+types/layout";
import { SiteHeader } from "~/components/site-header";
import { cloudflareContext } from "~/lib/context.server";
import { listPublishedProjects } from "~/lib/data/projects.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";

/**
 * Settings, published projects and the origin are loaded once here; child
 * routes read them via usePublicLayoutData() (and meta via matches) instead
 * of querying D1 again.
 */
export async function loader({ context, request }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [settings, projects] = await Promise.all([
		getSettings(db),
		listPublishedProjects(db),
	]);
	return { settings, projects, origin: new URL(request.url).origin };
}

export default function PublicLayout({ loaderData }: Route.ComponentProps) {
	return (
		<div className="min-h-screen">
			<SiteHeader settings={loaderData.settings} projects={loaderData.projects} />
			<div className="mx-auto w-full max-w-2xl px-6 pb-20 pt-10 md:pt-16">
				<Outlet />
			</div>
		</div>
	);
}
