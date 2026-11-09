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
			<div className="mx-auto w-full max-w-5xl px-6 pb-20 md:grid md:grid-cols-[11rem_minmax(0,42rem)] md:justify-center md:gap-14 md:pt-16 lg:gap-20">
				<SiteHeader settings={loaderData.settings} />
				<div className="min-w-0 pt-8 md:pt-0">
					<Outlet />
				</div>
			</div>
		</div>
	);
}
