import { useNavigate, useSearchParams } from "react-router";
import { ProjectForm } from "~/components/project-form";
import { newProjectValues } from "~/lib/project-form-values";
import { apiRequest } from "~/lib/api-client";
import type { ProjectInput } from "~/lib/schemas";
import { removeStorage } from "~/lib/storage";
import type { ProjectKind } from "../../../database/schema";

export function meta() {
	return [{ title: "New project — Admin" }];
}

export default function ProjectNew() {
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	// The type is picked on the Projects page ("New product" / "New work")
	const kind: ProjectKind = searchParams.get("kind") === "product" ? "product" : "work";
	const draftKey = `project-draft:new-${kind}`;

	async function create(input: ProjectInput) {
		const result = await apiRequest<{ id: number }>("/api/admin/projects", {
			method: "POST",
			json: input,
		});
		if (!result.ok) {
			return result.status === 409 ? { field: "slug" as const, error: result.error } : { error: result.error };
		}
		// The project exists now; its edits autosave under its own key from here on
		removeStorage(draftKey);
		navigate(`/admin/projects/${result.data.id}/edit`, { replace: true });
		return undefined;
	}

	return (
		<main>
			<h1 className="text-sm text-neutral-400 dark:text-neutral-500">
				New {kind === "product" ? "product" : "work"}
			</h1>
			<div className="mt-6">
				<ProjectForm
					key={kind}
					autoSlug
					confirmKindChange={false}
					draftKey={draftKey}
					defaultValues={newProjectValues(kind)}
					submitLabel="Create"
					onSubmit={create}
				/>
			</div>
		</main>
	);
}
