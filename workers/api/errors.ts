/** D1/SQLite unique-index violations surface as this message (possibly on `cause`). */
export function isUniqueConstraintError(err: unknown): boolean {
	const message =
		err instanceof Error
			? `${err.message} ${err.cause instanceof Error ? err.cause.message : ""}`
			: "";
	return message.includes("UNIQUE constraint failed");
}
