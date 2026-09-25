/**
 * Browser-side wrapper for calls to our own /api. Never throws: network
 * failures and non-2xx responses both come back as { ok: false, error } with
 * a message the admin UI can show as-is.
 */

export type ApiResult<T> =
	| { ok: true; status: number; data: T }
	| { ok: false; status: number; error: string };

const NETWORK_ERROR = "Network error, check your connection and try again";
const GENERIC_ERROR = "Something went wrong, try again";

export async function apiRequest<T = unknown>(
	path: string,
	options: { method?: string; json?: unknown; body?: BodyInit } = {},
): Promise<ApiResult<T>> {
	const { method = "GET", json, body } = options;
	let res: Response;
	try {
		res = await fetch(path, {
			method,
			headers: json === undefined ? undefined : { "Content-Type": "application/json" },
			body: json === undefined ? body : JSON.stringify(json),
		});
	} catch {
		return { ok: false, status: 0, error: NETWORK_ERROR };
	}

	const payload = (await res.json().catch(() => null)) as (T & { error?: unknown }) | null;
	if (!res.ok) {
		const error =
			payload && typeof payload.error === "string" && res.status !== 500
				? payload.error
				: GENERIC_ERROR;
		return { ok: false, status: res.status, error };
	}
	return { ok: true, status: res.status, data: payload as T };
}
