import { useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PROJECT_ACTIONS_BY_KIND, type ProjectKind } from "../../database/schema";
import { DraftBanner } from "~/components/draft-banner";
import { PostEditor, type PostEditorHandle } from "~/components/post-editor";
import { apiRequest } from "~/lib/api-client";
import { PROJECT_ACTION_LABELS } from "~/lib/labels";
import {
	AVAILABILITY,
	AVAILABILITY_LABELS,
	BILLING_PERIODS,
	MAX_HIGHLIGHT_LABEL,
	MAX_HIGHLIGHT_VALUE,
	MAX_HIGHLIGHTS,
	MAX_LINKS,
	PLATFORM_LABELS,
	PLATFORMS,
	PRICED_MODELS,
	PRICING_LABELS,
	PRICING_MODELS,
	type Platform,
} from "~/lib/project-details";
import { projectGroup } from "~/lib/project-groups";
import { projectInputSchema, type ProjectFormValues, type ProjectInput } from "~/lib/schemas";
import { slugify } from "~/lib/slugify";
import { removeStorage } from "~/lib/storage";
import {
	fieldErrorClass,
	primaryButtonClass,
	propertyInputClass,
	propertyLabelClass,
} from "~/lib/styles";
import {
	useLeaveGuard,
	useLocalDraft,
	useSavedNotice,
	useSaveShortcut,
	type LocalDraft,
} from "~/lib/use-form-guards";

export type ProjectSubmitResult = { error: string; field?: "slug" } | undefined;

type ProjectFormProps = {
	defaultValues: ProjectFormValues;
	/** Auto-fill the slug from the name until the slug is edited manually (new projects). */
	autoSlug: boolean;
	/** Ask before switching type (existing projects: the URL and archive change). */
	confirmKindChange: boolean;
	submitLabel: string;
	onSubmit: (input: ProjectInput) => Promise<ProjectSubmitResult>;
	/** Resolves to an error message, or undefined once deleted. */
	onDelete?: () => Promise<string | undefined>;
	/** localStorage key for the autosaved local draft (project-draft:<id> / project-draft:new-<kind>) */
	draftKey: string;
	/** When the server copy was last saved; older local drafts are ignored */
	serverUpdatedAt?: number;
};

const selectClass = `${propertyInputClass} cursor-pointer`;
const smallButtonClass =
	"rounded-md px-2 py-1 text-xs font-medium text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-40 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-neutral-100";

function PropertyRow({
	label,
	htmlFor,
	error,
	children,
}: {
	label: string;
	htmlFor?: string;
	error?: string;
	children: ReactNode;
}) {
	return (
		<div className="flex items-start gap-2">
			<label htmlFor={htmlFor} className={propertyLabelClass}>
				{label}
			</label>
			<div className="min-w-0 flex-1">
				{children}
				{error && <p className={fieldErrorClass}>{error}</p>}
			</div>
		</div>
	);
}

