import { useEffect, useMemo, type RefObject } from "react";
import { useBlocker } from "react-router";
import { SAVED_NOTICE_MS } from "./site";
import { readStorage, writeStorage } from "./storage";
import { useHydrated } from "./use-hydrated";

/**
 * Shared behaviour of the full-page editors (posts, projects): unsaved-edit
 * guards, ⌘S, the transient "Saved" notice and the browser-local draft.
 */

const UNSAVED_WARNING = "You have unsaved changes. Leave without saving?";

/** Confirm before leaving with unsaved edits: in-app navigation and tab close/reload. */
export function useLeaveGuard(active: boolean) {
	const blocker = useBlocker(active);
	useEffect(() => {
		if (blocker.state !== "blocked") return;
		if (window.confirm(UNSAVED_WARNING)) {
			blocker.proceed();
		} else {
			blocker.reset();
		}
	}, [blocker]);
	useEffect(() => {
		if (!active) return;
		const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", onBeforeUnload);
		return () => window.removeEventListener("beforeunload", onBeforeUnload);
	}, [active]);
}

/** ⌘S / Ctrl+S submits the form instead of opening the browser's "Save page" dialog. */
export function useSaveShortcut(formRef: RefObject<HTMLFormElement | null>) {
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
				event.preventDefault();
				formRef.current?.requestSubmit();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [formRef]);
}

/** Clears a "Saved ✓" flag after a moment. */
export function useSavedNotice(saved: boolean, clear: () => void) {
	useEffect(() => {
		if (!saved) return;
		const id = window.setTimeout(clear, SAVED_NOTICE_MS);
		return () => window.clearTimeout(id);
	}, [saved, clear]);
}

const DRAFT_AUTOSAVE_MS = 800;
const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export type LocalDraft<T> = { savedAt: number; values: T };

/** A stored draft newer than the server copy (and not stale), if any. */
function readDraft<T>(key: string, serverUpdatedAt = 0): LocalDraft<T> | null {
	try {
		const draft = JSON.parse(readStorage(key) ?? "null") as LocalDraft<T> | null;
		if (!draft?.values || typeof draft.savedAt !== "number") return null;
		if (draft.savedAt <= serverUpdatedAt || Date.now() - draft.savedAt > DRAFT_MAX_AGE_MS) return null;
		return draft;
	} catch {
		return null;
	}
}

/**
 * Local draft autosave, kept in this browser only: autosaving to the server
 * could publish half-finished edits of a live page, so restoring is always
 * an explicit choice. Returns the recoverable draft found on mount.
 */
export function useLocalDraft<T>({
	key,
	serverUpdatedAt,
	isDirty,
	watched,
	getValues,
}: {
	key: string;
	serverUpdatedAt?: number;
	isDirty: boolean;
	/** Anything that changes on every edit (useWatch result) */
	watched: unknown;
	getValues: () => T;
}): LocalDraft<T> | null {
	const hydrated = useHydrated();
	const recoverable = useMemo(
		() => (hydrated ? readDraft<T>(key, serverUpdatedAt) : null),
		[hydrated, key, serverUpdatedAt],
	);
	useEffect(() => {
		if (!isDirty) return;
		const id = window.setTimeout(() => {
			writeStorage(key, JSON.stringify({ savedAt: Date.now(), values: getValues() } satisfies LocalDraft<T>));
		}, DRAFT_AUTOSAVE_MS);
		return () => window.clearTimeout(id);
	}, [watched, isDirty, key, getValues]);
	return recoverable;
}

export const draftTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
