import { useRouteLoaderData } from "react-router";
import type { loader } from "~/routes/public/layout";

/**
 * The public layout loads settings, published projects and the origin once;
 * child routes read them from here instead of querying D1 again. Kept out of
 * the route module so client code never imports its server-only loader.
 */
const PUBLIC_LAYOUT_ID = "routes/public/layout";

export type PublicLayoutData = Awaited<ReturnType<typeof loader>>;

export function usePublicLayoutData(): PublicLayoutData {
	const data = useRouteLoaderData<typeof loader>(PUBLIC_LAYOUT_ID);
	if (!data) {
		throw new Error("usePublicLayoutData must be used under the public layout");
	}
	return data;
}

/** Layout data inside a child route's meta function (absent when the layout errored). */
export function findPublicLayoutData(
	matches: ReadonlyArray<{ id: string; loaderData?: unknown } | undefined>,
): PublicLayoutData | undefined {
	return matches.find((match) => match?.id === PUBLIC_LAYOUT_ID)?.loaderData as
		| PublicLayoutData
		| undefined;
}
