import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { MermaidDiagram } from "./mermaid-diagram";
import "katex/dist/katex.min.css";

function isMermaidPre(node: { children?: unknown[] } | undefined): boolean {
	const child = node?.children?.[0] as
		| { type?: string; properties?: { className?: unknown } }
		| undefined;
	const className = child?.type === "element" ? child.properties?.className : undefined;
	return Array.isArray(className) && className.includes("language-mermaid");
}

const components: Components = {
	// Unwrap <pre> around mermaid blocks so the diagram isn't styled as code
	pre({ node, children, ...rest }) {
		if (isMermaidPre(node)) {
			return <>{children}</>;
		}
		return <pre {...rest}>{children}</pre>;
	},
	// node is destructured only to keep it off the DOM element
	code({ node: _node, className, children, ...rest }) {
		if (/\blanguage-mermaid\b/.test(className ?? "")) {
			return <MermaidDiagram code={String(children).replace(/\n$/, "")} />;
		}
		return (
			<code className={className} {...rest}>
				{children}
			</code>
		);
	},
};

/**
 * rehype-raw is safe here: content is authored solely by the site admin, and
 * MDXEditor serializes resized images as raw <img> HTML inside the markdown.
 * remark-math + rehype-katex render $…$ / $$…$$ math on the server; mermaid
 * code blocks become client-rendered diagrams.
 */
export function PostBody({ content }: { content: string }) {
	return (
		<div className="prose prose-neutral max-w-none prose-headings:font-semibold prose-a:underline-offset-4 dark:prose-invert">
			<ReactMarkdown
				remarkPlugins={[remarkGfm, remarkMath]}
				rehypePlugins={[rehypeRaw, rehypeKatex]}
				components={components}
			>
				{content}
			</ReactMarkdown>
		</div>
	);
}
