import { drizzle } from "drizzle-orm/d1";
import * as schema from "../../database/schema";

export function getDb(env: Env) {
	return drizzle(env.DB, { schema });
}

export type Db = ReturnType<typeof getDb>;
