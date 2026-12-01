import "server-only";

import { and, asc, eq, lte, max } from "drizzle-orm";

import { changes, type StoredChangeValue } from "@/lib/db/changes/table";
import type { Db } from "@/lib/db/client";
import type { VerifiedUserId } from "./auth";
import type { Tx } from "./calculations";

/**
 * Rebuilds the cost-calculation state of a business from the change log.
 *
 * The baseline is the empty state: the history starts with the first real row
 * (phase 1, R5), so there is nothing to backfill. A version marker is a value
 * of `changes.sequence`; applying every row up to that value gives the state
 * the user had at that point. Results are deliberately absent: they are
 * recomputed by the caller with the current calculation logic.
 */

export type ReplayableChange = {
  sequence: number;
  schemaVersion: number;
  entityType: string;
  entityId: string;
  field: string;
  before: unknown;
  after: unknown;
};

export type EntityRecord = { id: string; fields: Record<string, unknown> };

export type RecipeLine = {
  productId: string;
  supplyId: string;
  quantity: unknown;
  unit: unknown;
};

export type PackagingLine = {
  presentationId: string;
  supplyId: string;
  quantity: unknown;
  unit: unknown;
};

export type ReconstructedBusinessState = {
  business: Record<string, unknown> | null;
  supplies: EntityRecord[];
  products: EntityRecord[];
  presentations: EntityRecord[];
  periodCostLines: EntityRecord[];
  recipe: RecipeLine[];
  packaging: PackagingLine[];
};

// A row whose identity field becomes null is the delete of the whole entity.
// A field legitimately cleared to null (for example markupPercent) never
// touches the identity field.
const IDENTITY_FIELD: Record<string, string> = {
  Supply: "name",
  Product: "name",
  Presentation: "name",
  PeriodCostLine: "concept",
};

const COLLECTION_ENTITIES = new Set(["ProductIngredient", "PresentationPackaging"]);

function splitCompositeId(entityId: string) {
  const separator = entityId.indexOf(":");
  if (separator <= 0 || separator === entityId.length - 1) return null;
  return {
    ownerId: entityId.slice(0, separator),
    itemId: entityId.slice(separator + 1),
  };
}

/** Version 1 is the only payload shape produced so far. */
function interpret(row: ReplayableChange): ReplayableChange {
  if (row.schemaVersion === 1) return row;
  throw new Error(`Unsupported change schema version ${row.schemaVersion}`);
}

function recordFor(records: Map<string, EntityRecord>, id: string) {
  let record = records.get(id);
  if (!record) {
    record = { id, fields: {} };
    records.set(id, record);
  }
  return record;
}

function asArray(records: Map<string, EntityRecord>) {
  return [...records.values()];
}

export function applyChanges(input: readonly ReplayableChange[]): ReconstructedBusinessState {
  const ordered = [...input].sort((a, b) => a.sequence - b.sequence);
  const businessFields: Record<string, unknown> = {};
  const entities = {
    Supply: new Map<string, EntityRecord>(),
    Product: new Map<string, EntityRecord>(),
    Presentation: new Map<string, EntityRecord>(),
    PeriodCostLine: new Map<string, EntityRecord>(),
  };
  const removed = {
    Supply: new Set<string>(),
    Product: new Set<string>(),
    Presentation: new Set<string>(),
    PeriodCostLine: new Set<string>(),
  };
  const recipe = new Map<string, RecipeLine>();
  const packaging = new Map<string, PackagingLine>();
  // A deletion emits one row per field. Once the quantity row removes the line,
  // the following unit=null row must not bring it back.
  const removedRecipe = new Set<string>();
  const removedPackaging = new Set<string>();

  for (const raw of ordered) {
    const row = interpret(raw);

    if (COLLECTION_ENTITIES.has(row.entityType)) {
      const parts = splitCompositeId(row.entityId);
      if (!parts) throw new Error(`Malformed collection id: ${row.entityId}`);
      const key = row.entityId;
      const removed = row.entityType === "ProductIngredient" ? removedRecipe : removedPackaging;
      const lines = row.entityType === "ProductIngredient" ? recipe : packaging;

      // A later creation of the same business key reinstates the line.
      if (row.before === null && row.after !== null) removed.delete(key);
      if (removed.has(key)) continue;

      if (row.field === "quantity" && row.after === null) {
        removed.add(key);
        lines.delete(key);
        continue;
      }
      if (row.field !== "quantity" && row.field !== "unit") continue;

      const line =
        lines.get(key) ??
        (row.entityType === "ProductIngredient"
          ? { productId: parts.ownerId, supplyId: parts.itemId, quantity: null, unit: null }
          : { presentationId: parts.ownerId, supplyId: parts.itemId, quantity: null, unit: null });
      Object.assign(line, { [row.field]: row.after });
      lines.set(key, line as never);
      continue;
    }

    if (row.entityType === "Business") {
      businessFields[row.field] = row.after;
      continue;
    }

    const records = entities[row.entityType as keyof typeof entities];
    if (!records) throw new Error(`Unsupported entity type: ${row.entityType}`);
    const deleted = removed[row.entityType as keyof typeof removed];
    if (row.field === IDENTITY_FIELD[row.entityType] && row.after === null) {
      deleted.add(row.entityId);
      records.delete(row.entityId);
      continue;
    }
    if (deleted.has(row.entityId)) continue;
    Object.assign(recordFor(records, row.entityId).fields, { [row.field]: row.after });
  }

  return {
    business: Object.keys(businessFields).length > 0 ? businessFields : null,
    supplies: asArray(entities.Supply),
    products: asArray(entities.Product),
    presentations: asArray(entities.Presentation),
    periodCostLines: asArray(entities.PeriodCostLine),
    recipe: [...recipe.values()],
    packaging: [...packaging.values()],
  };
}

function decode(row: { before: StoredChangeValue | null; after: StoredChangeValue | null }) {
  return { before: row.before?.value ?? null, after: row.after?.value ?? null };
}

export async function currentBusinessSequence(
  db: Db | Tx,
  userId: VerifiedUserId,
  businessId: string,
): Promise<number> {
  const [row] = await db
    .select({ sequence: max(changes.sequence) })
    .from(changes)
    .where(and(eq(changes.userId, userId), eq(changes.businessId, businessId)));
  return row?.sequence ?? 0;
}

export async function reconstructBusinessState(
  db: Db | Tx,
  userId: VerifiedUserId,
  businessId: string,
  upToSequence: number,
): Promise<ReconstructedBusinessState> {
  const rows = await db
    .select()
    .from(changes)
    .where(
      and(
        eq(changes.userId, userId),
        eq(changes.businessId, businessId),
        lte(changes.sequence, upToSequence),
      ),
    )
    .orderBy(asc(changes.sequence));

  return applyChanges(
    rows.map((row) => ({
      sequence: row.sequence,
      schemaVersion: row.schemaVersion,
      entityType: row.entityType,
      entityId: row.entityId,
      field: row.field,
      ...decode(row),
    })),
  );
}
