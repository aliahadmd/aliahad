import { useState } from "react";
import { useForm } from "react-hook-form";
import { useRevalidator } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "./+types/projects";
import type { Project } from "../../../database/schema";
import { cloudflareContext } from "~/lib/context.server";
import { listProjects } from "~/lib/data/projects.server";
import { getDb } from "~/lib/db.server";
import {
	projectInputSchema,
	type ProjectFormValues,
	type ProjectInput,
} from "~/lib/schemas";
import { inputClass, primaryButtonClass } from "~/lib/styles";

export async function loader({ context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const projects = await listProjects(getDb(env));
	return { projects };
}

export function meta() {
	return [{ title: "Projects — Admin" }];
}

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
		formState: { errors, isSubmitting },
		handleSubmit,
		register,
		reset,
		setError,
	} = useForm<ProjectFormValues, unknown, ProjectInput>({
		resolver: zodResolver(projectInputSchema),
		defaultValues,
	});

	const submit = handleSubmit(async (input) => {
		const error = await onSubmit(input);
		if (error) {
			setError("root", { message: error });
			return;
		}
		reset({ name: "", tagline: "", url: "" });
	});

	return (
		<form
			onSubmit={submit}
			className="rounded-md border border-neutral-200 p-4 dark:border-neutral-800"
		>
			{errors.root && (
				<p className="mb-3 text-xs text-rose-600 dark:text-rose-400">{errors.root.message}</p>
			)}
			<div className="grid gap-3 sm:grid-cols-2">
				<div>
					<input type="text" placeholder="Name" className={inputClass} {...register("name")} />
					{errors.name && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.name.message}</p>}
				</div>
				<div>
					<input
						type="text"
						placeholder="Tagline"
						className={inputClass}
						{...register("tagline")}
					/>
					{errors.tagline && (
						<p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.tagline.message}</p>
					)}
				</div>
				<div className="sm:col-span-2">
					<input
						type="text"
						placeholder="https://external-link.com (optional)"
						className={inputClass}
						{...register("url")}
					/>
					{errors.url && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.url.message}</p>}
				</div>
			</div>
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

	async function request(
		path: string,
		method: string,
		body?: unknown,
	): Promise<string | undefined> {
		const res = await fetch(path, {
			method,
			headers: body === undefined ? undefined : { "Content-Type": "application/json" },
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		if (!res.ok) {
			return "Something went wrong, try again";
		}
		revalidator.revalidate();
		return undefined;
	}

	async function move(index: number, direction: -1 | 1) {
		const ids = projects.map((project) => project.id);
		const target = index + direction;
		if (target < 0 || target >= ids.length) return;
		[ids[index], ids[target]] = [ids[target], ids[index]];
		await request("/api/admin/projects/reorder", "PUT", { ids });
	}

	async function remove(project: Project) {
		if (!confirm(`Delete "${project.name}"?`)) return;
		await request(`/api/admin/projects/${project.id}`, "DELETE");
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

			{showAdd && (
				<div className="mt-6">
					<ProjectFields
						defaultValues={{ name: "", tagline: "", url: "" }}
						submitLabel="Add project"
						onSubmit={(input) => request("/api/admin/projects", "POST", input)}
						onCancel={() => setShowAdd(false)}
					/>
				</div>
			)}

			{projects.length === 0 && !showAdd ? (
				<p className="mt-8 text-sm text-neutral-400">No projects yet.</p>
			) : (
				<ul className="mt-6 divide-y divide-neutral-100 dark:divide-neutral-800">
					{projects.map((project, index) => (
						<li key={project.id} className="py-3">
							{editingId === project.id ? (
								<ProjectFields
									defaultValues={{
										name: project.name,
										tagline: project.tagline,
										url: project.url ?? "",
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
									<div className="min-w-0">
										<p className="truncate text-sm">
											<span className="font-medium text-neutral-900 dark:text-neutral-100">
												{project.name}
											</span>
											{project.tagline && (
												<span className="ml-2 text-neutral-400">{project.tagline}</span>
											)}
										</p>
										{project.url && (
											<p className="mt-0.5 truncate text-xs text-neutral-400">{project.url}</p>
										)}
									</div>
									<div className="flex shrink-0 items-center gap-2 text-sm">
										<button
											type="button"
											onClick={() => move(index, -1)}
											disabled={index === 0}
											aria-label={`Move ${project.name} up`}
											className="rounded px-1.5 py-0.5 text-neutral-400 hover:text-neutral-900 disabled:opacity-30 dark:hover:text-neutral-100"
										>
											↑
										</button>
										<button
											type="button"
											onClick={() => move(index, 1)}
											disabled={index === projects.length - 1}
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
			)}
		</main>
	);
}
