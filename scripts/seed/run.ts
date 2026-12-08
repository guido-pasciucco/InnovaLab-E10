import type { SupabaseClient } from "@supabase/supabase-js";

import { cuitCheckDigit } from "@/lib/schemas/suppliers/cuit";
import type { VerifiedUserId } from "@/lib/services/auth";
import { addPeriodCostLineService } from "@/lib/services/business-cost";
import { closeDb } from "@/lib/services/db";
import {
  createPresentationService,
  getProductPresentationsService,
  updatePresentationService,
} from "@/lib/services/presentations";
import { createProductService } from "@/lib/services/products";
import { saveDefaultMarkupPercentService } from "@/lib/services/pricing";
import {
  acceptSupplierInviteService,
  createSupplierInviteService,
  registerSupplierService,
} from "@/lib/services/suppliers";
import { createSupplyService, getUserDefaultBusiness } from "@/lib/services/supplies";
import { createVersionService } from "@/lib/services/versions";

import {
  adminClient,
  assertTarget,
  createUser,
  deleteSeedUser,
  readEnv,
} from "./supabase-admin";
import { CATALOGS } from "./catalogs";
import type {
  SeedCatalog,
  SeedDemoSpec,
  SeedEmprendedorSpec,
  SeedLine,
  SeedProveedorSpec,
  SeedSupply,
} from "./types";
import { SEED_USERS } from "./users";

// Seed runner. The roster (users.ts) and the rubro catalogs (catalogs.ts) are
// plain data; this file only knows how to turn a spec into rows through the
// same services the UI uses. Every write records a change, so the catalog is
// replayable into a saved version.
//
//   bun run db:seed            local Supabase
//   bun run db:seed -- --remote  hosted target from .env

async function seedSupplies(
  userId: VerifiedUserId,
  supplies: SeedSupply[],
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const supply of supplies) {
    const row = await createSupplyService(userId, supply);
    ids.set(supply.name, row.id);
  }
  return ids;
}

// One generic catalog loader for every user kind, independent of its rubro.
async function seedCatalog(userId: VerifiedUserId, catalog: SeedCatalog): Promise<void> {
  const supplyIds = await seedSupplies(userId, catalog.supplies);

  const toLines = (lines: SeedLine[]) =>
    lines.map(({ supply, quantity, unit }) => {
      const supplyId = supplyIds.get(supply);
      if (!supplyId) throw new Error(`[seed] Unknown supply "${supply}"`);
      return { supplyId, quantity, unit };
    });

  for (const product of catalog.products) {
    const created = await createProductService(userId, {
      name: product.name,
      yieldQuantity: product.yieldQuantity,
      recipe: toLines(product.recipe),
    });

    // The product starts with the default "Unidad" presentation (#340). Seed
    // data assigns the planned capacity to each real commercial presentation.
    const createdView = await getProductPresentationsService(userId, created.id);
    const defaultPresentation = createdView?.presentations[0];
    const [firstPresentation, ...restPresentations] = product.presentations;
    if (!defaultPresentation || !firstPresentation) {
      continue;
    }

    await updatePresentationService(userId, defaultPresentation.id, {
      ...firstPresentation,
      packaging: toLines(firstPresentation.packaging),
    });
    for (const presentation of restPresentations) {
      await createPresentationService(userId, created.id, {
        ...presentation,
        packaging: toLines(presentation.packaging),
      });
    }
  }

  for (const line of catalog.periodCosts) await addPeriodCostLineService(userId, line);

  if (catalog.defaultMarkupPercent !== undefined) {
    await saveDefaultMarkupPercentService(userId, {
      defaultMarkupPercent: catalog.defaultMarkupPercent,
    });
  }
}

async function seedEmprendedor(
  admin: SupabaseClient,
  spec: SeedEmprendedorSpec,
): Promise<VerifiedUserId> {
  const userId = await createUser(admin, spec.email, spec.displayName);
  await seedCatalog(userId, CATALOGS[spec.catalogKey]);
  return userId;
}

function supplierCuit(cuitBase: string): string {
  const digit = cuitCheckDigit(cuitBase);
  if (digit === null) throw new Error(`[seed] CUIT base "${cuitBase}" has no check digit`);
  return `${cuitBase}${digit}`;
}

// Registered through the first emprendedor's invite (creating the supplier row
// and its first link), then linked to the rest with acceptSupplierInvite.
async function seedProveedor(
  admin: SupabaseClient,
  spec: SeedProveedorSpec,
  ownerIds: VerifiedUserId[],
): Promise<void> {
  const supplierId = await createUser(admin, spec.email, spec.displayName);
  const { profile } = spec;

  const [first, ...rest] = ownerIds;
  const firstInvite = await createSupplierInviteService(first, { label: profile.businessName });
  await registerSupplierService(supplierId, spec.email, firstInvite.token, {
    businessName: profile.businessName,
    cuit: supplierCuit(profile.cuitBase),
    contactName: profile.contactName,
    phone: profile.phone,
    categories: profile.categories,
    acceptTerms: true,
  });

  for (const ownerId of rest) {
    const invite = await createSupplierInviteService(ownerId, { label: profile.businessName });
    await acceptSupplierInviteService(supplierId, invite.token);
  }
}

async function seedDemo(admin: SupabaseClient, spec: SeedDemoSpec): Promise<void> {
  const userId = await createUser(admin, spec.email, spec.displayName);
  await seedCatalog(userId, CATALOGS[spec.catalogKey]);

  if (spec.saveVersion) {
    const business = await getUserDefaultBusiness(userId);
    if (!business) throw new Error(`[seed] ${spec.email} has no business`);
    await createVersionService(userId, business.id);
  }
}

async function seed(): Promise<void> {
  const env = readEnv();
  assertTarget(env);
  const admin = adminClient(env);

  const emprendedores = SEED_USERS.filter(
    (spec): spec is SeedEmprendedorSpec => spec.kind === "emprendedor",
  );
  const proveedores = SEED_USERS.filter(
    (spec): spec is SeedProveedorSpec => spec.kind === "proveedor",
  );
  const demos = SEED_USERS.filter((spec): spec is SeedDemoSpec => spec.kind === "demo");

  try {
    for (const spec of SEED_USERS) await deleteSeedUser(admin, spec.email);

    const ownerIds: VerifiedUserId[] = [];
    for (const spec of emprendedores) ownerIds.push(await seedEmprendedor(admin, spec));
    for (const spec of proveedores) await seedProveedor(admin, spec, ownerIds);
    for (const spec of demos) await seedDemo(admin, spec);

    const demoSummary = demos
      .map(
        (spec) =>
          `${spec.email} (${CATALOGS[spec.catalogKey].supplies.length} catalog items` +
          `${spec.saveVersion ? ", 1 version" : ""})`,
      )
      .join("; ");
    console.log(
      `Seeded ${emprendedores.length} emprendedores (${emprendedores.map((s) => s.email).join(", ")}) ` +
        `and ${proveedores.length} proveedores (${proveedores.map((s) => s.email).join(", ")}), ` +
        `each supplier linked to every emprendedor. Demo: ${demoSummary}.`,
    );
  } finally {
    await closeDb();
  }
}

await seed();
