import { useEffect, useRef } from "react";
import { embedPlayerUrl, type EmbedProvider } from "~/lib/embeds";
import { ImageLightbox } from "./image-lightbox";
import { useTheme } from "~/lib/theme";
import "katex/dist/katex.min.css";

// Placeholder class emitted by ~/lib/editor/render.server for mermaid code blocks
const MERMAID_SELECTOR = ".mermaid-diagram[data-source]";

let renderCount = 0;

// Keep in sync with the showcase breakpoint in app.css
const SHOWCASE_PINNED_QUERY = "(min-width: 1024px)";

/**
 * Renders post HTML produced on the server (renderPostHtml). Everything here
 * is progressive enhancement after hydration: Mermaid diagrams (re-rendered
 * on theme change), Media Chrome players, click-to-load embeds, code copy
 * buttons, pinned showcase media, and click-to-zoom images.
 */
export function PostBody({ html }: { html: string }) {
	const ref = useRef<HTMLDivElement>(null);
	const { resolvedTheme } = useTheme();

	useEffect(() => {
		const blocks = ref.current?.querySelectorAll<HTMLElement>(MERMAID_SELECTOR);
		if (!blocks?.length) return;
		let cancelled = false;
		(async () => {
			const mermaid = (await import("mermaid")).default;
			mermaid.initialize({
				startOnLoad: false,
				securityLevel: "strict",
				// Throw on bad input instead of drawing Mermaid's error graphic
				suppressErrorRendering: true,
				theme: resolvedTheme === "dark" ? "dark" : "default",
			});
			for (const block of blocks) {
				const source = block.dataset.source ?? "";
				try {
					const { svg } = await mermaid.render(`mermaid-${++renderCount}`, source);
					if (cancelled) return;
					block.innerHTML = svg;
					block.classList.add("my-6", "flex", "justify-center", "overflow-x-auto");
				} catch (error) {
					// Invalid diagram source: keep showing the code fallback
					console.warn("Mermaid:", error);
				}
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [html, resolvedTheme]);

	// Audio/video: register Media Chrome's elements (only on pages that have
	// media) and hand control to them; until then native controls work.
	useEffect(() => {
		const players = ref.current?.querySelectorAll("media-controller");
		if (!players?.length) return;
		let cancelled = false;
		void import("media-chrome").then(() => {
			if (cancelled) return;
			for (const media of ref.current?.querySelectorAll("media-controller video, media-controller audio") ?? []) {
				media.removeAttribute("controls");
			}
		});
		return () => {
			cancelled = true;
		};
	}, [html]);

	// "Copy" on highlighted code blocks (needs JS + clipboard, so added here)
	useEffect(() => {
		const figures = ref.current?.querySelectorAll<HTMLElement>("figure.code-block");
		if (!figures?.length || !navigator.clipboard) return;
		const buttons: HTMLButtonElement[] = [];
		for (const figure of figures) {
			const code = figure.querySelector("pre");
			if (!code || figure.querySelector(".code-copy")) continue;
			const button = document.createElement("button");
			button.type = "button";
			button.className = "code-copy";
			button.textContent = "Copy";
			button.setAttribute("aria-label", "Copy code");
			button.addEventListener("click", async () => {
				try {
					await navigator.clipboard.writeText(code.innerText);
					button.textContent = "Copied";
				} catch {
					button.textContent = "Press ⌘C";
				}
				window.setTimeout(() => {
					button.textContent = "Copy";
				}, 1500);
			});
			figure.appendChild(button);
			buttons.push(button);
		}
		return () => {
			for (const button of buttons) button.remove();
		};
	}, [html]);

	// Showcases: pin the media column on wide screens and crossfade it to the
	// step crossing the middle of the viewport. Without this (no JS, phones)
	// the steps simply stack, each with its own media.
	useEffect(() => {
		const showcases = [...(ref.current?.querySelectorAll<HTMLElement>("[data-showcase]") ?? [])];
		if (showcases.length === 0 || !("IntersectionObserver" in window)) return;
		const wide = window.matchMedia(SHOWCASE_PINNED_QUERY);
		const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
		const cleanups: (() => void)[] = [];
		for (const showcase of showcases) {
			const steps = [...showcase.querySelectorAll<HTMLElement>(".showcase-step")];
			const slides = [...showcase.querySelectorAll<HTMLElement>(".showcase-slide")];
			if (slides.length === 0) continue;
			let active = 0;
			let visible = false;
			const sync = () => {
				// A step without media keeps showing the previous step's
				const slide =
					[...slides].reverse().find((candidate) => Number(candidate.dataset.step) <= active) ?? slides[0];
				steps.forEach((step, index) => step.classList.toggle("is-active", index === active));
				for (const candidate of slides) {
					const current = candidate === slide;
					candidate.classList.toggle("is-active", current);
					// Muted loops play only while seen, pinned and motion is welcome
					const video = candidate.querySelector("video");
					if (!video) continue;
					if (current && visible && wide.matches && !reducedMotion.matches) {
						video.play().catch(() => {});
					} else {
						video.pause();
					}
				}
			};
			// The active step is the last one whose top has passed the middle of
			// the viewport, read from geometry rather than from which entry fired:
			// a jump (anchor, End key, restored scroll) can skip steps entirely
			const pick = () => {
				const middle = window.innerHeight / 2;
				active = 0;
				steps.forEach((step, index) => {
					if (step.getBoundingClientRect().top <= middle) active = index;
				});
			};
			const stepObserver = new IntersectionObserver(
				() => {
					pick();
					sync();
				},
				// Fires as steps cross a thin line across the middle of the viewport
				{ rootMargin: "-50% 0px -50% 0px" },
			);
			const viewObserver = new IntersectionObserver(([entry]) => {
				visible = entry.isIntersecting;
				pick();
				sync();
			});
			for (const step of steps) stepObserver.observe(step);
			viewObserver.observe(showcase);
			wide.addEventListener("change", sync);
			reducedMotion.addEventListener("change", sync);
			showcase.classList.add("is-enhanced");
			sync();
			cleanups.push(() => {
				stepObserver.disconnect();
				viewObserver.disconnect();
				wide.removeEventListener("change", sync);
				reducedMotion.removeEventListener("change", sync);
				showcase.classList.remove("is-enhanced");
			});
		}
		return () => {
			for (const cleanup of cleanups) cleanup();
		};
	}, [html]);

	// YouTube/Vimeo facades: swap the thumbnail for the player on click, so
	// nothing loads from the provider until the reader asks for it.
	useEffect(() => {
		const container = ref.current;
		if (!container) return;
		const onClick = (event: MouseEvent) => {
			if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) {
				return; // let modified clicks open the watch page normally
			}
			const facade = (event.target as Element).closest<HTMLAnchorElement>("a.video-embed");
			if (!facade) return;
			const provider = facade.dataset.embedProvider as EmbedProvider | undefined;
			const id = facade.dataset.embedId;
			if (!provider || !id) return;
			event.preventDefault();
			const iframe = document.createElement("iframe");
			iframe.src = embedPlayerUrl({ provider, id });
			iframe.title = facade.getAttribute("aria-label")?.replace(/^Play: /, "") ?? "Video";
			iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
			iframe.allowFullscreen = true;
			iframe.className = "video-embed-frame";
			facade.replaceWith(iframe);
			iframe.focus();
		};
		container.addEventListener("click", onClick);
		return () => container.removeEventListener("click", onClick);
	}, [html]);

	return (
		<>
			<div
				ref={ref}
				className="prose prose-neutral max-w-none prose-headings:font-semibold prose-a:underline-offset-4 dark:prose-invert [&_.mermaid-diagram_svg]:h-auto [&_.mermaid-diagram_svg]:max-w-full"
				dangerouslySetInnerHTML={{ __html: html }}
			/>
			<ImageLightbox containerRef={ref} html={html} />
		</>
	);
}
