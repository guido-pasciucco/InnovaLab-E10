import "server-only";

import { and, asc, desc, eq, exists, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod/v4";

import { latestAwards, type AwardRecord } from "@/lib/calc/purchaseOrder";
import { checkOffer, latestOffers, offerKey, type OfferRecord } from "@/lib/calc/tenderOffers";
import {
  buildComparison,
  isTenderVoid,
  itemsWithoutRoundOneOffers,
  type ComparisonItem,
} from "@/lib/calc/tenderResults";
import {
  catalogUnitPrice,
  currentRound,
  targetPrices,
  tenderEndsAt,
  tenderPhase,
  type TenderPhase,
} from "@/lib/calc/tenderRounds";
import { getDrizzleClient, type Db } from "@/lib/db/client";
import { profiles } from "@/lib/db/profile/table";
import { suppliers } from "@/lib/db/suppliers/table";
import { supplies } from "@/lib/db/supplies/table";
import {
  purchaseOrders,
  tenderAwards,
  tenderItems,
  tenderNegotiations,
  tenderOffers,
  tenders,
  type Tender,
} from "@/lib/db/tenders/table";
import { publishTenderInputSchema, submitOffersInputSchema } from "@/lib/db/tenders/validation";
import { AppError } from "@/lib/errors/app-error";
import { formatARS } from "@/lib/money/format";
import { offerAboveLastMessage, offerAboveStartingMessage } from "@/lib/schemas/tenders/fields";
import type { VerifiedUserId } from "@/lib/services/auth";
import { discardTenderDraftService, loadTenderDraft, type TenderDraft } from "@/lib/services/tender-drafts";
import { suppliesOwnedBy } from "./supply-ownership";

// Supply tenders, emprendedor and supplier sides (docs/flujos/09-licitaciones.md,
// issue #309). Owner scoping: emprendedor reads and writes filter by
// owner_user_id; every registered supplier may see every active tender (RN-05
// rewritten) and only its own offers. Services throw; doors translate. `now` is
// a parameter so the clock-driven rules (rounds, closing) are testable; doors
// leave the default (the server clock, RN-12).

const UNNAMED_OWNER = "Emprendedor sin nombre";
// How long the "closed" and "cancelled" notices stay in the panels (RN-24).
const NOTICE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const tenderIdSchema = z.uuid();

export type { TenderPhase };

// ---------------------------------------------------------------------------
// Publish (RN-01 to RN-03)
// ---------------------------------------------------------------------------

export type TenderFormSupply = {
  id: string;
  name: string;
  kind: string;
  unit: string;
  suggestedPrice: string;
};

export type TenderFormData = {
  draft: TenderDraft | null;
  supplies: TenderFormSupply[];
  activeTender: { id: string; number: number } | null;
};

async function findActiveTender(userId: VerifiedUserId, db: Db | Tx, now: Date) {
  const [row] = await db
    .select({ id: tenders.id, number: tenders.number })
    .from(tenders)
    .where(and(eq(tenders.ownerUserId, userId), isNull(tenders.cancelledAt), gt(tenders.endsAt, now)))
    .limit(1);
  return row ?? null;
}

// What the publish form needs: the catalog with the suggested starting price
// (RN-02) and the active tender if there is one (RN-03). There is no supplier
// selection any more: every registered supplier may participate (#309).
export async function getTenderFormDataService(
  userId: VerifiedUserId,
  draftId: string | null = null,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<TenderFormData> {
  const [catalog, activeTender] = await Promise.all([
    db
      .select()
      .from(supplies)
      .where(suppliesOwnedBy(userId))
      .orderBy(asc(supplies.name), asc(supplies.id)),
    findActiveTender(userId, db, now),
  ]);

  const draft = await loadTenderDraft(userId, draftId, new Set(catalog.map((supply) => supply.id)), db);

  return {
    draft,
    supplies: catalog.map((supply) => ({
      id: supply.id,
      name: supply.name,
      kind: supply.kind,
      unit: supply.purchaseUnit,
      suggestedPrice: catalogUnitPrice(supply.purchasePrice, supply.purchaseQuantity),
    })),
    activeTender,
  };
}

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function publishTenderService(
  userId: VerifiedUserId,
  input: unknown,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<{ id: string; number: number }> {
  const data = publishTenderInputSchema.parse(input);
  const supplyIds = data.items.map((item) => item.supplyId);

  return db.transaction(async (tx) => {
    // Serializes publishes of the same emprendedor, so the correlative number
    // and the "one active tender" check cannot race.
    await tx.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, userId)).for("update");

    if (await findActiveTender(userId, tx, now)) throw new AppError("TENDER_ACTIVE_EXISTS");

    const catalog = await tx
      .select()
      .from(supplies)
      .where(and(suppliesOwnedBy(userId), inArray(supplies.id, supplyIds)));
    if (catalog.length !== supplyIds.length) throw new AppError("TENDER_SUPPLY_NOT_FOUND");
    const supplyById = new Map(catalog.map((supply) => [supply.id, supply]));

    const [last] = await tx
      .select({ number: sql<number | null>`max(${tenders.number})` })
      .from(tenders)
      .where(eq(tenders.ownerUserId, userId));
    const number = Number(last?.number ?? 0) + 1;

    const [tender] = await tx
      .insert(tenders)
      .values({
        ownerUserId: userId,
        number,
        roundHours: data.roundHours,
        roundCount: data.roundCount,
        decrementPercent: data.decrementPercent,
        startsAt: now,
        endsAt: tenderEndsAt(now, data.roundHours, data.roundCount),
        createdAt: now,
      })
      .returning({ id: tenders.id, number: tenders.number });
    if (!tender) throw new AppError("INTERNAL", { cause: "publishTenderService: no row returned" });

    await tx.insert(tenderItems).values(
      data.items.map((item, index) => {
        const supply = supplyById.get(item.supplyId)!;
        return {
          tenderId: tender.id,
          supplyId: supply.id,
          position: index + 1,
          supplyName: supply.name,
          unit: supply.purchaseUnit,
          quantity: item.quantity,
          specs: item.specs,
          startingPrice: item.startingPrice,
          referencePrice: catalogUnitPrice(supply.purchasePrice, supply.purchaseQuantity),
          createdAt: now,
        };
      }),
    );

    // No invitations: publishing makes the tender visible to every registered
    // supplier (#309). Only the draft being continued became this tender; any
    // other draft stays available (N-31).
    if (data.draftId) await discardTenderDraftService(userId, data.draftId, tx);

    return tender;
  });
}

// RN-03: "solo puede cancelarse antes del cierre." Also the RN-18 way out.
export async function cancelTenderService(
  userId: VerifiedUserId,
  tenderId: string,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<{ cancelledAt: Date }> {
  const tender = await getOwnedTender(userId, tenderId, db);
  const [row] = await db
    .update(tenders)
    .set({ cancelledAt: now })
    .where(and(eq(tenders.id, tender.id), isNull(tenders.cancelledAt), gt(tenders.endsAt, now)))
    .returning({ cancelledAt: tenders.cancelledAt });
  if (!row?.cancelledAt) throw new AppError("TENDER_NOT_ACTIVE");
  return { cancelledAt: row.cancelledAt };
}

// ---------------------------------------------------------------------------
// Emprendedor reads
// ---------------------------------------------------------------------------

// The tender row if it belongs to the user; TENDER_NOT_FOUND otherwise
// (missing, foreign and malformed ids look the same).
export async function getOwnedTender(userId: VerifiedUserId, tenderId: string, db: Db | Tx): Promise<Tender> {
  if (!tenderIdSchema.safeParse(tenderId).success) throw new AppError("TENDER_NOT_FOUND");
  const [tender] = await db
    .select()
    .from(tenders)
    .where(and(eq(tenders.id, tenderId), eq(tenders.ownerUserId, userId)))
    .limit(1);
  if (!tender) throw new AppError("TENDER_NOT_FOUND");
  return tender;
}

export type TenderSummary = {
  id: string;
  number: number;
  phase: TenderPhase;
  startsAt: Date;
  endsAt: Date;
  currentRound: number | null;
  roundCount: number;
  itemCount: number;
  supplierCount: number;
};

export async function listTendersService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<TenderSummary[]> {
  const rows = await db
    .select()
    .from(tenders)
    .where(eq(tenders.ownerUserId, userId))
    .orderBy(desc(tenders.number));
  if (rows.length === 0) return [];

  const ids = rows.map((tender) => tender.id);
  const [itemCounts, supplierCounts] = await Promise.all([
    db
      .select({ tenderId: tenderItems.tenderId, count: sql<number>`count(*)::int` })
      .from(tenderItems)
      .where(inArray(tenderItems.tenderId, ids))
      .groupBy(tenderItems.tenderId),
    db
      .select({
        tenderId: tenderItems.tenderId,
        count: sql<number>`count(distinct ${tenderOffers.supplierUserId})::int`,
      })
      .from(tenderOffers)
      .innerJoin(tenderItems, eq(tenderItems.id, tenderOffers.tenderItemId))
      .where(inArray(tenderItems.tenderId, ids))
      .groupBy(tenderItems.tenderId),
  ]);
  const itemsBy = new Map(itemCounts.map((row) => [row.tenderId, Number(row.count)]));
  const suppliersBy = new Map(supplierCounts.map((row) => [row.tenderId, Number(row.count)]));

  return rows.map((tender) => ({
    id: tender.id,
    number: tender.number,
    phase: tenderPhase(tender, now),
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    currentRound: tenderPhase(tender, now) === "active" ? currentRound(tender, now) : null,
    roundCount: tender.roundCount,
    itemCount: itemsBy.get(tender.id) ?? 0,
    supplierCount: suppliersBy.get(tender.id) ?? 0,
  }));
}

export type TenderDetailItem = {
  id: string;
  position: number;
  supplyName: string;
  unit: string;
  quantity: string;
  specs: string;
  startingPrice: string;
  referencePrice: string | null;
  targets: string[];
  currentTarget: string | null;
};

export type TenderDetailSupplier = {
  supplierUserId: string;
  businessName: string;
  cuit: string;
  contactName: string;
  phone: string;
  email: string;
  categories: string[];
  negotiationRequestedAt: Date | null;
  negotiationContact: string | null;
};

export type TenderDetail = {
  id: string;
  number: number;
  phase: TenderPhase;
  startsAt: Date;
  endsAt: Date;
  roundHours: number;
  roundCount: number;
  decrementPercent: string;
  currentRound: number | null;
  cancelledAt: Date | null;
  noOfferWarningAckAt: Date | null;
  thankYouNoteAt: Date | null;
  items: TenderDetailItem[];
  // Suppliers that quoted this tender, with their identity (RN-08). They are
  // the participants now that invitations no longer exist (#309).
  suppliers: TenderDetailSupplier[];
  // Every offer, oldest first (RN-08: with identity, from the start).
  offers: OfferRecord[];
  // RN-18: items without offers in round 1, while the warning is pending.
  noOfferWarning: { itemIds: string[] } | null;
  // RN-13: the comparative table, once the tender closed (not cancelled).
  comparison: ComparisonItem[] | null;
  // RN-19: closed with no offer for any item.
  isVoid: boolean;
  // RN-14: the current choice per item, in item order.
  awards: { itemId: string; supplierUserId: string; unitPrice: string; createdAt: Date }[];
  // RN-15: issued purchase orders.
  orders: { id: string; number: number; supplierUserId: string; issuedAt: Date; total: string }[];
};

// Every choice of a tender, oldest first (earlier choices stay in the history).
export async function loadAwards(tenderId: string, db: Db | Tx): Promise<AwardRecord[]> {
  return db
    .select({
      id: tenderAwards.id,
      itemId: tenderAwards.tenderItemId,
      supplierUserId: tenderAwards.supplierUserId,
      unitPrice: tenderAwards.unitPrice,
      createdAt: tenderAwards.createdAt,
    })
    .from(tenderAwards)
    .innerJoin(tenderItems, eq(tenderItems.id, tenderAwards.tenderItemId))
    .where(eq(tenderItems.tenderId, tenderId))
    .orderBy(asc(tenderAwards.createdAt));
}

// RN-18: shown once the first round is over, while the tender is active and
// the emprendedor has not chosen to let it continue.
function pendingNoOfferWarning(
  tender: Tender,
  items: readonly { id: string }[],
  offers: readonly OfferRecord[],
  now: Date,
): { itemIds: string[] } | null {
  if (tenderPhase(tender, now) !== "active" || tender.noOfferWarningAckAt) return null;
  if ((currentRound(tender, now) ?? 0) < 2) return null;
  const itemIds = itemsWithoutRoundOneOffers(items, offers);
  return itemIds.length > 0 ? { itemIds } : null;
}

// Offers of a tender, oldest first; optionally only one supplier's.
export async function loadOffers(
  tenderId: string,
  db: Db | Tx,
  supplierUserId?: string,
): Promise<OfferRecord[]> {
  return db
    .select({
      id: tenderOffers.id,
      itemId: tenderOffers.tenderItemId,
      supplierUserId: tenderOffers.supplierUserId,
      round: tenderOffers.round,
      unitPrice: tenderOffers.unitPrice,
      createdAt: tenderOffers.createdAt,
    })
    .from(tenderOffers)
    .innerJoin(tenderItems, eq(tenderItems.id, tenderOffers.tenderItemId))
    .where(
      supplierUserId
        ? and(eq(tenderItems.tenderId, tenderId), eq(tenderOffers.supplierUserId, supplierUserId))
        : eq(tenderItems.tenderId, tenderId),
    )
    .orderBy(asc(tenderOffers.createdAt), asc(tenderOffers.round), desc(tenderOffers.unitPrice));
}

async function loadItems(tender: Tender, db: Db | Tx, now: Date): Promise<TenderDetailItem[]> {
  const rows = await db
    .select()
    .from(tenderItems)
    .where(eq(tenderItems.tenderId, tender.id))
    .orderBy(asc(tenderItems.position));
  const round = tenderPhase(tender, now) === "active" ? currentRound(tender, now) : null;

  return rows.map((item) => {
    const targets = targetPrices(item.startingPrice, tender.decrementPercent, tender.roundCount);
    return {
      id: item.id,
      position: item.position,
      supplyName: item.supplyName,
      unit: item.unit,
      quantity: item.quantity,
      specs: item.specs,
      startingPrice: item.startingPrice,
      referencePrice: item.referencePrice,
      targets,
      currentTarget: round ? targets[round - 1] : null,
    };
  });
}

// Suppliers that quoted a tender, with their public registry data and the
// negotiation state of this tender (RN-08, RN-21).
async function loadTenderSuppliers(tenderId: string, db: Db | Tx): Promise<TenderDetailSupplier[]> {
  const quoted = await db
    .selectDistinct({ supplierUserId: tenderOffers.supplierUserId })
    .from(tenderOffers)
    .innerJoin(tenderItems, eq(tenderItems.id, tenderOffers.tenderItemId))
    .where(eq(tenderItems.tenderId, tenderId));
  if (quoted.length === 0) return [];

  return db
    .select({
      supplierUserId: suppliers.userId,
      businessName: suppliers.businessName,
      cuit: suppliers.cuit,
      contactName: suppliers.contactName,
      phone: suppliers.phone,
      email: suppliers.email,
      categories: suppliers.categories,
      negotiationRequestedAt: tenderNegotiations.negotiationRequestedAt,
      negotiationContact: tenderNegotiations.negotiationContact,
    })
    .from(suppliers)
    .leftJoin(
      tenderNegotiations,
      and(
        eq(tenderNegotiations.tenderId, tenderId),
        eq(tenderNegotiations.supplierUserId, suppliers.userId),
      ),
    )
    .where(inArray(suppliers.userId, quoted.map((row) => row.supplierUserId)))
    .orderBy(asc(suppliers.businessName));
}

// Full detail for the emprendedor: terms, items with every round's target,
// and the suppliers that participated with their identity (RN-08).
export async function getTenderDetailService(
  userId: VerifiedUserId,
  tenderId: string,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<TenderDetail> {
  const tender = await getOwnedTender(userId, tenderId, db);
  const [items, tenderSuppliers, offers, awards, orders] = await Promise.all([
    loadItems(tender, db, now),
    loadTenderSuppliers(tender.id, db),
    loadOffers(tender.id, db),
    loadAwards(tender.id, db),
    db
      .select({
        id: purchaseOrders.id,
        number: purchaseOrders.number,
        supplierUserId: purchaseOrders.supplierUserId,
        issuedAt: purchaseOrders.issuedAt,
        total: purchaseOrders.total,
      })
      .from(purchaseOrders)
      .where(eq(purchaseOrders.tenderId, tender.id))
      .orderBy(asc(purchaseOrders.number)),
  ]);
  const currentAwards = latestAwards(awards);

  const phase = tenderPhase(tender, now);
  const comparison = phase === "closed" ? buildComparison(items, tenderSuppliers, offers) : null;
  return {
    id: tender.id,
    number: tender.number,
    phase,
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    roundHours: tender.roundHours,
    roundCount: tender.roundCount,
    decrementPercent: tender.decrementPercent,
    currentRound: phase === "active" ? currentRound(tender, now) : null,
    cancelledAt: tender.cancelledAt,
    noOfferWarningAckAt: tender.noOfferWarningAckAt,
    thankYouNoteAt: tender.thankYouNoteAt,
    items,
    suppliers: tenderSuppliers,
    offers,
    noOfferWarning: pendingNoOfferWarning(tender, items, offers, now),
    comparison,
    isVoid: comparison !== null && isTenderVoid(comparison),
    awards: items.flatMap((item) => {
      const award = currentAwards.get(item.id);
      return award
        ? [{ itemId: item.id, supplierUserId: award.supplierUserId, unitPrice: award.unitPrice, createdAt: award.createdAt }]
        : [];
    }),
    orders,
  };
}

// RN-16: a supplier "no elegido" has no current choice in the tender.
export function isAwarded(awards: readonly AwardRecord[], supplierUserId: string): boolean {
  return [...latestAwards(awards).values()].some((award) => award.supplierUserId === supplierUserId);
}

// RN-18: "El emprendedor puede dejarla seguir": hides the warning; the tender
// goes on unchanged (which is also what happens if the emprendedor does
// nothing).
export async function acknowledgeNoOfferWarningService(
  userId: VerifiedUserId,
  tenderId: string,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<void> {
  const tender = await getOwnedTender(userId, tenderId, db);
  const [row] = await db
    .update(tenders)
    .set({ noOfferWarningAckAt: now })
    .where(and(eq(tenders.id, tender.id), isNull(tenders.cancelledAt), gt(tenders.endsAt, now)))
    .returning({ id: tenders.id });
  if (!row) throw new AppError("TENDER_NOT_ACTIVE");
}

// ---------------------------------------------------------------------------
// Supplier reads (RN-06, RN-07, issue #309: no invitation filter)
// ---------------------------------------------------------------------------

export type SupplierTenderSummary = {
  id: string;
  number: number;
  ownerUserId: string;
  ownerName: string;
  phase: TenderPhase;
  startsAt: Date;
  endsAt: Date;
  currentRound: number | null;
  roundCount: number;
};

// Every active tender is visible to every registered supplier. Closed and
// cancelled ones stay visible only to suppliers that took part in them, so the
// history remains "solo lo suyo" (RN-17).
export async function listSupplierTendersService(
  supplierUserId: VerifiedUserId,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<SupplierTenderSummary[]> {
  const quoted = exists(
    db
      .select({ one: sql`1` })
      .from(tenderOffers)
      .innerJoin(tenderItems, eq(tenderItems.id, tenderOffers.tenderItemId))
      .where(and(eq(tenderItems.tenderId, tenders.id), eq(tenderOffers.supplierUserId, supplierUserId))),
  );
  const awarded = exists(
    db
      .select({ one: sql`1` })
      .from(tenderAwards)
      .innerJoin(tenderItems, eq(tenderItems.id, tenderAwards.tenderItemId))
      .where(and(eq(tenderItems.tenderId, tenders.id), eq(tenderAwards.supplierUserId, supplierUserId))),
  );
  const rows = await db
    .select({ tender: tenders, ownerName: profiles.displayName })
    .from(tenders)
    .innerJoin(profiles, eq(profiles.id, tenders.ownerUserId))
    .where(
      or(and(isNull(tenders.cancelledAt), gt(tenders.endsAt, now)), quoted, awarded) ?? undefined,
    )
    .orderBy(desc(tenders.startsAt));

  return rows.map(({ tender, ownerName }) => {
    const phase = tenderPhase(tender, now);
    return {
      id: tender.id,
      number: tender.number,
      ownerUserId: tender.ownerUserId,
      ownerName: ownerName ?? UNNAMED_OWNER,
      phase,
      startsAt: tender.startsAt,
      endsAt: tender.endsAt,
      currentRound: phase === "active" ? currentRound(tender, now) : null,
      roundCount: tender.roundCount,
    };
  });
}

export type SupplierTenderItem = {
  id: string;
  supplyName: string;
  unit: string;
  quantity: string;
  specs: string;
  startingPrice: string;
  currentTarget: string | null;
  // This supplier's current offer (latest) and its history, oldest first.
  myLastPrice: string | null;
  myOffers: { round: number; unitPrice: string; createdAt: Date }[];
};

export type SupplierTenderView = {
  id: string;
  number: number;
  ownerName: string;
  phase: TenderPhase;
  startsAt: Date;
  endsAt: Date;
  currentRound: number | null;
  roundCount: number;
  roundHours: number;
  items: SupplierTenderItem[];
  negotiation: { requestedAt: Date; contact: string } | null;
  showThankYouNote: boolean;
};

// The tender and its owner, provided it is active or this supplier took part
// in it; TENDER_NOT_FOUND otherwise (missing, foreign and malformed ids look
// the same).
async function getTenderForSupplier(
  supplierUserId: VerifiedUserId,
  tenderId: string,
  db: Db | Tx,
  now: Date,
  // Writes check the phase after loading the tender, so a late offer gets
  // TENDER_NOT_ACTIVE even from a supplier that never took part (RN-12).
  requireParticipation = true,
): Promise<{ tender: Tender; ownerName: string }> {
  if (!tenderIdSchema.safeParse(tenderId).success) throw new AppError("TENDER_NOT_FOUND");
  const [row] = await db
    .select({ tender: tenders, ownerName: profiles.displayName })
    .from(tenders)
    .innerJoin(profiles, eq(profiles.id, tenders.ownerUserId))
    .where(eq(tenders.id, tenderId))
    .limit(1);
  if (!row) throw new AppError("TENDER_NOT_FOUND");
  if (tenderPhase(row.tender, now) === "active" || !requireParticipation) {
    return { tender: row.tender, ownerName: row.ownerName ?? UNNAMED_OWNER };
  }

  const [own] = await db
    .select({ id: tenderOffers.id })
    .from(tenderOffers)
    .innerJoin(tenderItems, eq(tenderItems.id, tenderOffers.tenderItemId))
    .where(and(eq(tenderItems.tenderId, tenderId), eq(tenderOffers.supplierUserId, supplierUserId)))
    .limit(1);
  const [awarded] = await db
    .select({ id: tenderAwards.id })
    .from(tenderAwards)
    .innerJoin(tenderItems, eq(tenderItems.id, tenderAwards.tenderItemId))
    .where(and(eq(tenderItems.tenderId, tenderId), eq(tenderAwards.supplierUserId, supplierUserId)))
    .limit(1);
  if (!own && !awarded) throw new AppError("TENDER_NOT_FOUND");
  return { tender: row.tender, ownerName: row.ownerName ?? UNNAMED_OWNER };
}

// What the supplier may see (RN-06): start and end, items, quantities,
// starting price and the target in force. Never the catalog reference price
// (RN-07), the % de baja, the other suppliers or their offers.
export async function getSupplierTenderService(
  supplierUserId: VerifiedUserId,
  tenderId: string,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<SupplierTenderView> {
  const { tender, ownerName } = await getTenderForSupplier(supplierUserId, tenderId, db, now);
  const [items, offers, awards, negotiations] = await Promise.all([
    loadItems(tender, db, now),
    loadOffers(tender.id, db, supplierUserId),
    loadAwards(tender.id, db),
    db
      .select()
      .from(tenderNegotiations)
      .where(
        and(
          eq(tenderNegotiations.tenderId, tender.id),
          eq(tenderNegotiations.supplierUserId, supplierUserId),
        ),
      )
      .limit(1),
  ]);
  const latest = latestOffers(offers);
  const phase = tenderPhase(tender, now);
  const negotiation = negotiations[0];

  return {
    id: tender.id,
    number: tender.number,
    ownerName,
    phase,
    startsAt: tender.startsAt,
    endsAt: tender.endsAt,
    currentRound: phase === "active" ? currentRound(tender, now) : null,
    roundCount: tender.roundCount,
    roundHours: tender.roundHours,
    items: items.map((item) => ({
      id: item.id,
      supplyName: item.supplyName,
      unit: item.unit,
      quantity: item.quantity,
      specs: item.specs,
      startingPrice: item.startingPrice,
      currentTarget: item.currentTarget,
      myLastPrice: latest.get(offerKey(supplierUserId, item.id))?.unitPrice ?? null,
      myOffers: offers
        .filter((offer) => offer.itemId === item.id)
        .map((offer) => ({ round: offer.round, unitPrice: offer.unitPrice, createdAt: offer.createdAt })),
    })),
    negotiation:
      negotiation?.negotiationRequestedAt && negotiation.negotiationContact
        ? { requestedAt: negotiation.negotiationRequestedAt, contact: negotiation.negotiationContact }
        : null,
    // #309: the thank-you note reaches every registered supplier without an
    // award, including those that did not quote.
    showThankYouNote: tender.thankYouNoteAt !== null && !isAwarded(awards, supplierUserId),
  };
}

// ---------------------------------------------------------------------------
// Offers (RN-10, RN-12, RN-20)
// ---------------------------------------------------------------------------

// One submission of the supplier's offer form: one price per item it quotes
// (blank items are not quoted, RN-20). Every price is checked against the
// supplier's own last price for that item, or the starting price for a first
// offer (RN-10); if any fails, nothing is saved and each message goes under its
// item. The round is the one in force on the server clock (RN-12).
export async function submitOffersService(
  supplierUserId: VerifiedUserId,
  tenderId: string,
  input: unknown,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<{ round: number; count: number }> {
  const { offers } = submitOffersInputSchema.parse(input);
  const [registered] = await db
    .select({ userId: suppliers.userId })
    .from(suppliers)
    .where(eq(suppliers.userId, supplierUserId))
    .limit(1);
  if (!registered) throw new AppError("SUPPLIER_REQUIRED");
  const { tender } = await getTenderForSupplier(supplierUserId, tenderId, db, now, false);

  const round = tenderPhase(tender, now) === "active" ? currentRound(tender, now) : null;
  if (round === null) throw new AppError("TENDER_NOT_ACTIVE");

  return db.transaction(async (tx) => {
    // Serializes this supplier's submissions, so two quick submissions cannot
    // both pass the "not above the last price" check. Without invitations we
    // lock the supplier row (#309).
    await tx
      .select({ userId: suppliers.userId })
      .from(suppliers)
      .where(eq(suppliers.userId, supplierUserId))
      .for("update");

    const items = await tx
      .select({ id: tenderItems.id, startingPrice: tenderItems.startingPrice })
      .from(tenderItems)
      .where(eq(tenderItems.tenderId, tender.id));
    const itemById = new Map(items.map((item) => [item.id, item]));
    if (offers.some((offer) => !itemById.has(offer.itemId))) throw new AppError("TENDER_NOT_FOUND");

    const latest = latestOffers(await loadOffers(tender.id, tx, supplierUserId));
    const fieldErrors: Record<string, string[]> = {};
    for (const offer of offers) {
      const item = itemById.get(offer.itemId)!;
      const lastPrice = latest.get(offerKey(supplierUserId, item.id))?.unitPrice ?? null;
      const check = checkOffer(offer.unitPrice, { startingPrice: item.startingPrice, lastPrice });
      if (!check.ok) {
        fieldErrors[`price-${item.id}`] = [
          check.reason === "above_starting"
            ? offerAboveStartingMessage(formatARS(item.startingPrice))
            : offerAboveLastMessage(formatARS(lastPrice!)),
        ];
      }
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw new AppError("VALIDATION", { formErrors: [], fieldErrors });
    }

    await tx.insert(tenderOffers).values(
      offers.map((offer) => ({
        tenderItemId: offer.itemId,
        supplierUserId,
        round,
        unitPrice: offer.unitPrice,
        createdAt: now,
      })),
    );

    return { round, count: offers.length };
  });
}

// ---------------------------------------------------------------------------
// Panel notices (RN-24: every notice shows only in the app's panel)
// ---------------------------------------------------------------------------

// Notices are derived from the tender state on every read, so there is no
// notification table to keep in sync and nothing is ever sent outside the app.

async function offersByTender(tenderIds: string[], db: Db): Promise<Map<string, OfferRecord[]>> {
  const byTender = new Map<string, OfferRecord[]>();
  if (tenderIds.length === 0) return byTender;
  const rows = await db
    .select({
      tenderId: tenderItems.tenderId,
      id: tenderOffers.id,
      itemId: tenderOffers.tenderItemId,
      supplierUserId: tenderOffers.supplierUserId,
      round: tenderOffers.round,
      unitPrice: tenderOffers.unitPrice,
      createdAt: tenderOffers.createdAt,
    })
    .from(tenderOffers)
    .innerJoin(tenderItems, eq(tenderItems.id, tenderOffers.tenderItemId))
    .where(inArray(tenderItems.tenderId, tenderIds));
  for (const { tenderId, ...offer } of rows) {
    byTender.set(tenderId, [...(byTender.get(tenderId) ?? []), offer]);
  }
  return byTender;
}

const isRecent = (instant: Date, now: Date) => now.getTime() - instant.getTime() < NOTICE_DAYS * DAY_MS;

export type TenderNotice =
  | { kind: "no_offers"; tenderId: string; number: number; items: string[] }
  | { kind: "closed"; tenderId: string; number: number; isVoid: boolean };

// The emprendedor's notices: items without offers after round 1 (RN-18) and
// the close with the comparative table ready (RN-24), for a week.
export async function listTenderNoticesService(
  userId: VerifiedUserId,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<TenderNotice[]> {
  const rows = await db.select().from(tenders).where(eq(tenders.ownerUserId, userId)).orderBy(desc(tenders.number));
  const relevant = rows.filter((tender) => {
    const phase = tenderPhase(tender, now);
    return phase === "active" || (phase === "closed" && isRecent(tender.endsAt, now));
  });
  if (relevant.length === 0) return [];

  const ids = relevant.map((tender) => tender.id);
  const [items, offers] = await Promise.all([
    db
      .select({ id: tenderItems.id, tenderId: tenderItems.tenderId, supplyName: tenderItems.supplyName })
      .from(tenderItems)
      .where(inArray(tenderItems.tenderId, ids))
      .orderBy(asc(tenderItems.position)),
    offersByTender(ids, db),
  ]);

  const notices: TenderNotice[] = [];
  for (const tender of relevant) {
    const own = items.filter((item) => item.tenderId === tender.id);
    const tenderOffersList = offers.get(tender.id) ?? [];
    if (tenderPhase(tender, now) === "active") {
      const warning = pendingNoOfferWarning(tender, own, tenderOffersList, now);
      if (warning) {
        notices.push({
          kind: "no_offers",
          tenderId: tender.id,
          number: tender.number,
          items: own.filter((item) => warning.itemIds.includes(item.id)).map((item) => item.supplyName),
        });
      }
    } else {
      notices.push({ kind: "closed", tenderId: tender.id, number: tender.number, isVoid: tenderOffersList.length === 0 });
    }
  }
  return notices;
}

// canOpen: whether the supplier may open the tender page. Matches
// getTenderForSupplier: an active tender, or one it quoted or was awarded in.
// A closed tender reaches every registered supplier as a notice, so the link
// is only offered when the page will not answer TENDER_NOT_FOUND.
type SupplierNoticeBase = { tenderId: string; number: number; ownerName: string; canOpen: boolean };

export type SupplierNotice =
  | (SupplierNoticeBase & { kind: "round"; round: number; roundCount: number })
  | (SupplierNoticeBase & { kind: "negotiation"; contact: string })
  | (SupplierNoticeBase & { kind: "thank_you" })
  | (SupplierNoticeBase & { kind: "closed" })
  | (SupplierNoticeBase & { kind: "cancelled" });

// The supplier's notices (RN-24): a new round with a new target for every
// active tender, plus negotiation requests (RN-21), the thank-you note (RN-16)
// and the close/cancellation of the tenders it can see.
export async function listSupplierNoticesService(
  supplierUserId: VerifiedUserId,
  db: Db = getDrizzleClient(),
  now: Date = new Date(),
): Promise<SupplierNotice[]> {
  const rows = await db
    .select({ tender: tenders, ownerName: profiles.displayName })
    .from(tenders)
    .innerJoin(profiles, eq(profiles.id, tenders.ownerUserId))
    .orderBy(desc(tenders.startsAt));
  if (rows.length === 0) return [];

  const [negotiations, awards, quoted] = await Promise.all([
    db
      .select()
      .from(tenderNegotiations)
      .where(eq(tenderNegotiations.supplierUserId, supplierUserId)),
    db
      .select({ tenderId: tenderItems.tenderId, supplierUserId: tenderAwards.supplierUserId })
      .from(tenderAwards)
      .innerJoin(tenderItems, eq(tenderItems.id, tenderAwards.tenderItemId))
      .where(eq(tenderAwards.supplierUserId, supplierUserId)),
    db
      .selectDistinct({ tenderId: tenderItems.tenderId })
      .from(tenderOffers)
      .innerJoin(tenderItems, eq(tenderItems.id, tenderOffers.tenderItemId))
      .where(eq(tenderOffers.supplierUserId, supplierUserId)),
  ]);
  const negotiationBy = new Map(negotiations.map((row) => [row.tenderId, row]));
  const awardedTenders = new Set(awards.map((row) => row.tenderId));
  const quotedTenders = new Set(quoted.map((row) => row.tenderId));

  const notices: SupplierNotice[] = [];
  for (const { tender, ownerName } of rows) {
    const phase = tenderPhase(tender, now);
    const base = {
      tenderId: tender.id,
      number: tender.number,
      ownerName: ownerName ?? UNNAMED_OWNER,
      canOpen: phase === "active" || quotedTenders.has(tender.id) || awardedTenders.has(tender.id),
    };
    const negotiation = negotiationBy.get(tender.id);
    if (
      negotiation?.negotiationRequestedAt &&
      negotiation.negotiationContact &&
      isRecent(negotiation.negotiationRequestedAt, now)
    ) {
      notices.push({ ...base, kind: "negotiation", contact: negotiation.negotiationContact });
    }
    if (tender.thankYouNoteAt && isRecent(tender.thankYouNoteAt, now) && !awardedTenders.has(tender.id)) {
      notices.push({ ...base, kind: "thank_you" });
    }
    if (phase === "active") {
      const round = currentRound(tender, now)!;
      if (round >= 2) notices.push({ ...base, kind: "round", round, roundCount: tender.roundCount });
    } else if (phase === "closed" && isRecent(tender.endsAt, now)) {
      notices.push({ ...base, kind: "closed" });
    } else if (phase === "cancelled" && tender.cancelledAt && isRecent(tender.cancelledAt, now)) {
      notices.push({ ...base, kind: "cancelled" });
    }
  }
  return notices;
}
