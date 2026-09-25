import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { redirect, useNavigate } from "react-router";
import { apiRequest } from "~/lib/api-client";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "./+types/login";
import { cloudflareContext } from "~/lib/context.server";
import { AUTH_CODE_SEND_COOLDOWN_MS } from "~/lib/data/auth.server";
import {
	otpCodeSchema,
	requestCodeSchema,
	type OtpCodeValues,
	type RequestCodeValues,
} from "~/lib/schemas";
import { isAuthenticated } from "~/lib/session.server";
import { inputClass, primaryButtonClass } from "~/lib/styles";

export async function loader({ request, context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	if (await isAuthenticated(request, env)) {
		throw redirect("/admin");
	}
	return { resendCooldownSeconds: Math.ceil(AUTH_CODE_SEND_COOLDOWN_MS / 1000) };
}

export function meta() {
	return [{ title: "Log in" }];
}

export default function Login({ loaderData }: Route.ComponentProps) {
	const { resendCooldownSeconds } = loaderData;
	const navigate = useNavigate();
	const [step, setStep] = useState<"email" | "code">("email");
	const [email, setEmail] = useState("");
	const [message, setMessage] = useState<string | null>(null);
	const [cooldown, setCooldown] = useState(0);

	const requestForm = useForm<RequestCodeValues>({
		resolver: zodResolver(requestCodeSchema),
		defaultValues: { email: "" },
	});
	const codeForm = useForm<OtpCodeValues>({
		resolver: zodResolver(otpCodeSchema),
		defaultValues: { code: "" },
	});

	useEffect(() => {
		if (cooldown <= 0) return;
		const id = window.setInterval(() => {
			setCooldown((value) => Math.max(0, value - 1));
		}, 1000);
		return () => window.clearInterval(id);
	}, [cooldown]);

	useEffect(() => {
		if (step === "code") {
			codeForm.setFocus("code");
		}
	}, [codeForm, step]);

	/** Returns an error message, or null once the request was accepted. */
	async function sendCode(nextEmail: string): Promise<string | null> {
		const result = await apiRequest("/api/auth/request-code", {
			method: "POST",
			json: { email: nextEmail },
		});
		return result.ok ? null : result.error;
	}

	const requestCode = requestForm.handleSubmit(async (input) => {
		setMessage(null);
		const error = await sendCode(input.email);
		if (error) {
			requestForm.setError("root", { message: error });
			return;
		}
		setEmail(input.email);
		codeForm.reset({ code: "" });
		setStep("code");
		setCooldown(resendCooldownSeconds);
		setMessage("If this email is authorized, a code was sent.");
	});

	const verifyCode = codeForm.handleSubmit(async ({ code }) => {
		setMessage(null);
		const result = await apiRequest("/api/auth/verify-code", {
			method: "POST",
			json: { email, code },
		});
		if (!result.ok) {
			// 401 is the expected "wrong code"; anything else (429, network) says why
			const message = result.status === 401 ? "Invalid or expired code" : result.error;
			codeForm.setError("code", { message });
			return;
		}
		navigate("/admin", { replace: true });
	});

	async function resendCode() {
		setMessage(null);
		const error = await sendCode(email);
		if (error) {
			codeForm.setError("root", { message: error });
			return;
		}
		setCooldown(resendCooldownSeconds);
		setMessage("If this email is authorized, a code was sent.");
	}

	function resetEmail() {
		setStep("email");
		setEmail("");
		setMessage(null);
		setCooldown(0);
		codeForm.reset({ code: "" });
	}

	return (
		<main className="flex min-h-screen items-center justify-center px-6">
			<div className="w-full max-w-xs">
				<h1 className="text-lg font-bold">Admin</h1>

				{step === "email" ? (
					<form onSubmit={requestCode} noValidate>
						<label
							htmlFor="email"
							className="mt-6 block text-xs font-medium text-neutral-500 dark:text-neutral-400"
						>
							Email
						</label>
						<input
							id="email"
							type="email"
							autoFocus
							autoComplete="email"
							className={`${inputClass} mt-1`}
							{...requestForm.register("email")}
						/>
						{requestForm.formState.errors.email && (
							<p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
								{requestForm.formState.errors.email.message}
							</p>
						)}
						{requestForm.formState.errors.root && (
							<p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
								{requestForm.formState.errors.root.message}
							</p>
						)}
						<button
							type="submit"
							disabled={requestForm.formState.isSubmitting}
							className={`${primaryButtonClass} mt-4 w-full px-4 py-2`}
						>
							{requestForm.formState.isSubmitting ? "Sending…" : "Send code"}
						</button>
					</form>
				) : (
					<form onSubmit={verifyCode} noValidate>
						<p className="mt-6 text-sm text-neutral-500 dark:text-neutral-400">{message}</p>
						<p className="mt-2 break-all text-xs text-neutral-400">{email}</p>
						<label
							htmlFor="code"
							className="mt-5 block text-xs font-medium text-neutral-500 dark:text-neutral-400"
						>
							Code
						</label>
						<input
							id="code"
							type="text"
							inputMode="numeric"
							autoComplete="one-time-code"
							maxLength={6}
							className={`${inputClass} mt-1 text-center font-mono text-base tracking-[0.35em]`}
							{...codeForm.register("code")}
						/>
						{codeForm.formState.errors.code && (
							<p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
								{codeForm.formState.errors.code.message}
							</p>
						)}
						{codeForm.formState.errors.root && (
							<p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
								{codeForm.formState.errors.root.message}
							</p>
						)}
						<button
							type="submit"
							disabled={codeForm.formState.isSubmitting}
							className={`${primaryButtonClass} mt-4 w-full px-4 py-2`}
						>
							{codeForm.formState.isSubmitting ? "Verifying…" : "Verify code"}
						</button>
						<div className="mt-4 flex items-center justify-between">
							<button
								type="button"
								onClick={resendCode}
								disabled={cooldown > 0}
								className="text-sm text-neutral-500 transition-colors hover:text-neutral-900 disabled:opacity-50 dark:text-neutral-400 dark:hover:text-neutral-100"
							>
								{cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
							</button>
							<button
								type="button"
								onClick={resetEmail}
								className="text-sm text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
							>
								Use another email
							</button>
						</div>
					</form>
				)}
			</div>
		</main>
	);
}
