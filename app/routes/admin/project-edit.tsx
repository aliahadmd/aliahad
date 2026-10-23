import { data, Link, useNavigate, useRevalidator } from "react-router";
import type { Route } from "./+types/project-edit";
import { ProjectForm } from "~/components/project-form";
import { projectFormValues } from "~/lib/project-form-values";
import { apiRequest } from "~/lib/api-client";
import { cloudflareContext } from "~/lib/context.server";
import { getProjectById } from "~/lib/data/projects.server";
import { getDb } from "~/lib/db.server";
import { projectPath } from "~/lib/project-groups";
import type { ProjectInput } from "~/lib/schemas";
import { removeStorage } from "~/lib/storage";

export async function loader({ context, params }: Route.LoaderArgs) {
	const id = Number(params.id);
	if (!Number.isInteger(id)) {
		throw data("Not found", { status: 404 });
	}
	const { env } = context.get(cloudflareContext);
	const project = await getProjectById(getDb(env), id);
	if (!project) {
		throw data("Not found", { status: 404 });
	}
	return { project };
}

export function meta({ loaderData }: Route.MetaArgs) {
	return [{ title: loaderData ? `Edit: ${loaderData.project.name} — Admin` : "Edit project — Admin" }];
}

export default function ProjectEdit({ loaderData }: Route.ComponentProps) {
	const { project } = loaderData;
	const navigate = useNavigate();
	const revalidator = useRevalidator();

	async function save(input: ProjectInput) {
		const result = await apiRequest(`/api/admin/projects/${project.id}`, {
			method: "PUT",
			json: input,
		});
		if (!result.ok) {
			return result.status === 409 ? { field: "slug" as const, error: result.error } : { error: result.error };
		}
		revalidator.revalidate();
		return undefined;
	}

	async function remove() {
		const result = await apiRequest(`/api/admin/projects/${project.id}`, { method: "DELETE" });
		if (!result.ok) {
			return `Failed to delete the project: ${result.error}`;
		}
		removeStorage(`project-draft:${project.id}`);
		navigate("/admin/projects", { replace: true });
		return undefined;
	}

	return (
		<main>
			<div className="flex items-center justify-between">
				<Link
					to="/admin/projects"
					className="text-sm text-neutral-400 transition-colors hover:text-neutral-900 dark:text-neutral-500 dark:hover:text-neutral-100"
				>
					← Projects
				</Link>
				{/* Drafts open as an admin-only preview of the last saved version */}
				<Link
					to={projectPath(project)}
					target="_blank"
					className="text-sm text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
				>
					{project.status === "published" ? "View page ↗" : "Preview draft ↗"}
				</Link>
			</div>
			<div className="mt-6">
				<ProjectForm
					key={project.id}
					draftKey={`project-draft:${project.id}`}
					serverUpdatedAt={project.updatedAt.getTime()}
					autoSlug={false}
					confirmKindChange
					defaultValues={projectFormValues(project)}
					submitLabel="Save changes"
					onSubmit={save}
					onDelete={remove}
				/>
			</div>
		</main>
	);
}
