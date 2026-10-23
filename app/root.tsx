import type { ReactNode } from "react";
import {
	isRouteErrorResponse,
	Link,
	Links,
	Meta,
	Outlet,
	Scripts,
	ScrollRestoration,
	useLocation,
} from "react-router";
import type { Route } from "./+types/root";
import { SITE_LOCALE } from "~/lib/site";
import { ThemeProvider, themeInitScript } from "~/lib/theme";
import "./app.css";

export function Layout({ children }: { children: ReactNode }) {
	const { pathname } = useLocation();
	return (
		// suppressHydrationWarning: themeInitScript may add .dark before hydration
		<html lang={SITE_LOCALE} suppressHydrationWarning>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
				{/* The body face: fetched with the HTML instead of after the CSS */}
				<link
					rel="preload"
					href="/fonts/source-serif-4/source-serif-4-latin-opsz-normal.woff2"
					as="font"
					type="font/woff2"
					crossOrigin="anonymous"
				/>
				<link
					rel="alternate"
					type="application/rss+xml"
					title="RSS feed"
					href="/feed.xml"
				/>
				{pathname.startsWith("/admin") && <meta name="robots" content="noindex" />}
				<script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
				<Meta />
				<Links />
			</head>
			<body className="bg-white font-serif text-neutral-900 dark:bg-neutral-950 dark:antialiased dark:text-neutral-100">
				<ThemeProvider>{children}</ThemeProvider>
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}

export default function App() {
	return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
	let heading = "Something went wrong";
	let detail = "An unexpected error occurred.";
	if (isRouteErrorResponse(error)) {
		heading = String(error.status);
		detail =
			error.status === 404 ? "This page doesn't exist." : error.statusText || detail;
	}
	return (
		<main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col items-start justify-center gap-3 px-6">
			<h1 className="text-2xl font-semibold">{heading}</h1>
			<p className="text-neutral-500 dark:text-neutral-400">{detail}</p>
			<Link
				to="/"
				className="text-sm font-medium text-neutral-900 underline underline-offset-4 dark:text-neutral-100"
			>
				Go home
			</Link>
		</main>
	);
}
