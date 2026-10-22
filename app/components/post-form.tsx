import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useBlocker } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { postInputSchema, type PostFormValues, type PostInput } from "~/lib/schemas";
import { slugify } from "~/lib/slugify";
import { SAVED_NOTICE_MS } from "~/lib/site";
import { inputClass, primaryButtonClass } from "~/lib/styles";
import { MarkdownEditor } from "./markdown-editor";

export type PostSubmitResult = { error: string; field?: "slug" } | undefined;

type PostFormProps = {
	defaultValues: PostFormValues;
	/** Auto-fill the slug from the title until the slug is edited manually (new posts). */
	autoSlug: boolean;
	submitLabel: string;
	onSubmit: (input: PostInput) => Promise<PostSubmitResult>;
	/** Resolves to an error message, or undefined once deleted. */
	onDelete?: () => Promise<string | undefined>;
};

const UNSAVED_WARNING = "You have unsaved changes. Leave without saving?";

export function PostForm({ defaultValues, autoSlug, submitLabel, onSubmit, onDelete }: PostFormProps) {
	const {
		control,
		formState: { errors, isDirty, isSubmitting },
		getValues,
		handleSubmit,
		register,
		reset,
		setError,
				setValue,
	} = useForm<PostFormValues, unknown, PostInput>({
		resolver: zodResolver(postInputSchema),
		defaultValues,
	});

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

	const submit = handleSubmit(async (input) => {
				setSaved(false);
		const result = await onSubmit(input);
		if (result) {
			setError(result.field ?? "root", { message: result.error });
			return;
		}
		// Saved values become the new baseline, so the form is clean again.
		// getValues(), not `input`: input is Zod-transformed ("" → null).
		reset(getValues());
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
		<form onSubmit={submit} className="flex flex-col gap-5">
			{errors.root && (
				<p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400">
					{errors.root.message}
				</p>
			)}

			<div>
				<label htmlFor="post-title" className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
					Title
				</label>
				<input
					id="post-title"
					type="text"
					placeholder="Post title"
					className={`${inputClass} text-base font-medium`}
					{...register("title")}
				/>
				{errors.title && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.title.message}</p>}
			</div>

			<div>
				<label htmlFor="post-slug" className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
					Slug
				</label>
				<input
					id="post-slug"
					type="text"
					placeholder="post-slug"
					className={`${inputClass} font-mono text-xs`}
					{...register("slug", {
												onChange: () => setSlugEdited(true),
					})}
				/>
				{errors.slug && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.slug.message}</p>}
			</div>

			<div>
				<label htmlFor="post-excerpt" className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
					Excerpt <span className="font-normal text-neutral-400">(optional, used for SEO)</span>
				</label>
				<textarea id="post-excerpt" rows={2} className={inputClass} {...register("excerpt")} />
				{errors.excerpt && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.excerpt.message}</p>}
			</div>

			<div>
				<span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">Content</span>
				<Controller
					control={control}
					name="content"
					render={({ field }) => (
						<MarkdownEditor markdown={defaultValues.content} onChange={field.onChange} />
					)}
				/>
			</div>

			<label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
				<input
					type="checkbox"
					className="h-4 w-4 rounded border-neutral-300 accent-neutral-900 dark:border-neutral-700 dark:accent-neutral-100"
					{...register("featured")}
				/>
				Feature on the home page
				<span className="text-xs text-neutral-400">(shown once published)</span>
			</label>

			<div className="flex items-center justify-between border-t border-neutral-100 pt-5 dark:border-neutral-800">
				<div className="flex items-center gap-3">
					<select
						className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 dark:focus:border-neutral-600"
						{...register("status")}
					>
						<option value="draft">Draft</option>
						<option value="published">Published</option>
					</select>
					<button
						type="submit"
						disabled={isSubmitting}
						className={`${primaryButtonClass} px-4 py-2`}
					>
						{isSubmitting ? "Saving…" : submitLabel}
					</button>
					{saved && (
						<span className="text-sm text-emerald-600 dark:text-emerald-400">Saved ✓</span>
					)}
				</div>
				{onDelete && (
					<button
						type="button"
						onClick={handleDelete}
						disabled={deleting}
						className="text-sm font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 dark:text-rose-400 dark:hover:text-rose-300"
					>
						{deleting ? "Deleting…" : "Delete post"}
					</button>
				)}
			</div>
		</form>
	);
}
