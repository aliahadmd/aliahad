import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import type { SiteSettings } from "../../database/schema";
import { PROJECT_GROUPS } from "~/lib/labels";
import { SocialLinks } from "./social-icons";
import { ThemeToggle } from "./theme-toggle";

function MenuIcon() {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			className="h-4.5 w-4.5"
			aria-hidden="true"
		>
			<path d="M4 7h16M4 12h16M4 17h16" />
		</svg>
	);
}

function CloseIcon() {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			className="h-4.5 w-4.5"
			aria-hidden="true"
		>
			<path d="M6 6l12 12M18 6L6 18" />
		</svg>
	);
}

const iconButtonClass =
	"-ml-1.5 rounded-md p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-neutral-100";

const breadcrumbLinkClass =
	"truncate text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100";

const menuLinkClass =
	"text-xl font-semibold text-neutral-900 transition-colors hover:text-neutral-500 dark:text-neutral-100 dark:hover:text-neutral-400";

/** Top-level public sections: menu entries and the breadcrumb's second level. */
const SECTIONS: { label: string; href: string }[] = [
	{ label: "About", href: "/about" },
	{ label: "Writing", href: "/writing" },
	...PROJECT_GROUPS.map(({ label, path }) => ({ label, href: path })),
	{ label: "Contact", href: "/contact" },
];

export function SiteHeader({ settings }: { settings: SiteSettings }) {
	const { pathname } = useLocation();
	// The menu belongs to the page it was opened on, so any navigation closes it
	const [openOn, setOpenOn] = useState<string | null>(null);
	const open = openOn === pathname;
	const setOpen = (next: boolean) => setOpenOn(next ? pathname : null);

	// Escape closes; lock body scroll while the menu is open
	useEffect(() => {
		if (!open) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpenOn(null);
		};
		document.addEventListener("keydown", onKey);
		document.body.style.overflow = "hidden";
		return () => {
			document.removeEventListener("keydown", onKey);
			document.body.style.overflow = "";
		};
	}, [open]);

	const section =
		SECTIONS.find(({ href }) => pathname === href || pathname.startsWith(`${href}/`)) ?? null;
	const name = settings.displayName || "Home";

	return (
		<>
			<header className="sticky top-0 z-40 bg-white/80 backdrop-blur-sm dark:bg-neutral-950/80">
				<div className="flex h-12 items-center justify-between px-4 md:px-6">
					<div className="flex min-w-0 items-center gap-3">
						<button
							type="button"
							onClick={() => setOpen(true)}
							aria-label="Open menu"
							aria-expanded={open}
							className={iconButtonClass}
						>
							<MenuIcon />
						</button>
						{pathname !== "/" && (
							<nav className="flex min-w-0 items-center gap-2 text-sm text-neutral-400">
								<Link to="/" className={breadcrumbLinkClass}>
									{name}
								</Link>
								{section && (
									<>
										<span aria-hidden="true">/</span>
										{pathname === section.href ? (
											<span className="truncate">{section.label}</span>
										) : (
											<Link to={section.href} className={breadcrumbLinkClass}>
												{section.label}
											</Link>
										)}
									</>
								)}
							</nav>
						)}
					</div>
					<ThemeToggle />
				</div>
			</header>

			{open && (
				<div
					role="dialog"
					aria-modal="true"
					aria-label="Site menu"
					className="fixed inset-0 z-50 overflow-y-auto bg-white px-4 py-1.5 dark:bg-neutral-950 md:px-6"
				>
					<div className="flex h-9 items-center">
						<button
							type="button"
							onClick={() => setOpen(false)}
							aria-label="Close menu"
							autoFocus
							className={iconButtonClass}
						>
							<CloseIcon />
						</button>
					</div>

					<nav className="mt-10 flex flex-col items-start gap-6">
						<Link to="/" className={menuLinkClass}>
							Home
						</Link>
						{SECTIONS.map(({ label, href }) => (
							<Link key={href} to={href} className={menuLinkClass}>
								{label}
							</Link>
						))}
					</nav>

					<div className="mt-14 pb-10">
						<SocialLinks
							xUrl={settings.xUrl}
							youtubeUrl={settings.youtubeUrl}
							githubUrl={settings.githubUrl}
							whatsappUrl={settings.whatsappUrl}
							facebookUrl={settings.facebookUrl}
							email={settings.email}
						/>
					</div>
				</div>
			)}
		</>
	);
}
