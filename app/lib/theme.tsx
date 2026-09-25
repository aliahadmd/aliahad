import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useSyncExternalStore,
	type ReactNode,
} from "react";
import { readStorage, writeStorage } from "./storage";

export type Theme = "light" | "dark" | "system";

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Runs inline in <head> before first paint so SSR'd pages never flash the
 * wrong theme. Anything other than an explicit "light"/"dark" falls back to
 * the system preference.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
	STORAGE_KEY,
)});var d=t==="dark"||(t!=="light"&&window.matchMedia(${JSON.stringify(DARK_QUERY)}).matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

/** Session-only fallback so the toggle still works when storage is blocked. */
let memoryTheme: Theme = "system";

function readTheme(): Theme {
	const stored = readStorage(STORAGE_KEY);
	if (stored === "light" || stored === "dark" || stored === "system") return stored;
	return stored === null ? memoryTheme : "system";
}

function resolve(theme: Theme): "light" | "dark" {
	if (theme !== "system") return theme;
	return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function apply(resolved: "light" | "dark") {
	document.documentElement.classList.toggle("dark", resolved === "dark");
}

/**
 * The stored choice and the OS preference are external state: read them with
 * useSyncExternalStore so server + hydrating render agree ("system"/"light")
 * and the real values arrive right after, without setState-in-effect.
 */
const localListeners = new Set<() => void>();

function subscribe(onChange: () => void) {
	const media = window.matchMedia(DARK_QUERY);
	localListeners.add(onChange);
	media.addEventListener("change", onChange);
	// Another tab changed the theme
	window.addEventListener("storage", onChange);
	return () => {
		localListeners.delete(onChange);
		media.removeEventListener("change", onChange);
		window.removeEventListener("storage", onChange);
	};
}

type ThemeContextValue = {
	theme: Theme;
	resolvedTheme: "light" | "dark";
	setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
	const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as const);
	const resolvedTheme = useSyncExternalStore(
		subscribe,
		() => resolve(readTheme()),
		() => "light" as const,
	);

	// Keep the <html> class in step with OS / cross-tab changes. The initial
	// class is already correct thanks to themeInitScript.
	useEffect(() => subscribe(() => apply(resolve(readTheme()))), []);

	const setTheme = useCallback((next: Theme) => {
		memoryTheme = next;
		writeStorage(STORAGE_KEY, next);
		apply(resolve(next));
		for (const listener of localListeners) listener();
	}, []);

	return (
		<ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
			{children}
		</ThemeContext.Provider>
	);
}

export function useTheme(): ThemeContextValue {
	const ctx = useContext(ThemeContext);
	if (!ctx) {
		throw new Error("useTheme must be used within a ThemeProvider");
	}
	return ctx;
}
