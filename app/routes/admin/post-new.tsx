import { useNavigate } from "react-router";
import { PostForm } from "~/components/post-form";
import type { PostInput } from "~/lib/schemas";

export function meta() {
	return [{ title: "New post — Admin" }];
}

export default function PostNew() {
	const navigate = useNavigate();

	async function create(input: PostInput) {
		const res = await fetch("/api/admin/posts", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(input),
		});
		if (res.status === 409) {
			return { field: "slug" as const, error: "Slug already in use" };
		}
		if (!res.ok) {
			return { error: "Failed to create the post, try again" };
		}
		const { id } = (await res.json()) as { id: number };
		navigate(`/admin/posts/${id}/edit`, { replace: true });
		return undefined;
	}

	return (
		<main>
			<h1 className="text-lg font-bold">New post</h1>
			<div className="mt-6">
				<PostForm
					autoSlug
					defaultValues={{ title: "", slug: "", excerpt: "", content: "", status: "draft" }}
					submitLabel="Create post"
					onSubmit={create}
				/>
			</div>
		</main>
	);
}
