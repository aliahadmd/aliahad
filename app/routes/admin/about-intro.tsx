import { Link } from "react-router";
import type { Route } from "./+types/about-intro";
import { AboutIntroForm } from "~/components/about-intro-form";
import { cloudflareContext } from "~/lib/context.server";
import { getAboutText } from "~/lib/data/about.server";
import { getDb } from "~/lib/db.server";
import { parseStoredContent } from "~/lib/editor/format";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const about = await getAboutText(getDb(env));
	return {
		published: parseStoredContent(about.aboutJson),
		draft: parseStoredContent(about.draftJson),
		draftSavedAt: about.draftSavedAt?.getTime() ?? null,
		publishedAt: about.publishedAt?.getTime() ?? null,
	};
}

export function meta() {
	return [{ title: "About intro — Admin" }];
}

export default function AboutIntro({ loaderData }: Route.ComponentProps) {
	return (
		<main>
			<Link
				to="/admin/about"
				className="text-sm text-neutral-400 transition-colors hover:text-neutral-900 dark:text-neutral-500 dark:hover:text-neutral-100"
			>
				← About page
			</Link>
			<h1 className="mt-4 text-3xl font-semibold italic text-neutral-900 md:text-4xl dark:text-neutral-100">
				About intro
			</h1>
			<p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
				The text at the top of /about. Changes stay a private draft until you publish them.
			</p>
			<div className="mt-6">
				<AboutIntroForm {...loaderData} />
			</div>
		</main>
	);
}
