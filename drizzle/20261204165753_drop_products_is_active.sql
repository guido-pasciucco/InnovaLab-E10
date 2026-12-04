-- D50: deleting a product is a hard delete. Products already marked inactive
-- were deleted by their owner. Any recipe or presentation still attached
-- (rows deactivated before D35) cascades with them; the change log keeps their
-- history for saved versions.
DELETE FROM "products" WHERE "is_active" = false;--> statement-breakpoint
-- analyst.products exposes is_active, so it must go before the column.
DROP VIEW IF EXISTS analyst.products;--> statement-breakpoint
CREATE VIEW analyst.products WITH (security_barrier = true) AS
SELECT
  p.id,
  p.name,
  p.sku_or_slug,
  p.monthly_capacity,
  p.yield_quantity,
  p.created_at,
  p.updated_at
FROM public.products p
JOIN public.businesses b ON b.id = p.business_id
WHERE b.owner_user_id = analyst.current_user_id();--> statement-breakpoint
-- Recreating the view drops its privileges; restore the reader grant.
GRANT SELECT ON analyst.products TO analyst_reader;--> statement-breakpoint
COMMENT ON VIEW analyst.products IS 'Productos del emprendedor, uno por fila.';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.id IS 'Identificador del producto.';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.name IS 'Nombre del producto.';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.sku_or_slug IS 'Código interno del producto. Puede ser NULL.';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.monthly_capacity IS 'Unidades que planea producir por mes. NULL significa que no las cargó (no es lo mismo que 0).';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.yield_quantity IS 'Unidades que rinde una receta completa. NULL en productos antiguos sin ese dato.';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.created_at IS 'Fecha y hora de creación (UTC).';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.updated_at IS 'Fecha y hora de la última modificación (UTC).';--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "is_active";
