import { useEffect, useRef, type RefObject } from "react";

/**
 * Click-to-zoom for images in a post. Uses a native modal <dialog>
 * (showModal: top layer, focus containment, Esc) instead of a hand-rolled
 * overlay. Any click while open closes it, like Notion.
 *
 * Images inside links (they already go somewhere) and video-embed
 * thumbnails are left alone.
 */
const ZOOMABLE = "img:not(a img):not(.video-embed img):not(.showcase-media img)";

let supportsDisplayTransition: boolean | undefined;

/**
 * Exit animations need `overlay` + discrete `display` transitions (Chromium
 * today). Firefox parses allow-discrete but doesn't honor it for display, so
 * probe the real behavior instead of trusting CSS.supports alone.
 */
function supportsTopLayerExit(): boolean {
	if (!window.CSS?.supports?.("overlay", "auto")) return false;
	if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
	const probe = document.createElement("div");
	probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
	document.body.appendChild(probe);
	void getComputedStyle(probe).display;
	probe.style.display = "none";
	supportsDisplayTransition = getComputedStyle(probe).display === "block";
	probe.remove();
	return supportsDisplayTransition;
}

/** Plays the exit transition (via [data-closing] where needed), then closes. */
async function closeAnimated(dialog: HTMLDialogElement) {
	if (!dialog.open) return;
	if (!supportsTopLayerExit()) {
		dialog.setAttribute("data-closing", "");
		const animations = dialog.getAnimations({ subtree: true });
		if (animations.length > 0) {
			await Promise.race([
				Promise.allSettled(animations.map((animation) => animation.finished)),
				new Promise((resolve) => setTimeout(resolve, 600)),
			]);
		}
		if (!dialog.hasAttribute("data-closing")) return;
		dialog.removeAttribute("data-closing");
	}
	dialog.close();
}

export function ImageLightbox({
	containerRef,
	html,
}: {
	containerRef: RefObject<HTMLElement | null>;
	/** Re-scan when the post content changes */
	html: string;
}) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const imageRef = useRef<HTMLImageElement>(null);
	const captionRef = useRef<HTMLParagraphElement>(null);

	useEffect(() => {
		const container = containerRef.current;
		const dialog = dialogRef.current;
		const zoomed = imageRef.current;
		const caption = captionRef.current;
		if (!container || !dialog || !zoomed || !caption) return;

		// Light dismiss (backdrop) where supported; our click handler covers the rest
		dialog.setAttribute("closedby", "any");

		const images = [...container.querySelectorAll<HTMLImageElement>(ZOOMABLE)];
		let trigger: HTMLImageElement | null = null;

		function open(image: HTMLImageElement) {
			if (!dialog || !zoomed || !caption) return;
			trigger = image;
			// currentSrc: the source actually shown (e.g. a GIF's reduced-motion still)
			zoomed.src = image.currentSrc || image.src;
			zoomed.alt = image.alt;
			caption.textContent = image.alt || image.title || "";
			caption.hidden = !caption.textContent;
			dialog.showModal();
		}

		const cleanups = images.map((image) => {
			image.classList.add("zoomable");
			image.tabIndex = 0;
			image.setAttribute("role", "button");
			image.setAttribute("aria-label", image.alt ? `Enlarge image: ${image.alt}` : "Enlarge image");
			image.setAttribute("aria-haspopup", "dialog");
			const onClick = () => open(image);
			const onKey = (event: KeyboardEvent) => {
				if (event.key === "Enter" || event.key === " ") {
					event.preventDefault();
					open(image);
				}
			};
			image.addEventListener("click", onClick);
			image.addEventListener("keydown", onKey);
			return () => {
				image.removeEventListener("click", onClick);
				image.removeEventListener("keydown", onKey);
				image.classList.remove("zoomable");
				image.removeAttribute("tabindex");
				image.removeAttribute("role");
				image.removeAttribute("aria-label");
				image.removeAttribute("aria-haspopup");
			};
		});

		// Any click while open closes (image, caption, backdrop): no fiddly target
		const onDialogClick = () => void closeAnimated(dialog);
		// Route Esc / light dismiss through the animated close too
		const onCancel = (event: Event) => {
			event.preventDefault();
			void closeAnimated(dialog);
		};
		// Hand focus back to the image that opened it
		const onClose = () => {
			trigger?.focus({ preventScroll: true });
			zoomed.removeAttribute("src");
		};
		dialog.addEventListener("click", onDialogClick);
		dialog.addEventListener("cancel", onCancel);
		dialog.addEventListener("close", onClose);

		return () => {
			for (const cleanup of cleanups) cleanup();
			dialog.removeEventListener("click", onDialogClick);
			dialog.removeEventListener("cancel", onCancel);
			dialog.removeEventListener("close", onClose);
		};
	}, [containerRef, html]);

	return (
		<dialog ref={dialogRef} className="lightbox" aria-label="Enlarged image">
			<figure>
				<img ref={imageRef} alt="" />
				<p ref={captionRef} hidden />
			</figure>
			<button type="button" className="lightbox-close" aria-label="Close">
				×
			</button>
		</dialog>
	);
}
