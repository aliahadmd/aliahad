import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useRevalidator } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "./+types/projects";
import {
	PROJECT_ACTIONS_BY_KIND,
	type Project,
	type ProjectKind,
	type ProjectStatus,
} from "../../../database/schema";
import { FeaturedStarButton } from "~/components/featured-star-button";
import { apiRequest } from "~/lib/api-client";
import { cloudflareContext } from "~/lib/context.server";
import { listAllProjects } from "~/lib/data/projects.server";
import { getDb } from "~/lib/db.server";
import { PROJECT_ACTION_LABELS, PROJECT_GROUPS } from "~/lib/labels";
import {
	projectInputSchema,
	type ProjectFormValues,
	type ProjectInput,
} from "~/lib/schemas";
import { inputClass, primaryButtonClass } from "~/lib/styles";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const projects = await listAllProjects(getDb(env));
	return { projects };
}

export function meta() {
	return [{ title: "Projects — Admin" }];
}

/** Type toggle order in the form (group headings come from PROJECT_GROUPS). */
const KIND_OPTIONS: { value: ProjectKind; label: string }[] = [
	{ value: "work", label: "Selected work" },
	{ value: "product", label: "Product" },
];

const emptyProject: ProjectFormValues = {
	name: "",
	tagline: "",
	url: "",
	kind: "work",
		action: "",
	status: "draft",
	featured: false,
};

function ProjectFields({
	defaultValues,
	submitLabel,
	onSubmit,
	onCancel,
}: {
	defaultValues: ProjectFormValues;
	submitLabel: string;
	onSubmit: (input: ProjectInput) => Promise<string | undefined>;
	onCancel?: () => void;
}) {
	const {
				control,
		formState: { errors, isSubmitting },
		handleSubmit,
		register,
		reset,
		setError,
				setValue,
	} = useForm<ProjectFormValues, unknown, ProjectInput>({
		resolver: zodResolver(projectInputSchema),
		defaultValues,
	});
	const kind = useWatch({ control, name: "kind" });
	const kindField = register("kind");

	const submit = handleSubmit(async (input) => {
		const error = await onSubmit(input);
		if (error) {
			setError("root", { message: error });
			return;
		}
		reset(emptyProject);
	});

	return (
		<form
			onSubmit={submit}
			className="rounded-md border border-neutral-200 p-4 dark:border-neutral-800"
		>
			{errors.root && (
				<p className="mb-3 text-xs text-rose-600 dark:text-rose-400">{errors.root.message}</p>
			)}
			<div className="grid gap-4 sm:grid-cols-2">
				<label>
					<span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
						Name
					</span>
					<input type="text" className={inputClass} {...register("name")} />
					{errors.name && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.name.message}</p>}
				</label>
				<label>
					<span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
						Tagline
					</span>
					<input
						type="text"
						className={inputClass}
						{...register("tagline")}
					/>
					{errors.tagline && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.tagline.message}</p>
					)}
				</label>
				<fieldset>
					<legend className="mb-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
						Type
					</legend>
					<div className="grid h-9 grid-cols-2 rounded-md bg-neutral-100 p-0.5 dark:bg-neutral-900">
						{KIND_OPTIONS.map((option) => (
							<label key={option.value} className="cursor-pointer">
								<input
									type="radio"
									value={option.value}
									className="peer sr-only"
									{...kindField}
									onChange={(event) => {
										void kindField.onChange(event);
										setValue("action", "", { shouldValidate: true });
									}}
								/>
								<span className="flex h-8 items-center justify-center rounded-[4px] text-xs font-medium text-neutral-500 transition-colors peer-checked:bg-white peer-checked:text-neutral-900 dark:text-neutral-400 dark:peer-checked:bg-neutral-800 dark:peer-checked:text-neutral-100">
									{option.label}
								</span>
							</label>
						))}
					</div>
					{errors.kind && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
							{errors.kind.message}
						</p>
					)}
				</fieldset>
				<fieldset>
					<legend className="mb-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
						Status
					</legend>
					<div className="grid h-9 grid-cols-2 rounded-md bg-neutral-100 p-0.5 dark:bg-neutral-900">
						{([
							{ value: "draft", label: "Draft" },
							{ value: "published", label: "Published" },
						] satisfies { value: ProjectStatus; label: string }[]).map((option) => (
							<label key={option.value} className="cursor-pointer">
								<input
									type="radio"
									value={option.value}
									className="peer sr-only"
									{...register("status")}
								/>
								<span className="flex h-8 items-center justify-center rounded-[4px] text-xs font-medium text-neutral-500 transition-colors peer-checked:bg-white peer-checked:text-neutral-900 dark:text-neutral-400 dark:peer-checked:bg-neutral-800 dark:peer-checked:text-neutral-100">
									{option.label}
								</span>
							</label>
						))}
					</div>
					{errors.status && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
							{errors.status.message}
						</p>
					)}
				</fieldset>
				<label>
					<span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
						Action
					</span>
					<select className={inputClass} {...register("action")}>
						<option value="">No action</option>
						{PROJECT_ACTIONS_BY_KIND[kind].map((action) => (
							<option key={action} value={action}>
								{PROJECT_ACTION_LABELS[action]}
							</option>
						))}
					</select>
					{errors.action && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
							{errors.action.message}
						</p>
					)}
				</label>
				<label>
					<span className="mb-1 block text-xs font-medium text-neutral-500 dark:text-neutral-400">
						Destination URL
					</span>
					<input
						type="text"
						placeholder="https://"
						className={inputClass}
						{...register("url")}
					/>
										{errors.url && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.url.message}</p>}
				</label>
			</div>
			<label className="mt-4 flex w-fit cursor-pointer items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
				<input
					type="checkbox"
					className="h-4 w-4 rounded border-neutral-300 accent-neutral-900 dark:border-neutral-700 dark:accent-neutral-100"
					{...register("featured")}
				/>
				Feature on the home page
				<span className="text-xs text-neutral-400">(shown once published)</span>
			</label>
			<div className="mt-3 flex items-center gap-3">
				<button
					type="submit"
					disabled={isSubmitting}
					className={`${primaryButtonClass} px-3 py-1.5`}
				>
					{isSubmitting ? "Saving…" : submitLabel}
				</button>
				{onCancel && (
					<button
						type="button"
						onClick={onCancel}
						className="text-sm text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
					>
						Cancel
					</button>
				)}
			</div>
		</form>
	);
}

