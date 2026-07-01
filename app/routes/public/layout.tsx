import { Outlet } from "react-router";

export default function PublicLayout() {
	return (
		<div className="mx-auto w-full max-w-2xl px-6 py-16 md:py-24">
			<Outlet />
		</div>
	);
}
