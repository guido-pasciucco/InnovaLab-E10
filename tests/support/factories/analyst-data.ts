import { randomInt } from "node:crypto";

import type { AnalystView } from "@/lib/analyst/views";
import type { Db } from "@/lib/db/client";
import { businesses, presentationPackaging, presentations, productIngredients, products } from "@/lib/db/business/table";
import { businessCostLines } from "@/lib/db/costs/table";
import { suppliers } from "@/lib/db/suppliers/table";
import { supplies } from "@/lib/db/supplies/table";
import {
  purchaseOrderLines,
  purchaseOrders,
  tenderAwards,
  tenderDrafts,
  tenderItems,
  tenderNegotiations,
  tenderOffers,
  tenders,
} from "@/lib/db/tenders/table";

import { createUser } from "./user";

// Seeds exactly one row per `analyst` view for a user, so tests can compare ids
// and rows-per-view precisely. Writes through Drizzle (role `postgres`), the
// way the services do. Deleting the user cascades to all of it.

export type SeededAnalystData = {
  businessId: string;
  // Account created only so the tender views have a supplier to name.
  // Callers delete it with the session users; it does not cascade from them.
  supplierUserId: string;
  // Row id each view must return for this user.
  ids: Record<AnalystView, string>;
};

export async function seedAnalystData(db: Db, userId: string, label: string): Promise<SeededAnalystData> {
  const [business] = await db
    .insert(businesses)
    .values({ ownerUserId: userId, name: `Negocio ${label}` })
    .returning({ id: businesses.id });
  const [product] = await db
    .insert(products)
    .values({ businessId: business.id, name: `Producto ${label}` })
    .returning({ id: products.id });
  const [supply] = await db
    .insert(supplies)
    .values({ userId, businessId: business.id, name: `Insumo ${label}`, purchasePrice: "100.00" })
    .returning({ id: supplies.id });
  const [recipeLine] = await db
    .insert(productIngredients)
    .values({ productId: product.id, supplyId: supply.id, unit: "unidad", quantity: "2" })
    .returning({ id: productIngredients.id });
  const [expense] = await db
    .insert(businessCostLines)
    .values({
      businessId: business.id,
      period: "2026-11",
      concept: `Alquiler ${label}`,
      behavior: "fixed",
      traceability: "indirect",
      amountPeriod: "1000.00",
    })
    .returning({ id: businessCostLines.id });
  const [presentation] = await db
    .insert(presentations)
    .values({ productId: product.id, name: `Caja ${label}`, unitsPerPresentation: "6" })
    .returning({ id: presentations.id });
  const [packaging] = await db
    .insert(presentationPackaging)
    .values({ presentationId: presentation.id, supplyId: supply.id, unit: "unidad", quantity: "1" })
    .returning({ id: presentationPackaging.id });

  const supplier = await createUser();
  await db.insert(suppliers).values({
    userId: supplier.id,
    businessName: `Proveedor ${label}`,
    cuit: `20${randomInt(0, 1_000_000_000).toString().padStart(9, "0")}`,
    contactName: `Contacto ${label}`,
    phone: "1100000000",
    email: `proveedor-${label}@example.com`,
    categories: ["alimentos"],
    termsAcceptedAt: new Date(),
  });
  const startsAt = new Date("2026-12-01T12:00:00Z");
  const [tender] = await db
    .insert(tenders)
    .values({
      ownerUserId: userId,
      number: 1,
      roundHours: 6,
      roundCount: 2,
      decrementPercent: "10.00",
      startsAt,
      endsAt: new Date(startsAt.getTime() + 2 * 6 * 60 * 60 * 1000),
    })
    .returning({ id: tenders.id });
  const [item] = await db
    .insert(tenderItems)
    .values({
      tenderId: tender.id,
      supplyId: supply.id,
      position: 1,
      supplyName: `Insumo ${label}`,
      unit: "unidad",
      quantity: "2",
      startingPrice: "100.00",
      referencePrice: "90.00",
    })
    .returning({ id: tenderItems.id });
  const [negotiation] = await db
    .insert(tenderNegotiations)
    .values({
      tenderId: tender.id,
      supplierUserId: supplier.id,
      negotiationRequestedAt: startsAt,
      negotiationContact: "Llamar por la mañana",
    })
    .returning({ id: tenderNegotiations.id });
  const [offer] = await db
    .insert(tenderOffers)
    .values({ tenderItemId: item.id, supplierUserId: supplier.id, round: 1, unitPrice: "80.00" })
    .returning({ id: tenderOffers.id });
  const [award] = await db
    .insert(tenderAwards)
    .values({ tenderItemId: item.id, supplierUserId: supplier.id, unitPrice: "80.00" })
    .returning({ id: tenderAwards.id });
  const [order] = await db
    .insert(purchaseOrders)
    .values({
      ownerUserId: userId,
      tenderId: tender.id,
      supplierUserId: supplier.id,
      number: 1,
      deliveryTerms: "Retiro en el local",
      paymentTerms: "Contra entrega",
      total: "160.00",
      issuedAt: startsAt,
    })
    .returning({ id: purchaseOrders.id });
  const [line] = await db
    .insert(purchaseOrderLines)
    .values({
      orderId: order.id,
      tenderItemId: item.id,
      position: 1,
      supplyName: `Insumo ${label}`,
      unit: "unidad",
      quantity: "2",
      unitPrice: "80.00",
      lineTotal: "160.00",
    })
    .returning({ id: purchaseOrderLines.id });
  await db.insert(tenderDrafts).values({
    ownerUserId: userId,
    number: 1,
    content: {
      roundHours: "6",
      roundCount: "2",
      decrementPercent: "10",
      items: [{ supplyId: supply.id, quantity: "2", specs: "", startingPrice: "100" }],
    },
  });

  return {
    businessId: business.id,
    supplierUserId: supplier.id,
    ids: {
      products: product.id,
      supplies: supply.id,
      recipe_lines: recipeLine.id,
      business_expenses: expense.id,
      presentations: presentation.id,
      presentation_packaging: packaging.id,
      business: business.id,
      tenders: tender.id,
      tender_items: item.id,
      tender_negotiations: negotiation.id,
      tender_offers: offer.id,
      tender_awards: award.id,
      purchase_orders: order.id,
      purchase_order_lines: line.id,
      tender_drafts: userId,
      tender_draft_items: supply.id,
    },
  };
}

// Extra monthly expenses for one business, to test row limits and timeouts.
export async function seedExpenses(db: Db, businessId: string, count: number): Promise<void> {
  await db.insert(businessCostLines).values(
    Array.from({ length: count }, (_, index) => ({
      businessId,
      period: "2026-10",
      concept: `Gasto ${index}`,
      behavior: "fixed",
      traceability: "indirect",
      amountPeriod: "10.00",
    })),
  );
}
