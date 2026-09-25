import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import type { Project, Settings } from "../../database/schema";
import { ArrowUpRightIcon, SocialLinks } from "./social-icons";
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

export function SiteHeader({
	settings,
	projects,
}: {
	settings: Settings;
	projects: Project[];
}) {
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

	const section = pathname.startsWith("/writing")
		? { label: "Writing", href: "/writing" }
		: pathname.startsWith("/about")
			? { label: "About", href: "/about" }
			: null;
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
						<Link to="/about" className={menuLinkClass}>
							About
						</Link>
						<Link to="/writing" className={menuLinkClass}>
							Writing
						</Link>
					</nav>

					{projects.length > 0 && (
						<div className="mt-14">
							<p className="text-sm text-neutral-400 dark:text-neutral-500">Projects</p>
							<ul className="mt-5 flex flex-col items-start gap-4">
								{projects.map((project) => (
									<li key={project.id}>
										{project.url ? (
											<a
												href={project.url}
												target="_blank"
												rel="noreferrer"
												className="inline-flex items-center gap-1.5 text-lg font-semibold text-neutral-900 transition-colors hover:text-neutral-500 dark:text-neutral-100 dark:hover:text-neutral-400"
											>
												{project.name}
												<ArrowUpRightIcon className="h-3.5 w-3.5 text-neutral-400" />
											</a>
										) : (
											<span className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
												{project.name}
											</span>
										)}
									</li>
								))}
							</ul>
						</div>
					)}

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
