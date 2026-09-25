/**
 * localStorage access that never throws. Browsers that block site data make
 * even reading `window.localStorage` throw a SecurityError; that must degrade
 * to "nothing stored" instead of crashing the page.
 */

export function readStorage(key: string): string | null {
	try {
		return window.localStorage.getItem(key);
	} catch {
		return null;
	}
}

export function writeStorage(key: string, value: string): void {
	try {
		window.localStorage.setItem(key, value);
	} catch {
		// Storage unavailable: the preference just won't persist
	}
}

export function removeStorage(key: string): void {
	try {
		window.localStorage.removeItem(key);
	} catch {
		// Storage unavailable: nothing to remove
	}
}
