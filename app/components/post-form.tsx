import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useBlocker } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { PostEditor, type PostEditorHandle } from "~/components/post-editor";
import { postInputSchema, type PostFormValues, type PostInput } from "~/lib/schemas";
import { slugify } from "~/lib/slugify";
import { SAVED_NOTICE_MS } from "~/lib/site";
import { readStorage, removeStorage, writeStorage } from "~/lib/storage";
import { useHydrated } from "~/lib/use-hydrated";
import { primaryButtonClass } from "~/lib/styles";

export type PostSubmitResult = { error: string; field?: "slug" } | undefined;

type PostFormProps = {
	defaultValues: PostFormValues;
	/** Auto-fill the slug from the title until the slug is edited manually (new posts). */
	autoSlug: boolean;
	submitLabel: string;
	onSubmit: (input: PostInput) => Promise<PostSubmitResult>;
	/** Resolves to an error message, or undefined once deleted. */
	onDelete?: () => Promise<string | undefined>;
	/** localStorage key for the autosaved local draft (e.g. post-draft:12, post-draft:new) */
	draftKey: string;
	/** When the server copy was last saved; older local drafts are ignored */
	serverUpdatedAt?: number;
};

const DRAFT_AUTOSAVE_MS = 800;
const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

type LocalDraft = { savedAt: number; values: PostFormValues };

/** A stored draft newer than the server copy (and not stale), if any. */
function readDraft(key: string, serverUpdatedAt = 0): LocalDraft | null {
	try {
		const draft = JSON.parse(readStorage(key) ?? "null") as LocalDraft | null;
		if (!draft?.values || typeof draft.savedAt !== "number") return null;
		if (draft.savedAt <= serverUpdatedAt || Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS) return null;
		return draft;
	} catch {
		return null;
	}
}

const draftTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const UNSAVED_WARNING = "You have unsaved changes. Leave without saving?";

const propertyLabelClass = "w-24 shrink-0 pt-1.5 text-xs text-neutral-400 dark:text-neutral-500";
const propertyInputClass =
	"w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-sm text-neutral-700 transition-colors hover:bg-neutral-50 focus:border-neutral-200 focus:bg-white focus:outline-none dark:text-neutral-300 dark:hover:bg-neutral-900 dark:focus:border-neutral-800 dark:focus:bg-neutral-950";
const fieldErrorClass = "mt-1 px-2 text-xs text-rose-600 dark:text-rose-400";

/**
 * Notion-style post page: a large title, a compact property list (slug,
 * excerpt, featured), the block editor, and a sticky save bar.
 */