function centsToText(cents: number | null | undefined): string {
	if (cents === null || cents === undefined) return "";
	return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/** "29.99" → 2999; "" → null; anything unparseable → NaN (rejected by the schema). */
function textToCents(text: string): number | null {
	const trimmed = text.trim();
	if (!trimmed) return null;
	return /^\d+(\.\d{1,2})?$/.test(trimmed) ? Math.round(Number(trimmed) * 100) : Number.NaN;
}

/** Amount typed in major units, stored in cents (keeps "29." while typing). */
function PriceInput({
	id,
	value,
	onChange,
}: {
	id: string;
	value: number | null;
	onChange: (cents: number | null) => void;
}) {
	const [text, setText] = useState(() => centsToText(value));
	return (
		<input
			id={id}
			type="text"
			inputMode="decimal"
			placeholder="29"
			value={text}
			onChange={(event) => {
				setText(event.target.value);
				onChange(textToCents(event.target.value));
			}}
			className={`${propertyInputClass} max-w-28`}
		/>
	);
}

/** Comma-separated text ↔ string[] (keeps the trailing comma while typing). */
function TagsInput({
	id,
	value,
	onChange,
}: {
	id: string;
	value: string[];
	onChange: (tags: string[]) => void;
}) {
	const [text, setText] = useState(() => value.join(", "));
	return (
		<input
			id={id}
			type="text"
			placeholder="ai, desktop, open source"
			value={text}
			onChange={(event) => {
				setText(event.target.value);
				onChange(
					event.target.value
						.split(",")
						.map((tag) => tag.trim())
						.filter(Boolean),
				);
			}}
			className={propertyInputClass}
		/>
	);
}

/**
 * Notion-style project page: name + tagline, a property list (URL, type,
 * button, the type's own fields, tags), cover, highlights, extra links, the
 * block editor body, and a sticky save bar. Mirrors PostForm.
 */
export function ProjectForm({
	defaultValues,
	autoSlug,
	confirmKindChange,
	submitLabel,
	onSubmit,
	onDelete,
	draftKey,
	serverUpdatedAt,
}: ProjectFormProps) {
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
	} = useForm<ProjectFormValues, unknown, ProjectInput>({
		resolver: zodResolver(projectInputSchema),
		defaultValues,
	});
	const highlights = useFieldArray({ control, name: "highlights" });
	const links = useFieldArray({ control, name: "links" });

	// ---------- Local draft autosave (this browser only) ----------
	const watched = useWatch({ control });
	const recoverable = useLocalDraft<ProjectFormValues>({ key: draftKey, serverUpdatedAt, isDirty, watched, getValues });
	const [draftChoice, setDraftChoice] = useState<"pending" | "restored" | "discarded">("pending");
	// The editor and the text-backed inputs read their value on mount;
	// restoring a draft remounts them
	const [seed, setSeed] = useState({ key: 0, content: defaultValues.contentJson });

	function restoreDraft(draft: LocalDraft<ProjectFormValues>) {
		reset(draft.values, { keepDefaultValues: true });
		setSeed((current) => ({ key: current.key + 1, content: draft.values.contentJson }));
		setSlugEdited(true);
		setDraftChoice("restored");
	}

	function discardDraft() {
		removeStorage(draftKey);
		setDraftChoice("discarded");
	}

	const [editorHandle, setEditorHandle] = useState<PostEditorHandle | null>(null);
	const formRef = useRef<HTMLFormElement>(null);

	const [slugEdited, setSlugEdited] = useState(!autoSlug);
	const name = useWatch({ control, name: "name" });
	useEffect(() => {
		if (!slugEdited) {
			setValue("slug", slugify(name ?? ""), { shouldValidate: false });
		}
	}, [slugEdited, name, setValue]);

	const kind = useWatch({ control, name: "kind" });
	const pricingModel = useWatch({ control, name: "product.pricingModel" });
	const coverKey = useWatch({ control, name: "coverKey" });
	const group = projectGroup(kind);

	const [saved, setSaved] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [uploading, setUploading] = useState(false);

	useLeaveGuard(isDirty && !isSubmitting && !deleting);
	useSavedNotice(saved, useCallback(() => setSaved(false), []));
	useSaveShortcut(formRef);

	function changeKind(next: ProjectKind) {
		if (next === kind) return;
		if (
			confirmKindChange &&
			!confirm(
				`Move this to ${projectGroup(next).label}? Its address becomes ${projectGroup(next).path}/… (the old link stops working), and only that type's details are kept when you save.`,
			)
		) {
			return;
		}
		setValue("kind", next, { shouldDirty: true });
		// Each type has its own buttons
		const action = getValues("action");
		if (action && !(PROJECT_ACTIONS_BY_KIND[next] as readonly string[]).includes(action)) {
			setValue("action", "", { shouldDirty: true });
		}
	}

	async function uploadCover(event: ChangeEvent<HTMLInputElement>) {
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
			setError("root", { message: `Cover upload failed: ${result.error}` });
			return;
		}
		setValue("coverKey", result.data.key, { shouldDirty: true });
	}

	const submit = handleSubmit(async (input) => {
		setSaved(false);
		// The markdown export is derived at save time (cheap to skip per keystroke)
		const content = editorHandle?.getMarkdown() ?? input.content;
		const result = await onSubmit({ ...input, content });
		if (result) {
			setError(result.field ?? "root", { message: result.error });
			return;
		}
		// Saved values become the new baseline. getValues(), not `input`:
		// input is Zod-transformed ("" → null).
		reset({ ...getValues(), content });
		removeStorage(draftKey);
		setSaved(true);
	});

	async function handleDelete() {
		if (!onDelete || !confirm("Delete this project? This cannot be undone.")) return;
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

	const productErrors = errors.product;
	const workErrors = errors.work;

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
				<DraftBanner
					savedAt={recoverable.savedAt}
					onRestore={() => restoreDraft(recoverable)}
					onDiscard={discardDraft}
				/>
			)}

			<textarea
				rows={1}
				placeholder="Untitled"
				aria-label="Name"
				onKeyDown={(event) => {
					if (event.key === "Enter") event.preventDefault();
				}}
				className="field-sizing-content resize-none border-0 bg-transparent p-0 text-3xl font-semibold italic leading-tight text-neutral-900 placeholder:text-neutral-300 focus:outline-none md:text-4xl dark:text-neutral-100 dark:placeholder:text-neutral-700"
				{...register("name")}
			/>
			{errors.name && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.name.message}</p>}
			<input
				type="text"
				aria-label="Tagline"
				placeholder="A one-line tagline"
				className="mt-2 border-0 bg-transparent p-0 text-[17px] italic text-neutral-500 placeholder:text-neutral-300 focus:outline-none dark:text-neutral-400 dark:placeholder:text-neutral-700"
				{...register("tagline")}
			/>
			{errors.tagline && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.tagline.message}</p>}

			<div className="mt-5 flex flex-col gap-1 border-b border-neutral-100 pb-5 dark:border-neutral-800">
				<PropertyRow label="Type" htmlFor="project-kind">
					<select
						id="project-kind"
						value={kind}
						onChange={(event) => changeKind(event.target.value as ProjectKind)}
						className={selectClass}
					>
						<option value="product">Product</option>
						<option value="work">Selected work</option>
					</select>
				</PropertyRow>

				<PropertyRow label="URL" htmlFor="project-slug" error={errors.slug?.message}>
					<div className="flex items-center">
						<span className="pl-2 font-mono text-xs text-neutral-400">{group.path}/</span>
						<input
							id="project-slug"
							type="text"
							placeholder="project-slug"
							className={`${propertyInputClass} pl-0.5 font-mono text-xs`}
							{...register("slug", { onChange: () => setSlugEdited(true) })}
						/>
					</div>
				</PropertyRow>

				<PropertyRow label="Button" htmlFor="project-action" error={errors.action?.message ?? errors.url?.message}>
					<div className="flex flex-col gap-1 sm:flex-row">
						<select id="project-action" className={`${selectClass} sm:max-w-40`} {...register("action")}>
							<option value="">No button</option>
							{PROJECT_ACTIONS_BY_KIND[kind].map((action) => (
								<option key={action} value={action}>
									{PROJECT_ACTION_LABELS[action]}
								</option>
							))}
						</select>
						<input
							type="url"
							aria-label="Button link"
							placeholder="https://…"
							className={propertyInputClass}
							{...register("url")}
						/>
					</div>
				</PropertyRow>

				{kind === "product" ? (
					<>
						<PropertyRow label="Pricing" htmlFor="project-pricing">
							<select id="project-pricing" className={selectClass} {...register("product.pricingModel")}>
								{PRICING_MODELS.map((model) => (
									<option key={model} value={model}>
										{PRICING_LABELS[model]}
									</option>
								))}
							</select>
						</PropertyRow>
						{pricingModel && PRICED_MODELS.has(pricingModel) && (
							<PropertyRow
								label={pricingModel === "freemium" ? "Paid from" : "Price"}
								htmlFor="project-price"
								error={
									productErrors?.priceCents?.message ??
									productErrors?.currency?.message ??
									productErrors?.billingPeriod?.message
								}
							>
								<div className="flex flex-wrap items-center gap-1">
									<Controller
										control={control}
										name="product.priceCents"
										render={({ field }) => (
											<PriceInput
												key={seed.key}
												id="project-price"
												value={field.value}
												onChange={field.onChange}
											/>
										)}
									/>
									<input
										type="text"
										aria-label="Currency"
										maxLength={3}
										className={`${propertyInputClass} max-w-16 font-mono text-xs uppercase`}
										{...register("product.currency", {
											setValueAs: (value: string) => value.toUpperCase(),
										})}
									/>
									{pricingModel !== "one-time" && (
										<select
											aria-label="Billing period"
											className={`${selectClass} max-w-32`}
											{...register("product.billingPeriod", {
												setValueAs: (value: string | null) => value || null,
											})}
										>
											<option value="">{pricingModel === "subscription" ? "Per…" : "No period"}</option>
											{BILLING_PERIODS.map((period) => (
												<option key={period} value={period}>
													per {period}
												</option>
											))}
										</select>
									)}
								</div>
							</PropertyRow>
						)}
						<PropertyRow label="Inquiries" htmlFor="project-inquiries" error={productErrors?.acceptsInquiries?.message}>
							<label className="flex cursor-pointer items-center gap-2 px-2 py-1 text-sm text-neutral-600 dark:text-neutral-400">
								<input
									id="project-inquiries"
									type="checkbox"
									className="h-4 w-4 rounded border-neutral-300 accent-neutral-900 dark:border-neutral-700 dark:accent-neutral-100"
									{...register("product.acceptsInquiries")}
								/>
								Show “Contact to buy” (team &amp; enterprise inquiries)
							</label>
						</PropertyRow>
						<PropertyRow label="Platforms">
							<Controller
								control={control}
								name="product.platforms"
								render={({ field }) => (
									<div className="flex flex-wrap gap-1.5 px-2 py-1">
										{PLATFORMS.map((platform) => {
											const selected = field.value.includes(platform);
											return (
												<button
													key={platform}
													type="button"
													aria-pressed={selected}
													onClick={() =>
														field.onChange(
															selected
																? field.value.filter((value: Platform) => value !== platform)
																: PLATFORMS.filter(
																		(candidate) =>
																			candidate === platform || field.value.includes(candidate),
																	),
														)
													}
													className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
														selected
															? "border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900"
															: "border-neutral-200 text-neutral-500 hover:border-neutral-400 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-600"
													}`}
												>
													{PLATFORM_LABELS[platform]}
												</button>
											);
										})}
									</div>
								)}
							/>
						</PropertyRow>
						<PropertyRow label="Availability" htmlFor="project-availability">
							<select id="project-availability" className={selectClass} {...register("product.availability")}>
								{AVAILABILITY.map((value) => (
									<option key={value} value={value}>
										{AVAILABILITY_LABELS[value]}
									</option>
								))}
							</select>
						</PropertyRow>
						<PropertyRow label="Version" htmlFor="project-version" error={productErrors?.version?.message}>
							<input
								id="project-version"
								type="text"
								placeholder="1.0"
								className={propertyInputClass}
								{...register("product.version")}
							/>
						</PropertyRow>
						<PropertyRow label="Released" htmlFor="project-released" error={productErrors?.releaseDate?.message}>
							<input
								id="project-released"
								type="date"
								className={propertyInputClass}
								{...register("product.releaseDate")}
							/>
						</PropertyRow>
					</>
				) : (
					<>
						<PropertyRow label="Role" htmlFor="project-role" error={workErrors?.role?.message}>
							<input
								id="project-role"
								type="text"
								placeholder="Design & engineering"
								className={propertyInputClass}
								{...register("work.role")}
							/>
						</PropertyRow>
						<PropertyRow label="Client" htmlFor="project-client" error={workErrors?.client?.message}>
							<input
								id="project-client"
								type="text"
								placeholder="Personal project"
								className={propertyInputClass}
								{...register("work.client")}
							/>
						</PropertyRow>
						<PropertyRow label="Period" htmlFor="project-period" error={workErrors?.period?.message}>
							<input
								id="project-period"
								type="text"
								placeholder="2024 – 2025"
								className={propertyInputClass}
								{...register("work.period")}
							/>
						</PropertyRow>
					</>
				)}

				<PropertyRow label="Tags" htmlFor="project-tags" error={errors.tags?.message ?? errors.tags?.root?.message}>
					<Controller
						control={control}
						name="tags"
						render={({ field }) => (
							<TagsInput key={seed.key} id="project-tags" value={field.value} onChange={field.onChange} />
						)}
					/>
				</PropertyRow>

				<div className="flex items-center gap-2">
					<label htmlFor="project-featured" className={`${propertyLabelClass} pt-0`}>
						Featured
					</label>
					<label className="flex cursor-pointer items-center gap-2 px-2 py-1 text-sm text-neutral-600 dark:text-neutral-400">
						<input
							id="project-featured"
							type="checkbox"
							className="h-4 w-4 rounded border-neutral-300 accent-neutral-900 dark:border-neutral-700 dark:accent-neutral-100"
							{...register("featured")}
						/>
						Show on the home page
						<span className="text-xs text-neutral-400">(once published)</span>
					</label>
				</div>
			</div>

			{/* Cover */}
			<section className="mt-6">
				<h2 className="text-xs font-medium text-neutral-400 dark:text-neutral-500">Cover image</h2>
				<p className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500">
					Shown under the header and in link previews. 1200 × 630 or wider works best.
				</p>
				<div className="mt-3 flex flex-wrap items-center gap-3">
					{coverKey && (
						<img
							src={`/images/${coverKey}`}
							alt="Cover preview"
							className="h-24 rounded-md border border-neutral-100 object-cover dark:border-neutral-800"
						/>
					)}
					<label className={`${smallButtonClass} cursor-pointer border border-neutral-200 dark:border-neutral-800`}>
						{uploading ? "Uploading…" : coverKey ? "Replace" : "Upload"}
						<input
							type="file"
							accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
							className="sr-only"
							disabled={uploading}
							onChange={uploadCover}
						/>
					</label>
					{coverKey && (
						<button
							type="button"
							onClick={() => setValue("coverKey", null, { shouldDirty: true })}
							className={smallButtonClass}
						>
							Remove
						</button>
					)}
				</div>
			</section>

			{/* Highlights */}
			<section className="mt-8">
				<h2 className="text-xs font-medium text-neutral-400 dark:text-neutral-500">Highlights</h2>
				<p className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500">
					2–4 short results shown as a strip, e.g. “10k+” · “monthly users”.
				</p>
				<div className="mt-3 flex flex-col gap-2">
					{highlights.fields.map((item, index) => {
						const itemErrors = errors.highlights?.[index];
						return (
							<div key={item.id}>
								<div className="flex items-center gap-2">
									<input
										type="text"
										aria-label={`Highlight ${index + 1} value`}
										placeholder="10k+"
										maxLength={MAX_HIGHLIGHT_VALUE}
										className={`${propertyInputClass} max-w-28 border-neutral-100 font-semibold dark:border-neutral-800`}
										{...register(`highlights.${index}.value`)}
									/>
									<input
										type="text"
										aria-label={`Highlight ${index + 1} label`}
										placeholder="monthly users"
										maxLength={MAX_HIGHLIGHT_LABEL}
										className={`${propertyInputClass} border-neutral-100 dark:border-neutral-800`}
										{...register(`highlights.${index}.label`)}
									/>
									<button
										type="button"
										onClick={() => highlights.remove(index)}
										aria-label={`Remove highlight ${index + 1}`}
										className={smallButtonClass}
									>
										✕
									</button>
								</div>
								{(itemErrors?.value || itemErrors?.label) && (
									<p className={fieldErrorClass}>{itemErrors.value?.message ?? itemErrors.label?.message}</p>
								)}
							</div>
						);
					})}
					{highlights.fields.length < MAX_HIGHLIGHTS && (
						<button
							type="button"
							onClick={() => highlights.append({ value: "", label: "" })}
							className={`${smallButtonClass} self-start`}
						>
							+ Add highlight
						</button>
					)}
				</div>
			</section>

			{/* Extra links */}
			<section className="mt-8">
				<h2 className="text-xs font-medium text-neutral-400 dark:text-neutral-500">More links</h2>
				<p className="mt-0.5 text-xs text-neutral-400 dark:text-neutral-500">
					Secondary links next to the button: source code, docs, press…
				</p>
				<div className="mt-3 flex flex-col gap-2">
					{links.fields.map((item, index) => {
						const itemErrors = errors.links?.[index];
						return (
							<div key={item.id}>
								<div className="flex items-center gap-2">
									<input
										type="text"
										aria-label={`Link ${index + 1} label`}
										placeholder="Source"
										className={`${propertyInputClass} max-w-32 border-neutral-100 dark:border-neutral-800`}
										{...register(`links.${index}.label`)}
									/>
									<input
										type="url"
										aria-label={`Link ${index + 1} URL`}
										placeholder="https://github.com/…"
										className={`${propertyInputClass} border-neutral-100 dark:border-neutral-800`}
										{...register(`links.${index}.url`)}
									/>
									<button
										type="button"
										onClick={() => links.remove(index)}
										aria-label={`Remove link ${index + 1}`}
										className={smallButtonClass}
									>
										✕
									</button>
								</div>
								{(itemErrors?.label || itemErrors?.url) && (
									<p className={fieldErrorClass}>{itemErrors.label?.message ?? itemErrors.url?.message}</p>
								)}
							</div>
						);
					})}
					{links.fields.length < MAX_LINKS && (
						<button
							type="button"
							onClick={() => links.append({ label: "", url: "" })}
							className={`${smallButtonClass} self-start`}
						>
							+ Add link
						</button>
					)}
				</div>
			</section>

			<div className="mt-8 border-t border-neutral-100 pt-6 dark:border-neutral-800">
				<Controller
					control={control}
					name="contentJson"
					render={({ field }) => (
						<PostEditor
							key={seed.key}
							initialContent={seed.content}
							onChange={field.onChange}
							onReady={setEditorHandle}
							// Editor-made changes become the clean baseline while there
							// are no real edits (see PostForm)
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
				{errors.contentJson && <p className={fieldErrorClass}>{errors.contentJson.message}</p>}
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
					<button type="submit" disabled={isSubmitting || uploading} className={`${primaryButtonClass} px-4 py-2`}>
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
