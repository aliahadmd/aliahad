import { useState, type ChangeEvent, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useRevalidator } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "./+types/settings";
import { cloudflareContext } from "~/lib/context.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";
import {
	settingsInputSchema,
	type SettingsFormValues,
	type SettingsInput,
} from "~/lib/schemas";
import { inputClass, primaryButtonClass } from "~/lib/styles";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const settings = await getSettings(getDb(env));
	return { settings };
}

export function meta() {
	return [{ title: "Settings — Admin" }];
}

function Field({
	label,
	error,
	children,
}: {
	label: string;
	error?: string;
	children: ReactNode;
}) {
	return (
		<div>
			<label className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
				{label}
				{children}
			</label>
			{error && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
		</div>
	);
}

export default function Settings({ loaderData }: Route.ComponentProps) {
	const { settings } = loaderData;
	const revalidator = useRevalidator();
	const [saved, setSaved] = useState(false);
	const [uploading, setUploading] = useState(false);

	const {
		formState: { errors, isSubmitting },
		handleSubmit,
		register,
		setError,
		setValue,
		watch,
	} = useForm<SettingsFormValues, unknown, SettingsInput>({
		resolver: zodResolver(settingsInputSchema),
		defaultValues: {
			displayName: settings.displayName,
			bio: settings.bio,
			avatarKey: settings.avatarKey,
			xUrl: settings.xUrl ?? "",
			youtubeUrl: settings.youtubeUrl ?? "",
			githubUrl: settings.githubUrl ?? "",
			whatsappUrl: settings.whatsappUrl ?? "",
			facebookUrl: settings.facebookUrl ?? "",
			email: settings.email ?? "",
		},
	});

	const avatarKey = watch("avatarKey");

	async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		if (!file) return;
		setUploading(true);
		try {
			const formData = new FormData();
			formData.append("image", file);
			const res = await fetch("/api/admin/images", { method: "POST", body: formData });
			if (!res.ok) {
				const body = (await res.json().catch(() => null)) as { error?: string } | null;
				setError("root", { message: body?.error ?? "Upload failed" });
				return;
			}
			const { key } = (await res.json()) as { key: string };
			setValue("avatarKey", key, { shouldDirty: true });
		} finally {
			setUploading(false);
			event.target.value = "";
		}
	}

	const submit = handleSubmit(async (input) => {
		setSaved(false);
		const res = await fetch("/api/admin/settings", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(input),
		});
		if (!res.ok) {
			setError("root", { message: "Failed to save settings, try again" });
			return;
		}
		revalidator.revalidate();
		setSaved(true);
		setTimeout(() => setSaved(false), 2500);
	});

	return (
		<main>
			<h1 className="text-lg font-bold">Settings</h1>

			<form onSubmit={submit} noValidate className="mt-6 flex max-w-lg flex-col gap-5">
				{errors.root && (
					<p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400">
						{errors.root.message}
					</p>
				)}

				<div>
					<span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
						Avatar
					</span>
					<div className="flex items-center gap-4">
						{avatarKey ? (
							<img
								src={`/images/${avatarKey}`}
								alt="Avatar preview"
								className="h-14 w-14 rounded-full object-cover"
							/>
						) : (
							<div className="h-14 w-14 rounded-full bg-neutral-100 dark:bg-neutral-800" />
						)}
						<label className="cursor-pointer rounded-md border border-neutral-200 px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:border-neutral-300 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-700">
							{uploading ? "Uploading…" : "Upload image"}
							<input
								type="file"
								accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
								className="hidden"
								disabled={uploading}
								onChange={uploadAvatar}
							/>
						</label>
						{avatarKey && (
							<button
								type="button"
								onClick={() => setValue("avatarKey", null, { shouldDirty: true })}
								className="text-sm text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
							>
								Remove
							</button>
						)}
					</div>
				</div>

				<Field label="Display name" error={errors.displayName?.message}>
					<input type="text" className={`${inputClass} mt-1`} {...register("displayName")} />
				</Field>

				<Field label="Bio" error={errors.bio?.message}>
					<textarea rows={3} className={`${inputClass} mt-1`} {...register("bio")} />
				</Field>

				<Field label="X URL" error={errors.xUrl?.message}>
					<input
						type="text"
						placeholder="https://x.com/you"
						className={`${inputClass} mt-1`}
						{...register("xUrl")}
					/>
				</Field>

				<Field label="YouTube URL" error={errors.youtubeUrl?.message}>
					<input
						type="text"
						placeholder="https://youtube.com/@you"
						className={`${inputClass} mt-1`}
						{...register("youtubeUrl")}
					/>
				</Field>

				<Field label="GitHub URL" error={errors.githubUrl?.message}>
					<input
						type="text"
						placeholder="https://github.com/you"
						className={`${inputClass} mt-1`}
						{...register("githubUrl")}
					/>
				</Field>

				<Field label="WhatsApp URL" error={errors.whatsappUrl?.message}>
					<input
						type="text"
						placeholder="https://wa.me/8801234567890"
						className={`${inputClass} mt-1`}
						{...register("whatsappUrl")}
					/>
				</Field>

				<Field label="Facebook URL" error={errors.facebookUrl?.message}>
					<input
						type="text"
						placeholder="https://facebook.com/you"
						className={`${inputClass} mt-1`}
						{...register("facebookUrl")}
					/>
				</Field>

				<Field label="Email" error={errors.email?.message}>
					<input
						type="email"
						placeholder="you@example.com"
						className={`${inputClass} mt-1`}
						{...register("email")}
					/>
				</Field>

				<div className="flex items-center gap-3">
					<button
						type="submit"
						disabled={isSubmitting || uploading}
						className={`${primaryButtonClass} w-fit px-4 py-2`}
					>
						{isSubmitting ? "Saving…" : "Save settings"}
					</button>
					{saved && (
						<span className="text-sm text-emerald-600 dark:text-emerald-400">Saved ✓</span>
					)}
				</div>
			</form>
		</main>
	);
}