export function PostForm({
	defaultValues,
	autoSlug,
	submitLabel,
	onSubmit,
	onDelete,
	draftKey,
	serverUpdatedAt,
}: PostFormProps) {
	const {
		control,
		formState: { errors, isDirty, isSubmitting },
		getFieldState,
		getValues,
		handleSubmit,
		register,
				reset,
		resetField,
		setError,
		setValue,
	} = useForm<PostFormValues, unknown, PostInput>({
		resolver: zodResolver(postInputSchema),
		defaultValues,
	});
	// ---------- Local draft autosave ----------
	// Kept in this browser only: autosaving to the server could publish
	// half-finished edits of a live post. Restoring is always explicit.
	const hydrated = useHydrated();
	const recoverable = useMemo(
		() => (hydrated ? readDraft(draftKey, serverUpdatedAt) : null),
		[hydrated, draftKey, serverUpdatedAt],
	);
	const [draftChoice, setDraftChoice] = useState<"pending" | "restored" | "discarded">("pending");
	// The editor reads its content on mount; restoring a draft remounts it
	const [editorSeed, setEditorSeed] = useState({ key: 0, content: defaultValues.contentJson });
	const watched = useWatch({ control });
	useEffect(() => {
		if (!isDirty) return;
		const id = window.setTimeout(() => {
			writeStorage(draftKey, JSON.stringify({ savedAt: Date.now(), values: getValues() } satisfies LocalDraft));
		}, DRAFT_AUTOSAVE_MS);
		return () => window.clearTimeout(id);
	}, [watched, isDirty, draftKey, getValues]);

	function restoreDraft(draft: LocalDraft) {
		// Server values stay the baseline, so the restored edits count as unsaved
		reset(draft.values, { keepDefaultValues: true });
		setEditorSeed((seed) => ({ key: seed.key + 1, content: draft.values.contentJson }));
		setSlugEdited(true);
		setDraftChoice("restored");
	}

	function discardDraft() {
		removeStorage(draftKey);
		setDraftChoice("discarded");
	}

	// Set once the editor mounts; used to export markdown at save time
	const [editorHandle, setEditorHandle] = useState<PostEditorHandle | null>(null);
	const formRef = useRef<HTMLFormElement>(null);

	const [slugEdited, setSlugEdited] = useState(!autoSlug);
	const title = useWatch({ control, name: "title" });
	useEffect(() => {
		if (!slugEdited) {
			setValue("slug", slugify(title ?? ""), { shouldValidate: false });
		}
	}, [slugEdited, title, setValue]);

	const [saved, setSaved] = useState(false);
	const [deleting, setDeleting] = useState(false);

	// Guard unsaved edits: in-app navigation via useBlocker, tab close/reload
	// via beforeunload. Saving (create redirects) and deleting navigate away
	// on purpose, so they never block.
	const hasUnsavedChanges = isDirty && !isSubmitting && !deleting;
	const blocker = useBlocker(hasUnsavedChanges);
	useEffect(() => {
		if (blocker.state !== "blocked") return;
		if (window.confirm(UNSAVED_WARNING)) {
			blocker.proceed();
		} else {
			blocker.reset();
		}
	}, [blocker]);
	useEffect(() => {
		if (!hasUnsavedChanges) return;
		const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", onBeforeUnload);
		return () => window.removeEventListener("beforeunload", onBeforeUnload);
	}, [hasUnsavedChanges]);

	useEffect(() => {
		if (!saved) return;
		const id = window.setTimeout(() => setSaved(false), SAVED_NOTICE_MS);
		return () => window.clearTimeout(id);
	}, [saved]);

	// ⌘S / Ctrl+S saves instead of opening the browser's "Save page" dialog
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
				event.preventDefault();
				formRef.current?.requestSubmit();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const submit = handleSubmit(async (input) => {
		setSaved(false);
		// The markdown export is derived at save time (cheap to skip per keystroke)
		const content = editorHandle?.getMarkdown() ?? input.content;
		const result = await onSubmit({ ...input, content });
		if (result) {
			setError(result.field ?? "root", { message: result.error });
			return;
		}
		// Saved values become the new baseline, so the form is clean again.
		// getValues(), not `input`: input is Zod-transformed ("" → null).
		reset({ ...getValues(), content });
		removeStorage(draftKey);
		setSaved(true);
	});

	async function handleDelete() {
		if (!onDelete || !confirm("Delete this post? This cannot be undone.")) return;
		setDeleting(true);
		try {
			const error = await onDelete();
			if (error) {
				setError("root", { message: error });
			}
		} finally {
			setDeleting(false);
		}
	}

	return (
		<form ref={formRef} onSubmit={submit} className="flex flex-col">
			{errors.root && (
				<p
					role="alert"
					className="mb-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
				>
					{errors.root.message}
				</p>
			)}

			{recoverable && draftChoice === "pending" && (
				<div
					role="status"
					className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
				>
					<span>
						Unsaved changes from {draftTime.format(recoverable.savedAt)} were kept in this browser.
					</span>
					<span className="flex gap-2">
						<button
							type="button"
							onClick={() => restoreDraft(recoverable)}
							className="rounded bg-amber-900 px-2.5 py-1 text-xs font-medium text-amber-50 hover:bg-amber-800 dark:bg-amber-200 dark:text-amber-950 dark:hover:bg-amber-100"
						>
							Restore
						</button>
						<button
							type="button"
							onClick={discardDraft}
							className="rounded px-2.5 py-1 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900"
						>
							Discard
						</button>
					</span>
				</div>
			)}

			<textarea
				rows={1}
				placeholder="Untitled"
				aria-label="Title"
				// A title is one line: Enter moves on instead of adding a newline
				onKeyDown={(event) => {
					if (event.key === "Enter") event.preventDefault();
				}}
				className="field-sizing-content resize-none border-0 bg-transparent p-0 text-3xl font-semibold italic leading-tight text-neutral-900 placeholder:text-neutral-300 focus:outline-none md:text-4xl dark:text-neutral-100 dark:placeholder:text-neutral-700"
				{...register("title")}
			/>
			{errors.title && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.title.message}</p>}

			<div className="mt-5 flex flex-col gap-1 border-b border-neutral-100 pb-5 dark:border-neutral-800">
				<div className="flex items-start gap-2">
					<label htmlFor="post-slug" className={propertyLabelClass}>
						URL
					</label>
					<div className="min-w-0 flex-1">
						<div className="flex items-center">
							<span className="pl-2 font-mono text-xs text-neutral-400">/writing/</span>
							<input
								id="post-slug"
								type="text"
								placeholder="post-slug"
								className={`${propertyInputClass} pl-0.5 font-mono text-xs`}
								{...register("slug", { onChange: () => setSlugEdited(true) })}
							/>
						</div>
						{errors.slug && <p className={fieldErrorClass}>{errors.slug.message}</p>}
					</div>
				</div>
				<div className="flex items-start gap-2">
					<label htmlFor="post-excerpt" className={propertyLabelClass}>
						Excerpt
					</label>
					<div className="min-w-0 flex-1">
						<textarea
							id="post-excerpt"
							rows={1}
							placeholder="One or two sentences for search engines and link previews"
							className={`${propertyInputClass} field-sizing-content resize-none`}
							{...register("excerpt")}
						/>
						{errors.excerpt && <p className={fieldErrorClass}>{errors.excerpt.message}</p>}
					</div>
				</div>
				<div className="flex items-center gap-2">
					<label htmlFor="post-featured" className={`${propertyLabelClass} pt-0`}>
						Featured
					</label>
					<label className="flex cursor-pointer items-center gap-2 px-2 py-1 text-sm text-neutral-600 dark:text-neutral-400">
						<input
							id="post-featured"
							type="checkbox"
							className="h-4 w-4 rounded border-neutral-300 accent-neutral-900 dark:border-neutral-700 dark:accent-neutral-100"
							{...register("featured")}
						/>
						Show on the home page
						<span className="text-xs text-neutral-400">(once published)</span>
					</label>
				</div>
			</div>

						{!autoSlug && defaultValues.contentJson === null && (
				<p className="mt-4 rounded-md bg-neutral-50 px-3 py-2 text-xs text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400">
					Written with the old editor and converted for editing. It keeps rendering as before
					until you save, then switches to the new format.
				</p>
			)}

			<div className="mt-6">
				<Controller
					control={control}
					name="contentJson"
					render={({ field }) => (
						<PostEditor
							key={editorSeed.key}
							initialContent={editorSeed.content}
							legacyMarkdown={defaultValues.content}
							onChange={field.onChange}
							onReady={setEditorHandle}
							// Editor-made changes (markdown import, trailing paragraph)
							// become the clean baseline while there are no real edits;
							// after that they're just part of the pending changes
							onNormalized={(content) => {
								if (getFieldState("contentJson").isDirty) {
									setValue("contentJson", content, { shouldDirty: true });
								} else {
									resetField("contentJson", { defaultValue: content });
								}
							}}
						/>
					)}
				/>
			</div>

			<div className="sticky bottom-0 z-20 -mx-6 mt-4 flex items-center justify-between gap-3 border-t border-neutral-100 bg-white/90 px-6 py-3 backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-950/90">
				<div className="flex items-center gap-3">
					<select
						aria-label="Status"
						className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:focus:border-neutral-600"
						{...register("status")}
					>
						<option value="draft">Draft</option>
						<option value="published">Published</option>
					</select>
					<button type="submit" disabled={isSubmitting} className={`${primaryButtonClass} px-4 py-2`}>
						{isSubmitting ? "Saving…" : submitLabel}
					</button>
					<span className="hidden text-xs text-neutral-400 sm:inline" aria-live="polite">
						{saved ? (
							<span className="text-emerald-600 dark:text-emerald-400">Saved ✓</span>
						) : isDirty ? (
							"Unsaved changes · ⌘S"
						) : null}
					</span>
				</div>
				{onDelete && (
					<button
						type="button"
						onClick={handleDelete}
						disabled={deleting}
						className="text-sm font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 dark:text-rose-400 dark:hover:text-rose-300"
					>
						{deleting ? "Deleting…" : "Delete"}
					</button>
				)}
			</div>
		</form>
	);
}
