import { useForm } from "react-hook-form";
import { redirect, useNavigate } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "./+types/login";
import { cloudflareContext } from "~/lib/context.server";
import { loginSchema, type LoginValues } from "~/lib/schemas";
import { isAuthenticated } from "~/lib/session.server";

export async function loader({ request, context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	if (await isAuthenticated(request, env)) {
		throw redirect("/admin");
	}
	return null;
}

export function meta() {
	return [{ title: "Log in" }];
}

export default function Login() {
	const navigate = useNavigate();
	const {
		formState: { errors, isSubmitting },
		handleSubmit,
		register,
		setError,
	} = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

	const submit = handleSubmit(async ({ password }) => {
		const res = await fetch("/api/auth/login", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ password }),
		});
		if (!res.ok) {
			setError("password", {
				message: res.status === 401 ? "Incorrect password" : "Something went wrong, try again",
			});
			return;
		}
		navigate("/admin", { replace: true });
	});

	return (
		<main className="flex min-h-screen items-center justify-center px-6">
			<form onSubmit={submit} className="w-full max-w-xs">
				<h1 className="text-lg font-bold">Admin</h1>
				<label htmlFor="password" className="mt-6 block text-xs font-medium text-neutral-500">
					Password
				</label>
				<input
					id="password"
					type="password"
					autoFocus
					autoComplete="current-password"
					className="mt-1 w-full rounded-md border border-neutral-200 px-3 py-2 text-sm focus:border-neutral-400 focus:outline-none"
					{...register("password")}
				/>
				{errors.password && (
					<p className="mt-2 text-xs text-rose-600">{errors.password.message}</p>
				)}
				<button
					type="submit"
					disabled={isSubmitting}
					className="mt-4 w-full rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700 disabled:opacity-50"
				>
					{isSubmitting ? "Logging in…" : "Log in"}
				</button>
			</form>
		</main>
	);
}
