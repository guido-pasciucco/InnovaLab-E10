DROP VIEW IF EXISTS analyst.products;--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.products WITH (security_barrier = true) AS
SELECT
  p.id,
  p.name,
  p.sku_or_slug,
  p.monthly_capacity,
  p.yield_quantity,
  p.is_active,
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
COMMENT ON COLUMN analyst.products.is_active IS 'true si el producto está activo.';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.created_at IS 'Fecha y hora de creación (UTC).';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.updated_at IS 'Fecha y hora de la última modificación (UTC).';--> statement-breakpoint
ALTER TABLE "products" DROP CONSTRAINT "products_variable_cost_status_valid";--> statement-breakpoint
ALTER TABLE "products" DROP CONSTRAINT "products_variable_cost_ready_shape";--> statement-breakpoint
ALTER TABLE "products" DROP CONSTRAINT "products_variable_cost_amounts_nonnegative";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_status";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_unit_amount";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_unit_numerator";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_unit_denominator";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_recipe_amount";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_recipe_numerator";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_recipe_denominator";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_unavailable_code";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "variable_cost_calculated_at";