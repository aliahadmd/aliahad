import { data, Link, useNavigate, useRevalidator } from "react-router";
import type { Route } from "./+types/post-edit";
import { PostForm } from "~/components/post-form";
import { apiRequest } from "~/lib/api-client";
import { removeStorage } from "~/lib/storage";
import { parseStoredContent } from "~/lib/editor/format";
import { cloudflareContext } from "~/lib/context.server";
import { getPostById } from "~/lib/data/posts.server";
import { getDb } from "~/lib/db.server";
import type { PostInput } from "~/lib/schemas";

export async function loader({ context, params }: Route.LoaderArgs) {
	const id = Number(params.id);
	if (!Number.isInteger(id)) {
		throw data("Not found", { status: 404 });
	}
	const { env } = context.get(cloudflareContext);
	const post = await getPostById(getDb(env), id);
	if (!post) {
		throw data("Not found", { status: 404 });
	}
	return { post };
}

export function meta({ loaderData }: Route.MetaArgs) {
	return [{ title: loaderData ? `Edit: ${loaderData.post.title} — Admin` : "Edit post — Admin" }];
}

export default function PostEdit({ loaderData }: Route.ComponentProps) {
	const { post } = loaderData;
	const navigate = useNavigate();
	const revalidator = useRevalidator();

	async function save(input: PostInput) {
		const result = await apiRequest(`/api/admin/posts/${post.id}`, {
			method: "PUT",
			json: input,
		});
		if (!result.ok) {
			return result.status === 409
				? { field: "slug" as const, error: "Slug already in use" }
				: { error: result.error };
		}
		revalidator.revalidate();
		return undefined;
	}

	async function remove() {
		const result = await apiRequest(`/api/admin/posts/${post.id}`, { method: "DELETE" });
		if (!result.ok) {
			return `Failed to delete the post: ${result.error}`;
		}
		removeStorage(`post-draft:${post.id}`);
		navigate("/admin", { replace: true });
		return undefined;
	}

	return (
		<main>
			<div className="flex items-center justify-between">
				<h1 className="text-sm text-neutral-400 dark:text-neutral-500">Edit post</h1>
				{/* Drafts open as an admin-only preview of the last saved version */}
				<Link
					to={`/writing/${post.slug}`}
					target="_blank"
					className="text-sm text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
				>
					{post.status === "published" ? "View post ↗" : "Preview draft ↗"}
				</Link>
			</div>
			<div className="mt-6">
				<PostForm
					key={post.id}
					draftKey={`post-draft:${post.id}`}
					serverUpdatedAt={post.updatedAt.getTime()}
					autoSlug={false}
					defaultValues={{
						title: post.title,
						slug: post.slug,
						excerpt: post.excerpt ?? "",
						content: post.content,
						contentJson: parseStoredContent(post.contentJson),
						status: post.status,
						featured: post.featured,
					}}
					submitLabel="Save changes"
					onSubmit={save}
					onDelete={remove}
				/>
			</div>
		</main>
	);
}
