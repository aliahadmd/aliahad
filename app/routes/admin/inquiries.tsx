import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/inquiries";
import type { Inquiry, InquiryStatus } from "../../../database/schema";
import { apiRequest } from "~/lib/api-client";
import { cloudflareContext } from "~/lib/context.server";
import { listInquiries } from "~/lib/data/inquiries.server";
import { getDb } from "~/lib/db.server";
import { formatDate } from "~/lib/format";
import { draftTime } from "~/lib/use-form-guards";
import { useHydrated } from "~/lib/use-hydrated";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	return { inquiries: await listInquiries(getDb(env)) };
}

export function meta() {
	return [{ title: "Inquiries — Admin" }];
}

const FILTERS: { value: InquiryStatus; label: string }[] = [
	{ value: "new", label: "New" },
	{ value: "replied", label: "Replied" },
	{ value: "archived", label: "Archived" },
];

/** Opens the admin's mail app with the reply addressed and the message quoted. */
function replyHref(inquiry: Inquiry): string {
	const subject = `Re: ${inquiry.projectName ?? "your message"}`;
	const quoted = inquiry.message
		.split("\n")
		.map((line) => `> ${line}`)
		.join("\n");
	const body = `Hi ${inquiry.name.split(" ")[0]},\n\n\n\n${quoted}`;
	return `mailto:${encodeURIComponent(inquiry.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

const actionClass =
	"rounded-md px-2.5 py-1 text-xs font-medium text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-neutral-100";

export default function Inquiries({ loaderData }: Route.ComponentProps) {
	const { inquiries } = loaderData;
	const revalidator = useRevalidator();
	const [filter, setFilter] = useState<InquiryStatus>("new");
	const [error, setError] = useState<string | null>(null);
	// Local date + time needs the browser's zone; the server render shows the UTC date
	const hydrated = useHydrated();
	const visible = inquiries.filter((inquiry) => inquiry.status === filter);

	async function setStatus(inquiry: Inquiry, status: InquiryStatus) {
		const result = await apiRequest(`/api/admin/inquiries/${inquiry.id}/status`, {
			method: "PUT",
			json: { status },
		});
		setError(result.ok ? null : `Failed to update the message from ${inquiry.name}: ${result.error}`);
		if (result.ok) revalidator.revalidate();
	}

	async function remove(inquiry: Inquiry) {
		if (!confirm(`Delete the message from ${inquiry.name}? This cannot be undone.`)) return;
		const result = await apiRequest(`/api/admin/inquiries/${inquiry.id}`, { method: "DELETE" });
		setError(result.ok ? null : `Failed to delete the message: ${result.error}`);
		if (result.ok) revalidator.revalidate();
	}

	return (
		<main>
			<h1 className="text-lg font-bold">Inquiries</h1>
			<p className="mt-2 text-xs text-neutral-400">
				Messages from the contact form and “Contact to buy” buttons. Each also arrives by email; reply
				from your mail app, then mark it replied.
			</p>

			<div role="tablist" aria-label="Filter" className="mt-6 flex gap-1">
				{FILTERS.map(({ value, label }) => {
					const total = inquiries.filter((inquiry) => inquiry.status === value).length;
					return (
						<button
							key={value}
							type="button"
							role="tab"
							aria-selected={filter === value}
							onClick={() => setFilter(value)}
							className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
								filter === value
									? "bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
									: "text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
							}`}
						>
							{label}
							<span className="ml-1.5 text-xs text-neutral-400">{total}</span>
						</button>
					);
				})}
			</div>

			{error && (
				<p
					role="alert"
					className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
				>
					{error}
				</p>
			)}

			{visible.length === 0 ? (
				<p className="mt-8 text-sm text-neutral-400">
					{filter === "new" ? "No new messages." : "Nothing here."}
				</p>
			) : (
				<ul className="mt-6 space-y-4">
					{visible.map((inquiry) => (
						<li
							key={inquiry.id}
							className="rounded-lg border border-neutral-100 p-4 dark:border-neutral-800"
						>
							<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
								<p className="text-sm">
									<span className="font-medium text-neutral-900 dark:text-neutral-100">{inquiry.name}</span>
									<a
										href={`mailto:${inquiry.email}`}
										className="ml-2 text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
									>
										{inquiry.email}
									</a>
								</p>
								<time
									dateTime={inquiry.createdAt.toISOString()}
									className="font-mono text-xs text-neutral-400"
								>
									{hydrated ? draftTime.format(inquiry.createdAt) : formatDate(inquiry.createdAt)}
								</time>
							</div>
							<p className="mt-1 font-mono text-xs text-neutral-400 dark:text-neutral-500">
								{[
									inquiry.projectName ? `About ${inquiry.projectName}` : "General",
									inquiry.company,
									inquiry.teamSize ? `Team ${inquiry.teamSize}` : null,
								]
									.filter(Boolean)
									.join(" · ")}
							</p>
							<p className="mt-3 whitespace-pre-wrap text-sm text-neutral-700 dark:text-neutral-300">
								{inquiry.message}
							</p>
							<div className="mt-4 flex flex-wrap items-center gap-1">
								<a
									href={replyHref(inquiry)}
									onClick={() => {
										if (inquiry.status === "new") void setStatus(inquiry, "replied");
									}}
									className="rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
								>
									Reply by email
								</a>
								{inquiry.status !== "replied" && (
									<button type="button" onClick={() => setStatus(inquiry, "replied")} className={actionClass}>
										Mark replied
									</button>
								)}
								{inquiry.status !== "archived" && (
									<button type="button" onClick={() => setStatus(inquiry, "archived")} className={actionClass}>
										Archive
									</button>
								)}
								{inquiry.status !== "new" && (
									<button type="button" onClick={() => setStatus(inquiry, "new")} className={actionClass}>
										Mark new
									</button>
								)}
								<button
									type="button"
									onClick={() => remove(inquiry)}
									className="ml-auto rounded-md px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950"
								>
									Delete
								</button>
							</div>
						</li>
					))}
				</ul>
			)}
			<p className="mt-10 text-xs text-neutral-400">
				Turn on “Contact to buy” per product in <Link to="/admin/projects" className="underline">Projects</Link>.
			</p>
		</main>
	);
}
