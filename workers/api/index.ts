import { Hono } from "hono";
import { adminAboutRoutes } from "./admin-about";
import { adminPostRoutes } from "./admin-posts";
import { adminProjectRoutes } from "./admin-projects";
import { adminSettingsRoutes } from "./admin-settings";
import { adminInquiryRoutes } from "./admin-inquiries";
import { authRoutes } from "./auth";
import { contactRoutes } from "./contact";
import { embedRoutes } from "./embeds";
import { imageRoutes, mediaUploadRoutes } from "./images";
import { likeRoutes } from "./likes";
import { requireAdmin } from "./middleware";

export const api = new Hono<{ Bindings: Env }>();

api.use("/admin/*", requireAdmin);

api.route("/auth", authRoutes);
api.route("/posts", likeRoutes);
api.route("/contact", contactRoutes);
api.route("/admin/posts", adminPostRoutes);
api.route("/admin/projects", adminProjectRoutes);
api.route("/admin/settings", adminSettingsRoutes);
api.route("/admin/about", adminAboutRoutes);
api.route("/admin/inquiries", adminInquiryRoutes);
api.route("/admin/images", imageRoutes);
api.route("/admin/media/uploads", mediaUploadRoutes);
api.route("/admin/embeds", embedRoutes);

api.onError((err, c) => {
	console.error("API error:", err);
	return c.json({ error: "Internal error" }, 500);
});

// Unmatched /api/* must return JSON, never fall through to HTML
api.all("*", (c) => c.json({ error: "Not found" }, 404));
