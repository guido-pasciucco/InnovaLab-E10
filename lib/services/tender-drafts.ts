import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { getDrizzleClient, type Db } from "@/lib/db/client";
import { supplies } from "@/lib/db/supplies/table";
import { tenderDrafts, type TenderDraftContent } from "@/lib/db/tenders/table";
import { tenderDraftInputSchema } from "@/lib/db/tenders/validation";
import { AppError } from "@/lib/errors/app-error";
import type { VerifiedUserId } from "@/lib/services/auth";
import { suppliesOwnedBy } from "./supply-ownership";

// Tender drafts: the emprendedor loads the supplies to publish and saves
// them, even before any supplier is registered, and publishes later. One
// draft per emprendedor; publishing deletes it (publishTenderService).

export type TenderDraft = TenderDraftContent;

// What the tender list needs to show the draft card: when it was saved and
// how much is loaded, without sending the whole form content to the page.
export type TenderDraftSummary = {
  updatedAt: Date;
  itemCount: number;
  excludedSupplierCount: number;
};

type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

type StoredTenderDraft = { content: TenderDraft; updatedAt: Date };

async function loadStoredTenderDraft(
  userId: VerifiedUserId,
  catalogIds: ReadonlySet<string>,
  db: DbOrTx,
): Promise<StoredTenderDraft | null> {
  const [row] = await db.select().from(tenderDrafts).where(eq(tenderDrafts.ownerUserId, userId));
  if (!row) return null;
  const items = row.content.items.filter((item) => catalogIds.has(item.supplyId));
  if (items.length === 0) return null;
  return { content: { ...row.content, items }, updatedAt: row.updatedAt };
}

export async function saveTenderDraftService(
  userId: VerifiedUserId,
  input: unknown,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<void> {
  const content: TenderDraftContent = tenderDraftInputSchema.parse(input);
  const supplyIds = content.items.map((item) => item.supplyId);

  const owned = await db
    .select({ id: supplies.id })
    .from(supplies)
    .where(and(suppliesOwnedBy(userId), inArray(supplies.id, supplyIds)));
  if (owned.length !== supplyIds.length) throw new AppError("TENDER_SUPPLY_NOT_FOUND");

  await db
    .insert(tenderDrafts)
    .values({ ownerUserId: userId, content, updatedAt: now })
    .onConflictDoUpdate({ target: tenderDrafts.ownerUserId, set: { content, updatedAt: now } });
}

// The saved draft, without the supplies no longer in the catalog. A draft
// whose supplies were all deleted reads as no draft.
export async function loadTenderDraft(
  userId: VerifiedUserId,
  catalogIds: ReadonlySet<string>,
  db: DbOrTx,
): Promise<TenderDraft | null> {
  const stored = await loadStoredTenderDraft(userId, catalogIds, db);
  return stored?.content ?? null;
}

async function catalogIdsOf(userId: VerifiedUserId, db: DbOrTx): Promise<Set<string>> {
  const catalog = await db.select({ id: supplies.id }).from(supplies).where(suppliesOwnedBy(userId));
  return new Set(catalog.map((supply) => supply.id));
}

export async function hasTenderDraftService(userId: VerifiedUserId, db: Db = getDrizzleClient()): Promise<boolean> {
  return (await getTenderDraftSummaryService(userId, db)) !== null;
}

// The saved draft as a small summary for the tender list card.
export async function getTenderDraftSummaryService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
): Promise<TenderDraftSummary | null> {
  const stored = await loadStoredTenderDraft(userId, await catalogIdsOf(userId, db), db);
  if (!stored) return null;
  return {
    updatedAt: stored.updatedAt,
    itemCount: stored.content.items.length,
    excludedSupplierCount: stored.content.excludedSupplierIds.length,
  };
}

export async function discardTenderDraftService(userId: VerifiedUserId, db: DbOrTx = getDrizzleClient()): Promise<void> {
  await db.delete(tenderDrafts).where(eq(tenderDrafts.ownerUserId, userId));
}
