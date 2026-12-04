-- Supplies belong to a business (20261204170426_supplies_business_id.sql).
-- The views scope them by the owner of that business instead of by
-- supplies.user_id, which a follow-up migration drops. Columns are unchanged,
-- so CREATE OR REPLACE keeps the grants and the column comments.
CREATE OR REPLACE VIEW analyst.supplies WITH (security_barrier = true) AS
SELECT
  s.id,
  s.kind,
  s.name,
  s.purchase_price,
  s.purchase_quantity,
  s.purchase_unit,
  s.created_at,
  s.updated_at
FROM public.supplies s
JOIN public.businesses b ON b.id = s.business_id
WHERE b.owner_user_id = analyst.current_user_id();
--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.recipe_lines WITH (security_barrier = true) AS
SELECT
  pi.id,
  pi.product_id,
  p.name AS product_name,
  pi.supply_id,
  s.name AS supply_name,
  s.kind AS supply_kind,
  pi.unit,
  pi.quantity
FROM public.product_ingredients pi
JOIN public.products p ON p.id = pi.product_id
JOIN public.businesses b ON b.id = p.business_id
JOIN public.supplies s ON s.id = pi.supply_id AND s.business_id = b.id
WHERE b.owner_user_id = analyst.current_user_id();
--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.presentation_packaging WITH (security_barrier = true) AS
SELECT
  pp.id,
  pp.presentation_id,
  pr.name AS presentation_name,
  pr.product_id,
  p.name AS product_name,
  pp.supply_id,
  s.name AS supply_name,
  pp.unit,
  pp.quantity
FROM public.presentation_packaging pp
JOIN public.presentations pr ON pr.id = pp.presentation_id
JOIN public.products p ON p.id = pr.product_id
JOIN public.businesses b ON b.id = p.business_id
JOIN public.supplies s ON s.id = pp.supply_id AND s.business_id = b.id
WHERE b.owner_user_id = analyst.current_user_id();
