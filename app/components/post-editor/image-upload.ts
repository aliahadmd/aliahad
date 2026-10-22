import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { apiRequest } from "~/lib/api-client";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

/** Uploads one image to R2 (via /api/admin/images) and returns its public URL. */
export async function uploadImage(file: File): Promise<string> {
	const formData = new FormData();
	formData.append("image", file);
	const result = await apiRequest<{ url: string }>("/api/admin/images", {
		method: "POST",
		body: formData,
	});
	if (!result.ok) {
		throw new Error(result.error);
	}
	return result.data.url;
}

export type UploadState = { pending: number; error: string | null };

type ImageUploadOptions = {
	/** Reports in-flight uploads and the last error, for the editor footer. */
	onStateChange: (state: UploadState) => void;
};

function imageFiles(list: FileList | null | undefined): File[] {
	return [...(list ?? [])].filter((file) => IMAGE_TYPES.includes(file.type));
}

/**
 * Uploads images and inserts them at `pos` (or the current selection), in
 * order. Shared by paste, drop and the "/image" command.
 */
export async function insertUploadedImages(
	editor: Editor,
	files: File[],
	report: ImageUploadOptions["onStateChange"],
	pos?: number,
) {
	let pending = files.length;
	report({ pending, error: null });
	let insertAt = pos;
	for (const file of files) {
		try {
			const src = await uploadImage(file);
			const node = { type: "image", attrs: { src, alt: file.name.replace(/\.[^.]+$/, "") } };
			const chain = editor.chain().focus();
			if (insertAt === undefined) {
				chain.insertContent(node).run();
			} else {
				chain.insertContentAt(insertAt, node).run();
				insertAt += 1;
			}
			report({ pending: --pending, error: null });
		} catch (error) {
			report({
				pending: --pending,
				error: `Couldn't upload ${file.name}: ${error instanceof Error ? error.message : "unknown error"}`,
			});
		}
	}
}

/**
 * Paste or drop image files anywhere in the editor to upload them to R2.
 * (Tiptap's FileHandler does this too, but it is a paid Pro extension.)
 */
export const ImageUpload = Extension.create<ImageUploadOptions>({
	name: "imageUpload",

	addOptions() {
		return { onStateChange: () => {} };
	},

	addProseMirrorPlugins() {
		const editor = this.editor;
		const report = this.options.onStateChange;
		return [
			new Plugin({
				key: new PluginKey("imageUpload"),
				props: {
					handlePaste(_view, event) {
						const files = imageFiles(event.clipboardData?.files);
						if (files.length === 0) return false;
						void insertUploadedImages(editor, files, report);
						return true;
					},
					handleDrop(view, event) {
						const files = imageFiles(event.dataTransfer?.files);
						if (files.length === 0) return false;
						const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
						void insertUploadedImages(editor, files, report, pos);
						return true;
					},
				},
			}),
		];
	},
});
