import { useNavigate } from "react-router";
import { PostForm } from "~/components/post-form";
import { apiRequest } from "~/lib/api-client";
import type { PostInput } from "~/lib/schemas";

export function meta() {
	return [{ title: "New post — Admin" }];
}

export default function PostNew() {
	const navigate = useNavigate();

	async function create(input: PostInput) {
		const result = await apiRequest<{ id: number }>("/api/admin/posts", {
			method: "POST",
			json: input,
		});
		if (!result.ok) {
			return result.status === 409
				? { field: "slug" as const, error: "Slug already in use" }
				: { error: result.error };
		}
		navigate(`/admin/posts/${result.data.id}/edit`, { replace: true });
		return undefined;
	}

	return (
		<main>
			<h1 className="text-sm text-neutral-400 dark:text-neutral-500">New post</h1>
			<div className="mt-6">
				<PostForm
					autoSlug
					defaultValues={{
						title: "",
						slug: "",
						excerpt: "",
						content: "",
						contentJson: null,
						status: "draft",
						featured: false,
					}}
					submitLabel="Create post"
					onSubmit={create}
				/>
			</div>
		</main>
	);
}
