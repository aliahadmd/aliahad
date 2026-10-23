import { index, layout, prefix, route, type RouteConfig } from "@react-router/dev/routes";

export default [
	layout("routes/public/layout.tsx", [
		index("routes/public/home.tsx"),
		route("about", "routes/public/about.tsx"),
		route("writing", "routes/public/writing.tsx"),
		route("writing/:slug", "routes/public/post.tsx"),
		route("products", "routes/public/products.tsx"),
		route("products/:slug", "routes/public/project.tsx", { id: "product-page" }),
		route("work", "routes/public/work.tsx"),
		route("work/:slug", "routes/public/project.tsx", { id: "work-page" }),
		route("contact", "routes/public/contact.tsx"),
	]),
	...prefix("admin", [
		route("login", "routes/admin/login.tsx"),
		layout("routes/admin/layout.tsx", [
			index("routes/admin/dashboard.tsx"),
			route("posts/new", "routes/admin/post-new.tsx"),
			route("posts/:id/edit", "routes/admin/post-edit.tsx"),
			route("projects", "routes/admin/projects.tsx"),
			route("projects/new", "routes/admin/project-new.tsx"),
			route("projects/:id/edit", "routes/admin/project-edit.tsx"),
			route("inquiries", "routes/admin/inquiries.tsx"),
			route("about", "routes/admin/about.tsx"),
			route("about/intro", "routes/admin/about-intro.tsx"),
			route("settings", "routes/admin/settings.tsx"),
		]),
	]),
] satisfies RouteConfig;
