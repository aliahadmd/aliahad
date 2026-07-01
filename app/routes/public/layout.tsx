import { Outlet } from "react-router";
import { ThemeToggle } from "~/components/theme-toggle";

export default function PublicLayout() {
	return (
		<div className="mx-auto w-full max-w-2xl px-6 py-16 md:py-24">
			<div className="fixed right-4 top-4 md:right-6 md:top-6">
				<ThemeToggle />
			</div>
			<Outlet />
		</div>
	);
}
