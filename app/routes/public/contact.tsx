import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useSearchParams } from "react-router";
import type { Route } from "./+types/contact";
import { Field } from "~/components/field";
import { apiRequest } from "~/lib/api-client";
import { issueContactToken } from "~/lib/contact.server";
import { cloudflareContext } from "~/lib/context.server";
import { productDetails } from "~/lib/project-details";
import { projectPath } from "~/lib/project-groups";
import { findPublicLayoutData, usePublicLayoutData } from "~/lib/public-layout";
import {
	contactInputSchema,
	TEAM_SIZES,
	type ContactFormValues,
	type ContactInput,
} from "~/lib/schemas";
import { canonicalTags } from "~/lib/seo";
import { inputClass, primaryButtonClass } from "~/lib/styles";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	// Signed render time: the API drops instant (bot) submits and stale forms
	return { token: await issueContactToken(env.SESSION_SECRET) };
}

// Fresh token per visit; never cache the HTML
export function headers() {
	return { "Cache-Control": "private, no-store" };
}

export function meta({ matches }: Route.MetaArgs) {
	const layout = findPublicLayoutData(matches);
	const name = layout?.settings.displayName;
	const title = name ? `Contact — ${name}` : "Contact";
	const description = "Questions, licensing and team pricing: send a message.";
	return [
		{ title },
		{ name: "description", content: description },
		{ property: "og:title", content: title },
		{ property: "og:description", content: description },
		{ property: "og:type", content: "website" },
		...(layout ? canonicalTags(layout.origin, "/contact") : []),
	];
}

export default function Contact({ loaderData }: Route.ComponentProps) {
	const { projects } = usePublicLayoutData();
	// ?product=<slug> from a product's "Contact to buy" button; only products
	// that take inquiries count
	const [searchParams] = useSearchParams();
	const productSlug = searchParams.get("product");
	const product =
		projects.find(
			(project) =>
				project.kind === "product" &&
				project.slug === productSlug &&
				productDetails(project.details).acceptsInquiries,
		) ?? null;
	// ?sent=1 / ?error=… come back from a form post made before hydration
	// (workers/api/contact.ts); after hydration the form posts JSON instead
	const [sent, setSent] = useState(searchParams.get("sent") === "1");
	const returnedError = searchParams.get("error");

	const {
		formState: { errors, isSubmitting },
		handleSubmit,
		register,
		setError,
	} = useForm<ContactFormValues, unknown, ContactInput>({
		resolver: zodResolver(contactInputSchema),
		defaultValues: {
			name: "",
			email: "",
			company: "",
			teamSize: "",
			message: "",
			product: null,
			website: "",
			token: loaderData.token,
		},
	});

	const submit = handleSubmit(async (input) => {
		const result = await apiRequest("/api/contact", {
			method: "POST",
			json: { ...input, product: product?.slug ?? null },
		});
		if (!result.ok) {
			setError("root", { message: result.error });
			return;
		}
		setSent(true);
	});

	if (sent) {
		return (
			<main>
				<h1 className="editorial-heading text-3xl">Thanks — message sent</h1>
				<p className="mt-4 text-[15px] text-neutral-600 dark:text-neutral-300">
					You’ll get a reply at the email address you gave.
				</p>
				<Link
					to={product ? projectPath(product) : "/"}
					className="mt-8 inline-block font-mono text-xs text-neutral-400 transition-colors hover:text-neutral-700 dark:text-neutral-500 dark:hover:text-neutral-200"
				>
					← Back to {product ? product.name : "home"}
				</Link>
			</main>
		);
	}

	return (
		<main>
			<h1 className="editorial-heading text-3xl">
				{product ? `Get ${product.name}` : "Contact"}
			</h1>
			<p className="mt-3 text-[15px] italic text-neutral-500 dark:text-neutral-400">
				{product
					? "Tell me about your team and how you'd use it — I'll reply with pricing and next steps."
					: "Questions, licensing or team pricing — send a message and I'll reply by email."}
			</p>

			{/* method/action: a submit before hydration must POST, never GET (a
			    GET would put the visitor's details in the URL) */}
			<form method="post" action="/api/contact" onSubmit={submit} noValidate className="mt-10 flex flex-col gap-5">
				<input type="hidden" defaultValue={loaderData.token} {...register("token")} />
				<input type="hidden" name="product" value={product?.slug ?? ""} />
				{!errors.root && returnedError && (
					<p
						role="alert"
						className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
					>
						{returnedError === "expired"
							? "This form has expired. Reload the page and try again."
							: "Please check the form and try again."}
					</p>
				)}
				{errors.root && (
					<p
						role="alert"
						className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
					>
						{errors.root.message}
					</p>
				)}

				<div className="grid gap-5 sm:grid-cols-2">
					<Field label="Name" error={errors.name?.message}>
						<input type="text" autoComplete="name" className={`${inputClass} mt-1`} {...register("name")} />
					</Field>
					<Field label="Email" error={errors.email?.message}>
						<input
							type="email"
							autoComplete="email"
							className={`${inputClass} mt-1`}
							{...register("email")}
						/>
					</Field>
					<Field label="Company" hint="optional" error={errors.company?.message}>
						<input
							type="text"
							autoComplete="organization"
							className={`${inputClass} mt-1`}
							{...register("company")}
						/>
					</Field>
					<Field label="Team size" hint="optional" error={errors.teamSize?.message}>
						<select className={`${inputClass} mt-1`} {...register("teamSize")}>
							<option value="">—</option>
							{TEAM_SIZES.map((size) => (
								<option key={size} value={size}>
									{size}
								</option>
							))}
						</select>
					</Field>
				</div>

				<Field label="Message" error={errors.message?.message}>
					<textarea rows={7} className={`${inputClass} mt-1`} {...register("message")} />
				</Field>

				{/* Honeypot: hidden from people and assistive tech, filled by bots */}
				<div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
					<label>
						Website
						<input type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
					</label>
				</div>

				<div className="flex flex-wrap items-center gap-4">
					<button type="submit" disabled={isSubmitting} className={`${primaryButtonClass} px-4 py-2`}>
						{isSubmitting ? "Sending…" : "Send message"}
					</button>
					<p className="text-xs text-neutral-400 dark:text-neutral-500">
						Your details are only used to reply to you.
					</p>
				</div>
			</form>
		</main>
	);
}
