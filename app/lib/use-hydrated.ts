import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * false during SSR and the hydrating render, true afterwards. Gate
 * browser-only UI on it so server and first client render match.
 */
export function useHydrated(): boolean {
	return useSyncExternalStore(
		noopSubscribe,
		() => true,
		() => false,
	);
}
