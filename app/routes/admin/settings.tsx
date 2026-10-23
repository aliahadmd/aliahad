import { useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useRevalidator } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "./+types/settings";
import { apiRequest } from "~/lib/api-client";
import { cloudflareContext } from "~/lib/context.server";
import { listUnusedImages } from "~/lib/data/media.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";
import {
	settingsInputSchema,
	type SettingsFormValues,
	type SettingsInput,
} from "~/lib/schemas";
import { formatBytes } from "~/lib/media";
import { SAVED_NOTICE_MS } from "~/lib/site";
import { inputClass, primaryButtonClass } from "~/lib/styles";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
		const db = getDb(env);
	const [settings, unusedImages] = await Promise.all([
		getSettings(db),
		listUnusedImages(db, env.STORAGE),
	]);
	return { settings, unusedImages };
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
		const { settings, unusedImages } = loaderData;
	const revalidator = useRevalidator();
	const [saved, setSaved] = useState(false);
	const [uploading, setUploading] = useState(false);

	const {
				control,
		formState: { errors, isSubmitting },
		handleSubmit,
		register,
		setError,
				setValue,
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

	const avatarKey = useWatch({ control, name: "avatarKey" });

	useEffect(() => {
		if (!saved) return;
		const id = window.setTimeout(() => setSaved(false), SAVED_NOTICE_MS);
		return () => window.clearTimeout(id);
	}, [saved]);

	async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
		const input = event.target;
		const file = input.files?.[0];
		if (!file) return;
		setUploading(true);
		const formData = new FormData();
		formData.append("image", file);
		const result = await apiRequest<{ key: string }>("/api/admin/images", {
			method: "POST",
			body: formData,
		});
		setUploading(false);
		input.value = "";
		if (!result.ok) {
			setError("root", { message: `Upload failed: ${result.error}` });
			return;
		}
		setValue("avatarKey", result.data.key, { shouldDirty: true });
	}

	const submit = handleSubmit(async (input) => {
		setSaved(false);
		const result = await apiRequest("/api/admin/settings", { method: "PUT", json: input });
		if (!result.ok) {
			setError("root", { message: `Failed to save settings: ${result.error}` });
			return;
		}
		revalidator.revalidate();
		setSaved(true);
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

			<UnusedMedia
				// The avatar being edited counts as used even before it is saved
				images={unusedImages.filter((image) => image.key !== avatarKey)}
				onChange={() => revalidator.revalidate()}
			/>
		</main>
	);
}

const IMAGE_KEY = /\.(?:jpg|png|webp|gif|avif)$/;

/**
 * Uploads nothing references any more (replaced avatars, images removed from
 * posts). The API re-checks references before deleting, so a stale list can
 * never remove an image a page still uses.
 */
function UnusedMedia({
	images,
	onChange,
}: {
	images: { key: string; size: number }[];
	onChange: () => void;
}) {
	const [deleting, setDeleting] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function remove(key: string) {
		if (!confirm("Delete this image permanently?")) return;
		setDeleting(key);
		setError(null);
		const result = await apiRequest(`/api/admin/images/${encodeURIComponent(key)}`, {
			method: "DELETE",
		});
		setDeleting(null);
		if (!result.ok) {
			setError(`Failed to delete: ${result.error}`);
			return;
		}
		onChange();
	}

	return (
		<section className="mt-12 max-w-lg border-t border-neutral-100 pt-8 dark:border-neutral-800">
			<h2 className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
				Unused uploads
			</h2>
			<p className="mt-1 text-xs text-neutral-400">
				Images, audio and video not referenced by any post, the about text, or the avatar.
			</p>
			{error && <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">{error}</p>}
			{images.length === 0 ? (
				<p className="mt-4 text-sm text-neutral-400">Nothing to clean up.</p>
			) : (
				<ul className="mt-4 divide-y divide-neutral-100 dark:divide-neutral-800">
					{images.map((image) => (
						<li key={image.key} className="flex items-center gap-3 py-2">
							{IMAGE_KEY.test(image.key) ? (
								<img
									src={`/images/${image.key}`}
									alt=""
									loading="lazy"
									className="h-10 w-10 rounded object-cover"
								/>
							) : (
								<a
									href={`/media/${image.key}`}
									target="_blank"
									rel="noreferrer"
									title="Open"
									className="flex h-10 w-10 items-center justify-center rounded bg-neutral-100 font-mono text-[10px] uppercase text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"
								>
									{image.key.split(".").pop()}
								</a>
							)}
							<span className="min-w-0 flex-1 truncate font-mono text-xs text-neutral-500 dark:text-neutral-400">
								{image.key} · {formatBytes(image.size)}
							</span>
							<button
								type="button"
								onClick={() => remove(image.key)}
								disabled={deleting !== null}
								className="text-sm text-rose-600 hover:text-rose-700 disabled:opacity-50 dark:text-rose-400 dark:hover:text-rose-300"
							>
								{deleting === image.key ? "Deleting…" : "Delete"}
							</button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
