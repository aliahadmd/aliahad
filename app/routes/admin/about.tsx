import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useRevalidator } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "./+types/about";
import type { AboutEntry, AboutSection } from "../../../database/schema";
import { apiRequest } from "~/lib/api-client";
import { PostEditor, type PostEditorHandle } from "~/components/post-editor";
import { cloudflareContext } from "~/lib/context.server";
import { groupAboutEntries, listAboutEntries } from "~/lib/data/about.server";
import { getSettings } from "~/lib/data/settings.server";
import { getDb } from "~/lib/db.server";
import { parseStoredContent, type StoredContent } from "~/lib/editor/format";
import { ABOUT_SECTION_LABELS } from "~/lib/labels";
import { SAVED_NOTICE_MS } from "~/lib/site";
import {
	aboutEntryInputSchema,
	type AboutEntryFormValues,
	type AboutEntryInput,
} from "~/lib/schemas";
import { inputClass, primaryButtonClass } from "~/lib/styles";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const db = getDb(env);
	const [settings, entries] = await Promise.all([getSettings(db), listAboutEntries(db)]);
	return {
		about: settings.about,
		aboutJson: parseStoredContent(settings.aboutJson),
		groups: groupAboutEntries(entries),
	};
}

export function meta() {
	return [{ title: "About — Admin" }];
}

function EntryFields({
	defaultValues,
	submitLabel,
	onSubmit,
	onCancel,
}: {
	defaultValues: AboutEntryFormValues;
	submitLabel: string;
	onSubmit: (input: AboutEntryInput) => Promise<string | undefined>;
	onCancel: () => void;
}) {
	const {
		formState: { errors, isSubmitting },
		handleSubmit,
		register,
		setError,
	} = useForm<AboutEntryFormValues, unknown, AboutEntryInput>({
		resolver: zodResolver(aboutEntryInputSchema),
		defaultValues,
	});

	const submit = handleSubmit(async (input) => {
		const error = await onSubmit(input);
		if (error) {
			setError("root", { message: error });
		}
	});

	return (
		<form onSubmit={submit} className="rounded-md border border-neutral-200 p-4 dark:border-neutral-800">
			{errors.root && (
				<p className="mb-3 text-xs text-rose-600 dark:text-rose-400">{errors.root.message}</p>
			)}
			<input type="hidden" {...register("section")} />
			<div className="grid gap-3 sm:grid-cols-2">
				<div>
					<input type="text" placeholder="Title" className={inputClass} {...register("title")} />
					{errors.title && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.title.message}</p>
					)}
				</div>
				<div>
					<input
						type="text"
						placeholder="Subtitle (role, degree, details…)"
						className={inputClass}
						{...register("subtitle")}
					/>
					{errors.subtitle && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
							{errors.subtitle.message}
						</p>
					)}
				</div>
				<div>
					<input
						type="text"
						placeholder="https://link.com (optional)"
						className={inputClass}
						{...register("url")}
					/>
					{errors.url && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.url.message}</p>
					)}
				</div>
				<div>
					<input
						type="text"
						placeholder="Period, e.g. Nov 2022 – Jul 2025 (optional)"
						className={inputClass}
						{...register("period")}
					/>
					{errors.period && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
							{errors.period.message}
						</p>
					)}
				</div>
			</div>
			<div className="mt-3 flex items-center gap-3">
				<button
					type="submit"
					disabled={isSubmitting}
					className={`${primaryButtonClass} px-3 py-1.5`}
				>
					{isSubmitting ? "Saving…" : submitLabel}
				</button>
				<button
					type="button"
					onClick={onCancel}
					className="text-sm text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
				>
					Cancel
				</button>
			</div>
		</form>
	);
}

