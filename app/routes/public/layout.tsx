import { Outlet } from "react-router";
import type { Route } from "./+types/layout";
import { SiteHeader } from "~/components/site-header";
import { cloudflareContext } from "~/lib/context.server";
import { listPublishedProjects } from "~/lib/data/projects.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [settings, projects] = await Promise.all([
		getSettings(db),
		listPublishedProjects(db),
	]);
	return { settings, projects };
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
