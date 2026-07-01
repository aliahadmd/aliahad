import { data, Link, useNavigate, useRevalidator } from "react-router";
import type { Route } from "./+types/post-edit";
import { PostForm } from "~/components/post-form";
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
		const res = await fetch(`/api/admin/posts/${post.id}`, {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(input),
		});
		if (res.status === 409) {
			return { field: "slug" as const, error: "Slug already in use" };
		}
		if (!res.ok) {
			return { error: "Failed to save the post, try again" };
		}
		revalidator.revalidate();
		return undefined;
	}

	async function remove() {
		const res = await fetch(`/api/admin/posts/${post.id}`, { method: "DELETE" });
		if (res.ok) {
			navigate("/admin", { replace: true });
		}
	}

	return (
		<main>
			<div className="flex items-center justify-between">
				<h1 className="text-lg font-bold">Edit post</h1>
				{post.status === "published" && (
					<Link
						to={`/writing/${post.slug}`}
						target="_blank"
						className="text-sm text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
					>
						View post ↗
					</Link>
				)}
			</div>
			<div className="mt-6">
				<PostForm
					key={post.id}
					autoSlug={false}
					defaultValues={{
						title: post.title,
						slug: post.slug,
						excerpt: post.excerpt ?? "",
						content: post.content,
						status: post.status,
					}}
					submitLabel="Save changes"
					onSubmit={save}
					onDelete={remove}
				/>
			</div>
		</main>
	);
}
