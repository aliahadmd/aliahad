import { SITE_LOCALE } from "./site";

const dateFormat = new Intl.DateTimeFormat(SITE_LOCALE, {
	month: "short",
	day: "numeric",
	year: "numeric",
	// Workers render in UTC; pin the same zone client-side or dates near
	// midnight flip after hydration.
	timeZone: "UTC",
});

export function formatDate(date: Date): string {
	return dateFormat.format(date);
}
