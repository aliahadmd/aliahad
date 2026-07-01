import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";

/**
 * rehype-raw is safe here: content is authored solely by the site admin, and
 * MDXEditor serializes resized images as raw <img> HTML inside the markdown.
 */
export function PostBody({ content }: { content: string }) {
	return (
		<div className="prose prose-neutral max-w-none prose-headings:font-semibold prose-a:underline-offset-4 dark:prose-invert">
			<ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
				{content}
			</ReactMarkdown>
		</div>
	);
}
