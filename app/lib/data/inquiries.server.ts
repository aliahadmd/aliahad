import { count, desc, eq } from "drizzle-orm";
import { inquiries, type Inquiry, type InquiryStatus } from "../../../database/schema";
import type { Db } from "../db.server";

export type NewInquiry = Omit<Inquiry, "id" | "status" | "createdAt">;

export async function createInquiry(db: Db, values: NewInquiry): Promise<Inquiry> {
	const [created] = await db.insert(inquiries).values(values).returning();
	return created;
}

/** Newest first; the admin page shows every inquiry (volume is tiny). */
export async function listInquiries(db: Db): Promise<Inquiry[]> {
	return db.select().from(inquiries).orderBy(desc(inquiries.createdAt), desc(inquiries.id));
}

/** Unhandled inquiries, for the admin sidebar badge. */
export async function countNewInquiries(db: Db): Promise<number> {
	const [row] = await db
		.select({ total: count() })
		.from(inquiries)
		.where(eq(inquiries.status, "new"));
	return row?.total ?? 0;
}

export async function setInquiryStatus(db: Db, id: number, status: InquiryStatus): Promise<boolean> {
	const updated = await db
		.update(inquiries)
		.set({ status })
		.where(eq(inquiries.id, id))
		.returning({ id: inquiries.id });
	return updated.length > 0;
}

export async function deleteInquiry(db: Db, id: number): Promise<boolean> {
	const deleted = await db
		.delete(inquiries)
		.where(eq(inquiries.id, id))
		.returning({ id: inquiries.id });
	return deleted.length > 0;
}
