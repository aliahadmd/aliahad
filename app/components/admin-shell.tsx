import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { readStorage, writeStorage } from "~/lib/storage";
import { ThemeToggle } from "./theme-toggle";

const DESKTOP_QUERY = "(min-width: 768px)"; // Tailwind `md`
const COLLAPSED_KEY = "admin-sidebar-collapsed";
const SIDEBAR_ID = "admin-sidebar";

type IconProps = { className?: string };

function Icon({ className, children }: IconProps & { children: ReactNode }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.75"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className ?? "h-4 w-4"}
			aria-hidden="true"
		>
			{children}
		</svg>
	);
}

const PostsIcon = (props: IconProps) => (
	<Icon {...props}>
		<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
		<path d="M14 3v5h5M9 13h6M9 17h4" />
	</Icon>
);
const ProjectsIcon = (props: IconProps) => (
	<Icon {...props}>
		<rect x="3" y="3" width="7" height="7" rx="1.5" />
		<rect x="14" y="3" width="7" height="7" rx="1.5" />
		<rect x="3" y="14" width="7" height="7" rx="1.5" />
		<rect x="14" y="14" width="7" height="7" rx="1.5" />
	</Icon>
);
const AboutIcon = (props: IconProps) => (
	<Icon {...props}>
		<circle cx="12" cy="8" r="4" />
		<path d="M4 21a8 8 0 0 1 16 0" />
	</Icon>
);
const InquiriesIcon = (props: IconProps) => (
	<Icon {...props}>
		<rect x="3" y="5" width="18" height="14" rx="2" />
		<path d="m3 7 9 6 9-6" />
	</Icon>
);
const SettingsIcon = (props: IconProps) => (
	<Icon {...props}>
		<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
		<circle cx="16" cy="6" r="2" />
		<circle cx="10" cy="12" r="2" />
		<circle cx="18" cy="18" r="2" />
	</Icon>
);
const SidebarIcon = (props: IconProps) => (
	<Icon {...props}>
		<rect x="3" y="4" width="18" height="16" rx="2" />
		<path d="M9 4v16" />
	</Icon>
);
const MenuIcon = (props: IconProps) => (
	<Icon {...props}>
		<path d="M4 7h16M4 12h16M4 17h16" />
	</Icon>
);
const CloseIcon = (props: IconProps) => (
	<Icon {...props}>
		<path d="M6 6l12 12M18 6 6 18" />
	</Icon>
);
const ExternalIcon = (props: IconProps) => (
	<Icon {...props}>
		<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
	</Icon>
);
const LogoutIcon = (props: IconProps) => (
	<Icon {...props}>
		<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />
	</Icon>
);

const NAV_ITEMS = [
	// Posts lives at /admin but also owns /admin/posts/new and …/:id/edit
	{ to: "/admin", label: "Posts", Icon: PostsIcon, also: "/admin/posts" },
	{ to: "/admin/projects", label: "Projects", Icon: ProjectsIcon },
	{ to: "/admin/inquiries", label: "Inquiries", Icon: InquiriesIcon, badge: "inquiries" as const },
	{ to: "/admin/about", label: "About", Icon: AboutIcon },
	{ to: "/admin/settings", label: "Settings", Icon: SettingsIcon },
];

function isSectionActive(pathname: string, to: string, also?: string): boolean {
	const within = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
	if (to === "/admin") return pathname === "/admin" || (also ? within(also) : false);
	return within(to);
}

const rowClass =
	"flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors";
const idleRowClass =
	"text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-neutral-100";
const iconButtonClass =
	"rounded-md p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-neutral-100";

function subscribeToMedia(onChange: () => void) {
	const media = window.matchMedia(DESKTOP_QUERY);
	media.addEventListener("change", onChange);
	return () => media.removeEventListener("change", onChange);
}

function subscribeToStorage(onChange: () => void) {
	window.addEventListener("storage", onChange);
	return () => window.removeEventListener("storage", onChange);
}

/**
 * Admin chrome: a left sidebar that is
 * - desktop (md+): docked, collapsible; the choice is remembered per browser
 * - mobile: an off-canvas drawer opened from the top bar, closed by the X,
 *   the backdrop, Escape, or any navigation
 * Layout is CSS-driven so SSR renders correctly before hydration; JS only
 * tracks state and marks the hidden sidebar `inert` (no tabbing into it).
 */
