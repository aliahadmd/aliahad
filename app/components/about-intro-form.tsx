import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useRevalidator } from "react-router";
import { DraftBanner } from "~/components/draft-banner";
import { PostEditor, type PostEditorHandle } from "~/components/post-editor";
import { apiRequest } from "~/lib/api-client";
import type { StoredContent } from "~/lib/editor/format";
import { removeStorage } from "~/lib/storage";
import { primaryButtonClass } from "~/lib/styles";
import {
	draftTime,
	useLeaveGuard,
	useLocalDraft,
	useSavedNotice,
	useSaveShortcut,
	type LocalDraft,
} from "~/lib/use-form-guards";
import { useHydrated } from "~/lib/use-hydrated";

/** Browser-local autosave (crash protection); the server draft is the real one. */
const LOCAL_DRAFT_KEY = "about-intro-draft";
/** The public About page showing the saved draft (admin only; see routes/public/about). */
const PREVIEW_URL = "/about?preview=draft";

const secondaryButtonClass =
	"rounded-md border border-neutral-200 px-3 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-900";

type AboutIntroFormProps = {
	published: StoredContent | null;
	/** Unpublished edits saved on the server, if any */
	draft: StoredContent | null;
	draftSavedAt: number | null;
	publishedAt: number | null;
};

/**
 * The About intro as a full-page editor, like posts, with a draft workflow
 * suited to a page that is always live: ⌘S saves a server draft (not
 * public), Preview opens /about with the draft (admin only), Publish makes
 * it live, Discard goes back to the published version.
 */
