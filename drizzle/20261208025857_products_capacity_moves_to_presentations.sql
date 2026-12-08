-- #340 / D51: the monthly capacity stops being a product field and lives only
-- in the presentations. This migration is the data half; the schema half (the
-- DROP COLUMN) is the generated migration that follows it.
--
-- Backfill, agreed with @alelex10 ("los datos son de prueba, migración simple"):
--   * a product that already sells through presentations keeps them and simply
--     loses the product-level number — nothing is copied over;
--   * a product with no presentation at all gets the default "Unidad"
--     (1 unit per presentation) carrying its old capacity, so nothing loaded
--     before is lost and the catalog keeps its totals;
--   * NULL stays NULL and 0 stays 0: "not loaded" is not the same as "zero",
--     and the catalog must say "falta cargar" instead of inventing a figure.
--
-- The analyst view reads products.monthly_capacity, and Postgres refuses to
-- drop a column a view depends on, so analyst.products is recreated first,
-- without that column.
DO $$
DECLARE
  v_backfilled integer;
  v_without_loaded_capacity integer;
BEGIN
  INSERT INTO public.presentations (product_id, name, units_per_presentation, monthly_capacity)
  SELECT p.id, 'Unidad', 1, p.monthly_capacity
  FROM public.products p
  WHERE NOT EXISTS (
    SELECT 1 FROM public.presentations pr WHERE pr.product_id = p.id
  );
  GET DIAGNOSTICS v_backfilled = ROW_COUNT;

  -- Products whose presentations carry no loaded capacity at all: the figure
  -- the catalog will show as "falta cargar".
  SELECT count(*) INTO v_without_loaded_capacity
  FROM public.products p
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.presentations pr
    WHERE pr.product_id = p.id
      AND pr.monthly_capacity IS NOT NULL
  );

  RAISE NOTICE
    '#340: % product(s) got the default "Unidad" presentation; % product(s) still have no loaded capacity.',
    v_backfilled,
    v_without_loaded_capacity;
END $$;--> statement-breakpoint
DROP VIEW IF EXISTS analyst.products;--> statement-breakpoint
CREATE VIEW analyst.products WITH (security_barrier = true) AS
SELECT
  p.id,
  p.name,
  p.sku_or_slug,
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
COMMENT ON COLUMN analyst.products.yield_quantity IS 'Unidades que rinde una receta completa. NULL en productos antiguos sin ese dato.';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.created_at IS 'Fecha y hora de creación (UTC).';--> statement-breakpoint
COMMENT ON COLUMN analyst.products.updated_at IS 'Fecha y hora de la última modificación (UTC).';
