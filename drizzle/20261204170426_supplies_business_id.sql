ALTER TABLE "supplies" ADD COLUMN "business_id" uuid;--> statement-breakpoint
-- Every owner of a supply needs a business. createSupplyService always creates
-- one first, so this only covers rows inserted outside the service.
INSERT INTO "businesses" ("name", "owner_user_id")
SELECT DISTINCT 'Mi negocio', "s"."user_id"
FROM "supplies" "s"
WHERE NOT EXISTS (
  SELECT 1 FROM "businesses" "b" WHERE "b"."owner_user_id" = "s"."user_id"
);--> statement-breakpoint
-- Same rule as getOrCreateDefaultBusiness: the oldest owned business wins.
UPDATE "supplies" "s"
SET "business_id" = (
  SELECT "b"."id"
  FROM "businesses" "b"
  WHERE "b"."owner_user_id" = "s"."user_id"
  ORDER BY "b"."created_at", "b"."id"
  LIMIT 1
);--> statement-breakpoint
ALTER TABLE "supplies" ALTER COLUMN "business_id" SET NOT NULL;--> statement-breakpoint
-- Declared here and not in lib/db/supplies/table.ts to avoid an import cycle
-- with lib/db/business/table.ts. drizzle-kit ignores FKs absent from its snapshot.
ALTER TABLE "supplies" ADD CONSTRAINT "supplies_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplies_business_id_idx" ON "supplies" USING btree ("business_id");