export function AboutIntroForm({ published, draft, draftSavedAt, publishedAt }: AboutIntroFormProps) {
	const revalidator = useRevalidator();
	const hydrated = useHydrated();
	const formRef = useRef<HTMLFormElement>(null);

	// The editor reads its content on mount; restoring/discarding remounts it
	const [seed, setSeed] = useState({ key: 0, content: draft ?? published });
	const [content, setContent] = useState<StoredContent | null>(draft ?? published);
	// What the server holds (draft or published), as normalized by the editor
	const [baseline, setBaseline] = useState<string | null>(null);
	const [editorHandle, setEditorHandle] = useState<PostEditorHandle | null>(null);
	const [hasDraft, setHasDraft] = useState(draft !== null);
	const [savedAt, setSavedAt] = useState(draftSavedAt);
	const [busy, setBusy] = useState<"draft" | "publish" | "discard" | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const dirty = baseline !== null && content !== null && JSON.stringify(content) !== baseline;

	// ---------- Local autosave (this browser only) ----------
	const contentRef = useRef(content);
	useEffect(() => {
		contentRef.current = content;
	}, [content]);
	const getValues = useCallback(() => contentRef.current, []);
	const recoverable = useLocalDraft<StoredContent | null>({
		key: LOCAL_DRAFT_KEY,
		serverUpdatedAt: Math.max(draftSavedAt ?? 0, publishedAt ?? 0),
		isDirty: dirty,
		watched: content,
		getValues,
	});
	const [localChoice, setLocalChoice] = useState<"pending" | "done">("pending");

	useLeaveGuard(dirty && busy === null);
	useSavedNotice(notice !== null, useCallback(() => setNotice(null), []));
	useSaveShortcut(formRef);

	/** Replaces the document; `rebaseline` when it becomes the server state again. */
	function load(next: StoredContent | null, rebaseline: boolean) {
		if (rebaseline) setBaseline(null);
		setSeed((current) => ({ key: current.key + 1, content: next }));
		setContent(next);
	}

	function restoreLocal(local: LocalDraft<StoredContent | null>) {
		// The server copy stays the baseline, so the restored edits count as unsaved
		load(local.values, false);
		setLocalChoice("done");
	}

	async function saveDraft(): Promise<boolean> {
		if (!content) return false;
		setBusy("draft");
		setError(null);
		const result = await apiRequest<{ savedAt: number }>("/api/admin/about/draft", {
			method: "PUT",
			json: { aboutJson: content },
		});
		setBusy(null);
		if (!result.ok) {
			setError(`Couldn't save the draft: ${result.error}`);
			return false;
		}
		setBaseline(JSON.stringify(content));
		setHasDraft(true);
		setSavedAt(result.data.savedAt);
		removeStorage(LOCAL_DRAFT_KEY);
		setNotice("Draft saved ✓");
		return true;
	}

	async function preview() {
		// Opened now (inside the click) so popup blockers allow it; pointed at
		// the preview once the latest edits are saved
		const tab = window.open("about:blank", "_blank");
		if (dirty && !(await saveDraft())) {
			tab?.close();
			return;
		}
		if (tab) {
			tab.opener = null;
			tab.location.href = PREVIEW_URL;
		} else {
			window.open(PREVIEW_URL, "_blank", "noopener");
		}
	}

	async function publish() {
		if (!content) return;
		setBusy("publish");
		setError(null);
		const result = await apiRequest("/api/admin/about", {
			method: "PUT",
			json: { about: editorHandle?.getMarkdown() ?? "", aboutJson: content },
		});
		setBusy(null);
		if (!result.ok) {
			setError(`Couldn't publish: ${result.error}`);
			return;
		}
		setBaseline(JSON.stringify(content));
		setHasDraft(false);
		setSavedAt(null);
		removeStorage(LOCAL_DRAFT_KEY);
		setNotice("Published ✓");
		revalidator.revalidate();
	}

	async function discard() {
		if (!confirm("Discard your unpublished changes and go back to the live intro?")) return;
		if (hasDraft) {
			setBusy("discard");
			const result = await apiRequest("/api/admin/about/draft", { method: "DELETE" });
			setBusy(null);
			if (!result.ok) {
				setError(`Couldn't discard the draft: ${result.error}`);
				return;
			}
		}
		setHasDraft(false);
		setSavedAt(null);
		removeStorage(LOCAL_DRAFT_KEY);
		load(published, true);
	}

	let status: string;
	if (dirty) status = "Unsaved changes · ⌘S saves a draft";
	else if (hasDraft) status = savedAt && hydrated ? `Draft saved ${draftTime.format(savedAt)} · not published` : "Draft · not published";
	else status = "Published";

	return (
		<form
			ref={formRef}
			onSubmit={(event) => {
				event.preventDefault();
				void saveDraft();
			}}
			className="flex flex-col"
		>
			{error && (
				<p
					role="alert"
					className="mb-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
				>
					{error}
				</p>
			)}

			{recoverable && localChoice === "pending" && (
				<DraftBanner
					savedAt={recoverable.savedAt}
					onRestore={() => restoreLocal(recoverable)}
					onDiscard={() => {
						removeStorage(LOCAL_DRAFT_KEY);
						setLocalChoice("done");
					}}
				/>
			)}

			<PostEditor
				key={seed.key}
				initialContent={seed.content}
				onChange={setContent}
				onReady={setEditorHandle}
				// Editor-made normalization is the clean baseline, not an edit
				onNormalized={(normalized) => {
					setContent(normalized);
					setBaseline((current) => current ?? JSON.stringify(normalized));
				}}
			/>

			<div className="sticky bottom-0 z-20 -mx-6 mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 bg-white/90 px-6 py-3 backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-950/90">
				<div className="flex flex-wrap items-center gap-2">
					<button type="submit" disabled={busy !== null || !dirty} className={secondaryButtonClass}>
						{busy === "draft" ? "Saving…" : "Save draft"}
					</button>
					<button
						type="button"
						onClick={preview}
						disabled={busy !== null || (!dirty && !hasDraft)}
						title={!dirty && !hasDraft ? "Nothing unpublished to preview" : "Open the About page with this draft"}
						className={secondaryButtonClass}
					>
						Preview ↗
					</button>
					<button
						type="button"
						onClick={publish}
						disabled={busy !== null || (!dirty && !hasDraft)}
						className={`${primaryButtonClass} px-4 py-2`}
					>
						{busy === "publish" ? "Publishing…" : "Publish"}
					</button>
					<span className="hidden text-xs text-neutral-400 sm:inline" aria-live="polite">
						{notice ? <span className="text-emerald-600 dark:text-emerald-400">{notice}</span> : status}
					</span>
				</div>
				<div className="flex items-center gap-3">
					<Link
						to="/about"
						target="_blank"
						className="text-sm text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
					>
						View live ↗
					</Link>
					{(hasDraft || dirty) && (
						<button
							type="button"
							onClick={discard}
							disabled={busy !== null}
							className="text-sm font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 dark:text-rose-400 dark:hover:text-rose-300"
						>
							{busy === "discard" ? "Discarding…" : "Discard draft"}
						</button>
					)}
				</div>
			</div>
		</form>
	);
}