export default function AdminAbout({ loaderData }: Route.ComponentProps) {
	const { about, aboutJson, groups } = loaderData;
	const revalidator = useRevalidator();

	// The intro uses the same block editor as posts. `baseline` is the
	// editor's normalized load (or last save) so unchanged text isn't "dirty".
	const [aboutDraft, setAboutDraft] = useState<StoredContent | null>(aboutJson);
	const [baseline, setBaseline] = useState<string | null>(null);
	const [editorHandle, setEditorHandle] = useState<PostEditorHandle | null>(null);
	const aboutDirty = baseline !== null && aboutDraft !== null && JSON.stringify(aboutDraft) !== baseline;
	const [savingAbout, setSavingAbout] = useState(false);
	const [aboutSaved, setAboutSaved] = useState(false);
	const [aboutError, setAboutError] = useState<string | null>(null);

	const [addingSection, setAddingSection] = useState<AboutSection | null>(null);
	const [editingId, setEditingId] = useState<number | null>(null);
	// Errors from row actions (move/delete) that have no form to show them in
	const [listError, setListError] = useState<string | null>(null);

	useEffect(() => {
		if (!aboutSaved) return;
		const id = window.setTimeout(() => setAboutSaved(false), SAVED_NOTICE_MS);
		return () => window.clearTimeout(id);
	}, [aboutSaved]);

	async function saveAbout() {
		setSavingAbout(true);
		setAboutSaved(false);
		setAboutError(null);
		const result = await apiRequest("/api/admin/about", {
			method: "PUT",
			json: { about: editorHandle?.getMarkdown() ?? about, aboutJson: aboutDraft },
		});
		setSavingAbout(false);
		if (!result.ok) {
			setAboutError(`Failed to save: ${result.error}`);
			return;
		}
		setBaseline(JSON.stringify(aboutDraft));
		setAboutSaved(true);
		revalidator.revalidate();
	}

	async function request(
		path: string,
		method: string,
		json?: unknown,
	): Promise<string | undefined> {
		const result = await apiRequest(path, { method, json });
		if (!result.ok) {
			return result.error;
		}
		revalidator.revalidate();
		return undefined;
	}

	async function move(entries: AboutEntry[], index: number, direction: -1 | 1) {
		const ids = entries.map((entry) => entry.id);
		const target = index + direction;
		if (target < 0 || target >= ids.length) return;
		[ids[index], ids[target]] = [ids[target], ids[index]];
		setListError((await request("/api/admin/about/entries/reorder", "PUT", { ids })) ?? null);
	}

	async function remove(entry: AboutEntry) {
		if (!confirm(`Delete "${entry.title}"?`)) return;
		const error = await request(`/api/admin/about/entries/${entry.id}`, "DELETE");
		setListError(error ? `Failed to delete "${entry.title}": ${error}` : null);
	}

	return (
		<main>
			<h1 className="text-lg font-bold">About page</h1>

			{listError && (
				<p
					role="alert"
					className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
				>
					{listError}
				</p>
			)}

			<section className="mt-6">
				<div className="flex items-center justify-between">
					<h2 className="text-sm font-medium text-neutral-500 dark:text-neutral-400">Intro</h2>
					<div className="flex items-center gap-3">
						{aboutSaved ? (
							<span className="text-sm text-emerald-600 dark:text-emerald-400">Saved ✓</span>
						) : aboutDirty ? (
							<span className="text-xs text-neutral-400">Unsaved changes</span>
						) : null}
						{aboutError && (
							<span className="text-sm text-rose-600 dark:text-rose-400">{aboutError}</span>
						)}
						<button
							type="button"
							onClick={saveAbout}
							disabled={savingAbout}
							className={`${primaryButtonClass} px-3 py-1.5`}
						>
							{savingAbout ? "Saving…" : "Save intro"}
						</button>
					</div>
				</div>
				<div className="mt-3">
					<PostEditor
						initialContent={aboutJson}
						legacyMarkdown={about}
						onChange={setAboutDraft}
						onReady={setEditorHandle}
						// Editor-made normalization (incl. converting the old markdown
						// intro) is the clean baseline, not an edit
						onNormalized={(content) => {
							setAboutDraft(content);
							setBaseline((current) => current ?? JSON.stringify(content));
						}}
					/>
				</div>
			</section>

			{ABOUT_SECTION_LABELS.map(({ key, label }) => {
				const entries = groups[key];
				return (
					<section key={key} className="mt-10">
						<div className="flex items-center justify-between">
							<h2 className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
								{label}
							</h2>
							{addingSection !== key && (
								<button
									type="button"
									onClick={() => {
										setAddingSection(key);
										setEditingId(null);
									}}
									className="text-sm text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
								>
									+ Add
								</button>
							)}
						</div>

						{addingSection === key && (
							<div className="mt-3">
								<EntryFields
									defaultValues={{ section: key, title: "", subtitle: "", url: "", period: "" }}
									submitLabel="Add entry"
									onSubmit={async (input) => {
										const error = await request("/api/admin/about/entries", "POST", input);
										if (!error) setAddingSection(null);
										return error;
									}}
									onCancel={() => setAddingSection(null)}
								/>
							</div>
						)}

						{entries.length === 0 && addingSection !== key ? (
							<p className="mt-3 text-sm text-neutral-400">No entries.</p>
						) : (
							<ul className="mt-2 divide-y divide-neutral-100 dark:divide-neutral-800">
								{entries.map((entry, index) => (
									<li key={entry.id} className="py-3">
										{editingId === entry.id ? (
											<EntryFields
												defaultValues={{
													section: entry.section,
													title: entry.title,
													subtitle: entry.subtitle,
													url: entry.url ?? "",
													period: entry.period ?? "",
												}}
												submitLabel="Save"
												onSubmit={async (input) => {
													const error = await request(
														`/api/admin/about/entries/${entry.id}`,
														"PUT",
														input,
													);
													if (!error) setEditingId(null);
													return error;
												}}
												onCancel={() => setEditingId(null)}
											/>
										) : (
											<div className="flex items-center justify-between gap-4">
												<div className="min-w-0">
													<p className="truncate text-sm">
														<span className="font-medium text-neutral-900 dark:text-neutral-100">
															{entry.title}
														</span>
														{entry.subtitle && (
															<span className="ml-2 text-neutral-400">{entry.subtitle}</span>
														)}
													</p>
													{(entry.period || entry.url) && (
														<p className="mt-0.5 truncate text-xs text-neutral-400">
															{[entry.period, entry.url].filter(Boolean).join(" · ")}
														</p>
													)}
												</div>
												<div className="flex shrink-0 items-center gap-2 text-sm">
													<button
														type="button"
														onClick={() => move(entries, index, -1)}
														disabled={index === 0}
														aria-label={`Move ${entry.title} up`}
														className="rounded px-1.5 py-0.5 text-neutral-400 hover:text-neutral-900 disabled:opacity-30 dark:hover:text-neutral-100"
													>
														↑
													</button>
													<button
														type="button"
														onClick={() => move(entries, index, 1)}
														disabled={index === entries.length - 1}
														aria-label={`Move ${entry.title} down`}
														className="rounded px-1.5 py-0.5 text-neutral-400 hover:text-neutral-900 disabled:opacity-30 dark:hover:text-neutral-100"
													>
														↓
													</button>
													<button
														type="button"
														onClick={() => {
															setEditingId(entry.id);
															setAddingSection(null);
														}}
														className="text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
													>
														Edit
													</button>
													<button
														type="button"
														onClick={() => remove(entry)}
														className="text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
													>
														Delete
													</button>
												</div>
											</div>
										)}
									</li>
								))}
							</ul>
						)}
					</section>
				);
			})}
		</main>
	);
}