export default function Projects({ loaderData }: Route.ComponentProps) {
	const { projects } = loaderData;
	const revalidator = useRevalidator();
	const [editingId, setEditingId] = useState<number | null>(null);
	const [showAdd, setShowAdd] = useState(false);
	// Errors from row actions (move/delete) that have no form to show them in
	const [listError, setListError] = useState<string | null>(null);

	async function request(
		path: string,
		method: string,
		json?: unknown,
	): Promise<string | undefined> {
		const result = await apiRequest(path, { method, json });
		if (!result.ok) {
			return result.error;
		}
		revalidator.revalidate();
		return undefined;
	}

	async function move(groupProjects: Project[], index: number, direction: -1 | 1) {
		const ids = groupProjects.map((project) => project.id);
		const target = index + direction;
		if (target < 0 || target >= ids.length) return;
		[ids[index], ids[target]] = [ids[target], ids[index]];
		setListError((await request("/api/admin/projects/reorder", "PUT", { ids })) ?? null);
	}

		async function toggleFeatured(project: Project) {
		const error = await request(`/api/admin/projects/${project.id}/featured`, "PUT", {
			featured: !project.featured,
		});
		setListError(error ? `Failed to update "${project.name}": ${error}` : null);
	}

	async function remove(project: Project) {
		if (!confirm(`Delete "${project.name}"?`)) return;
		const error = await request(`/api/admin/projects/${project.id}`, "DELETE");
		setListError(error ? `Failed to delete "${project.name}": ${error}` : null);
	}

	return (
		<main>
			<div className="flex items-center justify-between">
				<h1 className="text-lg font-bold">Projects</h1>
				{!showAdd && (
					<button
						type="button"
						onClick={() => setShowAdd(true)}
						className={`${primaryButtonClass} px-3 py-1.5`}
					>
						Add project
					</button>
				)}
			</div>

			<p className="mt-2 text-xs text-neutral-400">
				Star items to feature them on the home page; every published item is listed on
				/products or /work.
			</p>

			{listError && (
				<p
					role="alert"
					className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600 dark:bg-rose-950 dark:text-rose-400"
				>
					{listError}
				</p>
			)}

			{showAdd && (
				<div className="mt-6">
					<ProjectFields
						defaultValues={emptyProject}
						submitLabel="Add project"
						onSubmit={(input) => request("/api/admin/projects", "POST", input)}
						onCancel={() => setShowAdd(false)}
					/>
				</div>
			)}

			{projects.length === 0 && !showAdd ? (
				<p className="mt-8 text-sm text-neutral-400">No projects yet.</p>
			) : (
				<div className="mt-8 space-y-10">
					{PROJECT_GROUPS.map(({ kind, label }) => {
						const groupProjects = projects.filter((project) => project.kind === kind);
						if (groupProjects.length === 0) return null;
						return (
							<section key={kind}>
								<h2 className="text-sm text-neutral-400 dark:text-neutral-500">{label}</h2>
								<ul className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
									{groupProjects.map((project, index) => (
										<li key={project.id} className="py-3">
											{editingId === project.id ? (
												<ProjectFields
													defaultValues={{
														name: project.name,
														tagline: project.tagline,
														url: project.url ?? "",
														kind: project.kind,
														action: project.action ?? "",
																												status: project.status,
														featured: project.featured,
													}}
													submitLabel="Save"
													onSubmit={async (input) => {
														const error = await request(
															`/api/admin/projects/${project.id}`,
															"PUT",
															input,
														);
														if (!error) setEditingId(null);
														return error;
													}}
													onCancel={() => setEditingId(null)}
												/>
											) : (
																								<div className="flex items-center justify-between gap-4">
													<FeaturedStarButton
														featured={project.featured}
														itemName={project.name}
														onToggle={() => toggleFeatured(project)}
													/>
													<div className="min-w-0 flex-1">
														<p className="truncate text-sm">
															<span className="font-medium text-neutral-900 dark:text-neutral-100">
																{project.name}
															</span>
															{project.tagline && (
																<span className="ml-2 italic text-neutral-400">
																	{project.tagline}
																</span>
															)}
														</p>
														<p className="mt-0.5 truncate font-mono text-xs text-neutral-400 dark:text-neutral-500">
															{project.status === "draft" ? "Draft" : "Published"}
															{project.action ? ` · ${PROJECT_ACTION_LABELS[project.action]}` : ""}
															{project.url ? ` · ${project.url}` : ""}
														</p>
													</div>
													<div className="flex shrink-0 items-center gap-2 text-sm">
														<button
															type="button"
															onClick={() => move(groupProjects, index, -1)}
															disabled={index === 0}
															aria-label={`Move ${project.name} up`}
															className="rounded px-1.5 py-0.5 text-neutral-400 hover:text-neutral-900 disabled:opacity-30 dark:hover:text-neutral-100"
														>
															↑
														</button>
														<button
															type="button"
															onClick={() => move(groupProjects, index, 1)}
															disabled={index === groupProjects.length - 1}
															aria-label={`Move ${project.name} down`}
															className="rounded px-1.5 py-0.5 text-neutral-400 hover:text-neutral-900 disabled:opacity-30 dark:hover:text-neutral-100"
														>
															↓
														</button>
														<button
															type="button"
															onClick={() => setEditingId(project.id)}
															className="text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
														>
															Edit
														</button>
														<button
															type="button"
															onClick={() => remove(project)}
															className="text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
														>
															Delete
														</button>
													</div>
												</div>
											)}
										</li>
									))}
								</ul>
							</section>
						);
					})}
				</div>
			)}
		</main>
	);
}
