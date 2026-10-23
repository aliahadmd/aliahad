/**
 * Kind-specific project fields (stored as JSON in projects.details) plus the
 * shared list fields (tags, links, highlights). Client-safe: used by the
 * schema, Zod validation, the admin form and the public pages.
 */

export const PRICING_MODELS = [
	"free",
	"open-source",
	"one-time",
	"subscription",
	"freemium",
	"contact",
] as const;
export type PricingModel = (typeof PRICING_MODELS)[number];

export const PRICING_LABELS: Record<PricingModel, string> = {
	free: "Free",
	"open-source": "Open source",
	"one-time": "One-time purchase",
	subscription: "Subscription",
	freemium: "Free + paid plans",
	contact: "Contact for pricing",
};

/** Models that carry an amount. */
export const PRICED_MODELS = new Set<PricingModel>(["one-time", "subscription", "freemium"]);

export const BILLING_PERIODS = ["month", "year"] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];

export const PLATFORMS = ["web", "macos", "windows", "linux", "android", "ios"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABELS: Record<Platform, string> = {
	web: "Web",
	macos: "macOS",
	windows: "Windows",
	linux: "Linux",
	android: "Android",
	ios: "iOS",
};

export const AVAILABILITY = ["available", "beta", "coming-soon"] as const;
export type Availability = (typeof AVAILABILITY)[number];

export const AVAILABILITY_LABELS: Record<Availability, string> = {
	available: "Available",
	beta: "Beta",
	"coming-soon": "Coming soon",
};

export const DEFAULT_CURRENCY = "USD";

export type ProductDetails = {
	pricingModel: PricingModel;
	/** Minor units (cents) — never floats. Null when the model has no amount. */
	priceCents: number | null;
	/** ISO 4217 code */
	currency: string;
	/** Subscriptions only */
	billingPeriod: BillingPeriod | null;
	platforms: Platform[];
	availability: Availability;
	version: string | null;
	/** YYYY-MM-DD */
	releaseDate: string | null;
	/** Show "Contact to buy" (an inquiry form) on the product page */
	acceptsInquiries: boolean;
};

export type WorkDetails = {
	role: string | null;
	/** Free text, e.g. "2024 – 2025" */
	period: string | null;
	client: string | null;
};

export type ProjectDetails = Partial<ProductDetails> & Partial<WorkDetails>;

/** A result shown in the highlights strip, e.g. { value: "10k+", label: "monthly users" }. */
export type Highlight = { value: string; label: string };

/** An extra link, e.g. { label: "Source", url: "https://github.com/…" }. */
export type ProjectLink = { label: string; url: string };

export const MAX_HIGHLIGHTS = 4;
export const MAX_HIGHLIGHT_VALUE = 16;
export const MAX_HIGHLIGHT_LABEL = 48;
export const MAX_LINKS = 6;
export const MAX_TAGS = 12;

export function defaultProductDetails(): ProductDetails {
	return {
		pricingModel: "free",
		priceCents: null,
		currency: DEFAULT_CURRENCY,
		billingPeriod: null,
		platforms: [],
		availability: "available",
		version: null,
		releaseDate: null,
		acceptsInquiries: false,
	};
}

export function defaultWorkDetails(): WorkDetails {
	return { role: null, period: null, client: null };
}

/** Stored JSON → complete product details (missing/old fields fall back to defaults). */
export function productDetails(details: ProjectDetails | null | undefined): ProductDetails {
	return { ...defaultProductDetails(), ...pick(details, Object.keys(defaultProductDetails())) };
}

export function workDetails(details: ProjectDetails | null | undefined): WorkDetails {
	return { ...defaultWorkDetails(), ...pick(details, Object.keys(defaultWorkDetails())) };
}

function pick<T extends object>(source: T | null | undefined, keys: string[]): Partial<T> {
	if (!source) return {};
	return Object.fromEntries(
		Object.entries(source).filter(([key, value]) => keys.includes(key) && value !== undefined),
	) as Partial<T>;
}

/**
 * Whether pricing was ever set: projects from before details existed store
 * `{}`, and showing the default ("Free") for them would be wrong.
 */
export function hasPricing(details: ProjectDetails | null | undefined): boolean {
	return Boolean(details?.pricingModel);
}

/** "$29", "$9 / month", "Free", "Contact for pricing"… for badges and buttons. */
export function formatPrice(details: ProductDetails, locale = "en-US"): string {
	const { pricingModel, priceCents, currency, billingPeriod } = details;
	if (!PRICED_MODELS.has(pricingModel) || priceCents === null) {
		return pricingModel === "freemium" ? "Free" : PRICING_LABELS[pricingModel];
	}
	const amount = new Intl.NumberFormat(locale, {
		style: "currency",
		currency,
		// $29 not $29.00; keep cents when there are any
		minimumFractionDigits: priceCents % 100 === 0 ? 0 : 2,
	}).format(priceCents / 100);
	const prefix = pricingModel === "freemium" ? "From " : "";
	const suffix = pricingModel === "subscription" && billingPeriod ? ` / ${billingPeriod}` : "";
	return `${prefix}${amount}${suffix}`;
}

/** Short form for list rows: "Free", "$9/mo", "$29", "Contact". */
export function formatPriceShort(details: ProductDetails): string {
	if (details.pricingModel === "contact") return "Contact";
	return formatPrice(details).replace(" / month", "/mo").replace(" / year", "/yr");
}
