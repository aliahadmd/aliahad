import {
	BlockTypeSelect,
	BoldItalicUnderlineToggles,
	codeBlockPlugin,
	codeMirrorPlugin,
	CreateLink,
	diffSourcePlugin,
	DiffSourceToggleWrapper,
	headingsPlugin,
	imagePlugin,
	InsertCodeBlock,
	InsertImage,
	InsertThematicBreak,
	linkDialogPlugin,
	linkPlugin,
	listsPlugin,
	ListsToggle,
	markdownShortcutPlugin,
	MDXEditor,
	quotePlugin,
	thematicBreakPlugin,
	toolbarPlugin,
	UndoRedo,
} from "@mdxeditor/editor";
import "@mdxeditor/editor/style.css";
import { useTheme } from "~/lib/theme";

async function uploadImage(image: File): Promise<string> {
	const formData = new FormData();
	formData.append("image", image);
	const res = await fetch("/api/admin/images", { method: "POST", body: formData });
	if (!res.ok) {
		const body = (await res.json().catch(() => null)) as { error?: string } | null;
		throw new Error(body?.error ?? "Upload failed");
	}
	const { url } = (await res.json()) as { url: string };
	return url;
}

export default function MarkdownEditorImpl({
	markdown,
	onChange,
}: {
	markdown: string;
	onChange: (value: string) => void;
}) {
	// MDXEditor ships its own dark styles behind the .dark-theme class
	const { resolvedTheme } = useTheme();
	return (
		<MDXEditor
			markdown={markdown}
			onChange={onChange}
			onError={(payload) => console.warn("MDXEditor:", payload)}
			className={resolvedTheme === "dark" ? "dark-theme" : undefined}
			contentEditableClassName="prose prose-neutral max-w-none min-h-72 focus:outline-none dark:prose-invert"
			plugins={[
				headingsPlugin(),
				listsPlugin(),
				quotePlugin(),
				thematicBreakPlugin(),
				linkPlugin(),
				linkDialogPlugin(),
				imagePlugin({ imageUploadHandler: uploadImage }),
				codeBlockPlugin({ defaultCodeBlockLanguage: "txt" }),
				codeMirrorPlugin({
					codeBlockLanguages: {
						txt: "Plain text",
						ts: "TypeScript",
						tsx: "TSX",
						js: "JavaScript",
						css: "CSS",
						html: "HTML",
						bash: "Bash",
						json: "JSON",
						sql: "SQL",
						python: "Python",
						mermaid: "Mermaid diagram",
						latex: "LaTeX",
					},
				}),
				diffSourcePlugin({ viewMode: "rich-text" }),
				markdownShortcutPlugin(),
				toolbarPlugin({
					toolbarContents: () => (
						<DiffSourceToggleWrapper>
							<UndoRedo />
							<BoldItalicUnderlineToggles />
							<BlockTypeSelect />
							<ListsToggle />
							<CreateLink />
							<InsertImage />
							<InsertCodeBlock />
							<InsertThematicBreak />
						</DiffSourceToggleWrapper>
					),
				}),
			]}
		/>
	);
}
