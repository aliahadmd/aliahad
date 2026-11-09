import { useNavigate } from "react-router";
import { ProjectForm } from "~/components/project-form";
import { newProjectValues } from "~/lib/project-form-values";
import { apiRequest } from "~/lib/api-client";
import type { ProjectInput } from "~/lib/schemas";
import { removeStorage } from "~/lib/storage";

export function meta() {
	return [{ title: "New project — Admin" }];
}

const DRAFT_KEY = "project-draft:new";

export default function ProjectNew() {
	const navigate = useNavigate();

	async function create(input: ProjectInput) {
		const result = await apiRequest<{ id: number }>("/api/admin/projects", {
			method: "POST",
			json: input,
		});
		if (!result.ok) {
			return result.status === 409 ? { field: "slug" as const, error: result.error } : { error: result.error };
		}
		// The project exists now; its edits autosave under its own key from here on
		removeStorage(DRAFT_KEY);
		navigate(`/admin/projects/${result.data.id}/edit`, { replace: true });
		return undefined;
	}

	return (
		<main>
			<h1 className="text-sm text-meta">New project</h1>
			<div className="mt-6">
				<ProjectForm
					autoSlug
					draftKey={DRAFT_KEY}
					defaultValues={newProjectValues()}
					submitLabel="Create"
					onSubmit={create}
				/>
			</div>
		</main>
	);
}