export function AdminShell({
	onLogout,
	newInquiries,
	children,
}: {
	onLogout: () => void;
	/** Unhandled inquiries, shown as a count next to Inquiries */
	newInquiries: number;
	children: ReactNode;
}) {
	const { pathname } = useLocation();
	// Server snapshot assumes desktop; the real value arrives after hydration
	const isDesktop = useSyncExternalStore(
		subscribeToMedia,
		() => window.matchMedia(DESKTOP_QUERY).matches,
		() => true,
	);

	const storedCollapsed = useSyncExternalStore(
		subscribeToStorage,
		() => readStorage(COLLAPSED_KEY) === "1",
		() => false,
	);
	const [collapsedNow, setCollapsedNow] = useState<boolean | null>(null);
	const collapsed = collapsedNow ?? storedCollapsed;

	// The drawer belongs to the page it was opened on, so navigating closes it
	const [openOn, setOpenOn] = useState<string | null>(null);
	const mobileOpen = openOn === pathname;

	const sidebarVisible = isDesktop ? !collapsed : mobileOpen;
	const drawerOpen = !isDesktop && mobileOpen;

	function setCollapsed(next: boolean) {
		setCollapsedNow(next);
		writeStorage(COLLAPSED_KEY, next ? "1" : "0");
	}

	function showSidebar() {
		if (isDesktop) setCollapsed(false);
		else setOpenOn(pathname);
	}

	function hideSidebar() {
		if (isDesktop) setCollapsed(true);
		else setOpenOn(null);
	}

	// Mobile drawer: Escape closes it and the page behind must not scroll
	useEffect(() => {
		if (!drawerOpen) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpenOn(null);
		};
		document.addEventListener("keydown", onKey);
		document.body.style.overflow = "hidden";
		return () => {
			document.removeEventListener("keydown", onKey);
			document.body.style.overflow = "";
		};
	}, [drawerOpen]);

	return (
		<div className="min-h-screen">
			{drawerOpen && (
				<div
					aria-hidden="true"
					onClick={() => setOpenOn(null)}
					className="fixed inset-0 z-40 bg-neutral-950/40 backdrop-blur-[1px] md:hidden"
				/>
			)}

			<aside
				id={SIDEBAR_ID}
				aria-label="Admin"
				inert={!sidebarVisible}
				className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-neutral-100 bg-white transition-transform duration-200 ease-out motion-reduce:transition-none dark:border-neutral-800 dark:bg-neutral-950 ${
					mobileOpen ? "translate-x-0" : "-translate-x-full"
				} ${collapsed ? "md:-translate-x-full" : "md:translate-x-0"}`}
			>
				<div className="flex h-14 items-center justify-between px-4">
					<span className="text-sm font-bold">Admin</span>
					<button
						type="button"
						onClick={hideSidebar}
						aria-label="Hide sidebar"
						aria-controls={SIDEBAR_ID}
						title="Hide sidebar"
						className={iconButtonClass}
					>
						<CloseIcon className="h-4 w-4 md:hidden" />
						<SidebarIcon className="hidden h-4 w-4 md:block" />
					</button>
				</div>

				<nav className="flex flex-1 flex-col gap-0.5 px-3 py-2">
					{NAV_ITEMS.map(({ to, label, Icon: NavIcon, also, badge }) => {
						const active = isSectionActive(pathname, to, also);
						return (
							<Link
								key={to}
								to={to}
								aria-current={active ? "page" : undefined}
								className={`${rowClass} ${
									active
										? "bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
										: idleRowClass
								}`}
							>
								<NavIcon />
								{label}
								{badge === "inquiries" && newInquiries > 0 && (
									<span className="ml-auto rounded-full bg-orange-500 px-1.5 py-px text-[11px] font-semibold leading-4 text-white">
										<span className="sr-only">, </span>
										{newInquiries}
										<span className="sr-only"> new</span>
									</span>
								)}
							</Link>
						);
					})}
				</nav>

				<div className="flex flex-col gap-0.5 border-t border-neutral-100 px-3 py-3 dark:border-neutral-800">
					<a href="/" target="_blank" rel="noreferrer" className={`${rowClass} ${idleRowClass}`}>
						<ExternalIcon />
						View site
					</a>
					<button type="button" onClick={onLogout} className={`${rowClass} ${idleRowClass}`}>
						<LogoutIcon />
						Log out
					</button>
					<div className="mt-1 flex items-center justify-between px-3 text-xs text-neutral-400">
						Theme
						<ThemeToggle />
					</div>
				</div>
			</aside>

			<div
				className={`transition-[padding] duration-200 ease-out motion-reduce:transition-none ${
					collapsed ? "" : "md:pl-60"
				}`}
			>
				<header
					className={`sticky top-0 z-30 flex h-14 items-center border-b border-neutral-100 bg-white/80 px-4 backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-950/80 ${
						collapsed ? "" : "md:hidden"
					}`}
				>
					<button
						type="button"
						onClick={showSidebar}
						aria-label="Show sidebar"
						aria-controls={SIDEBAR_ID}
						aria-expanded={sidebarVisible}
						title="Show sidebar"
						className={`-ml-2 ${iconButtonClass}`}
					>
						{/* Hamburger opens the drawer on phones; the panel glyph re-docks on desktop */}
						<MenuIcon className="h-4 w-4 md:hidden" />
						<SidebarIcon className="hidden h-4 w-4 md:block" />
					</button>
					<span className="ml-2 text-sm font-bold">Admin</span>
				</header>

				<div className="mx-auto w-full max-w-3xl px-6 py-8 md:py-10">{children}</div>
			</div>
		</div>
	);
}
