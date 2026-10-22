import { index, layout, prefix, route, type RouteConfig } from "@react-router/dev/routes";

export default [
	layout("routes/public/layout.tsx", [
		index("routes/public/home.tsx"),
		route("about", "routes/public/about.tsx"),
		route("writing", "routes/public/writing.tsx"),
		route("writing/:slug", "routes/public/post.tsx"),
		route("products", "routes/public/products.tsx"),
		route("work", "routes/public/work.tsx"),
	]),
	...prefix("admin", [
		route("login", "routes/admin/login.tsx"),
		layout("routes/admin/layout.tsx", [
			index("routes/admin/dashboard.tsx"),
			route("posts/new", "routes/admin/post-new.tsx"),
			route("posts/:id/edit", "routes/admin/post-edit.tsx"),
			route("projects", "routes/admin/projects.tsx"),
			route("about", "routes/admin/about.tsx"),
			route("settings", "routes/admin/settings.tsx"),
		]),
	]),
] satisfies RouteConfig;
