import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useState,
	type ReactNode,
} from "react";

export type Theme = "light" | "dark" | "system";

const STORAGE_KEY = "theme";

/**
 * Runs inline in <head> before first paint so SSR'd pages never flash the
 * wrong theme. Anything other than an explicit "light"/"dark" falls back to
 * the system preference.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
	STORAGE_KEY,
)});var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

function resolve(theme: Theme): "light" | "dark" {
	if (theme !== "system") return theme;
	return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function apply(resolved: "light" | "dark") {
	document.documentElement.classList.toggle("dark", resolved === "dark");
}

type ThemeContextValue = {
	theme: Theme;
	resolvedTheme: "light" | "dark";
	setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
	// Server and first client render agree on these defaults (hydration-safe);
	// the stored value is synced after mount. The document class is already
	// correct before hydration thanks to themeInitScript.
	const [theme, setThemeState] = useState<Theme>("system");
	const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");

	useEffect(() => {
		const stored = localStorage.getItem(STORAGE_KEY);
		const initial: Theme = stored === "light" || stored === "dark" ? stored : "system";
		setThemeState(initial);
		setResolvedTheme(resolve(initial));
	}, []);

	useEffect(() => {
		if (theme !== "system") return;
		const media = window.matchMedia("(prefers-color-scheme: dark)");
		const onChange = () => {
			const next = resolve("system");
			setResolvedTheme(next);
			apply(next);
		};
		media.addEventListener("change", onChange);
		return () => media.removeEventListener("change", onChange);
	}, [theme]);

	const setTheme = useCallback((next: Theme) => {
		localStorage.setItem(STORAGE_KEY, next);
		setThemeState(next);
		const resolved = resolve(next);
		setResolvedTheme(resolved);
		apply(resolved);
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
