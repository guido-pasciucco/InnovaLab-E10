-- Recargo y capacidad que el agente no veía, más las licitaciones del
-- emprendedor. El precio sugerido y el equilibrio siguen fuera de SQL:
-- los calcula get_break_even sobre el catálogo vigente.
--
-- Rollback: CREATE OR REPLACE no quita columnas ni restaura la forma anterior.
-- Para revertir, DROP VIEW de cada vista de este archivo y volver a crear la
-- definición previa. Las que esta migración crea (business, tenders,
-- tender_items, tender_invitations, tender_offers, tender_awards,
-- purchase_orders, purchase_order_lines, tender_drafts, tender_draft_items)
-- alcanzan con DROP VIEW.
CREATE OR REPLACE VIEW analyst.products WITH (security_barrier = true) AS
SELECT
  p.id,
  p.name,
  p.sku_or_slug,
  p.monthly_capacity,
  p.yield_quantity,
  p.created_at,
  p.updated_at,
  p.markup_percent
FROM public.products p
JOIN public.businesses b ON b.id = p.business_id
WHERE b.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON COLUMN analyst.products.markup_percent IS 'Recargo propio del producto, en porcentaje (30.00 = 30 %). NULL significa que usa el recargo del negocio.';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.presentations WITH (security_barrier = true) AS
SELECT
  pr.id,
  pr.product_id,
  p.name AS product_name,
  pr.name,
  pr.units_per_presentation,
  pr.created_at,
  pr.updated_at,
  pr.monthly_capacity,
  pr.markup_percent
FROM public.presentations pr
JOIN public.products p ON p.id = pr.product_id
JOIN public.businesses b ON b.id = p.business_id
WHERE b.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.presentations IS 'Formas de vender un producto, una por fila. El precio sugerido y el punto de equilibrio no están en esta vista.';--> statement-breakpoint
COMMENT ON COLUMN analyst.presentations.monthly_capacity IS 'Cantidad de esta presentación que planea vender por mes. NULL significa que no la cargó (no es lo mismo que 0).';--> statement-breakpoint
COMMENT ON COLUMN analyst.presentations.markup_percent IS 'Recargo propio de la presentación, en porcentaje (30.00 = 30 %). NULL significa que usa el recargo del negocio.';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.business WITH (security_barrier = true) AS
SELECT
  b.id,
  b.name,
  b.default_markup_percent
FROM public.businesses b
WHERE b.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.business IS 'El negocio de quien pregunta, una fila.';--> statement-breakpoint
COMMENT ON COLUMN analyst.business.id IS 'Identificador del negocio.';--> statement-breakpoint
COMMENT ON COLUMN analyst.business.name IS 'Nombre del negocio.';--> statement-breakpoint
COMMENT ON COLUMN analyst.business.default_markup_percent IS 'Recargo por defecto del negocio, en porcentaje (30.00 = 30 %). NULL significa que todavía no lo cargó. Lo usan los productos y presentaciones que no tienen un recargo propio.';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.tenders WITH (security_barrier = true) AS
SELECT
  t.id,
  t.number,
  t.round_hours,
  t.round_count,
  t.decrement_percent,
  t.starts_at,
  t.ends_at,
  t.cancelled_at
FROM public.tenders t
WHERE t.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.tenders IS 'Licitaciones publicadas por el emprendedor, una por fila. Las rondas se calculan con starts_at, round_hours y round_count.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tenders.id IS 'Identificador de la licitación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tenders.number IS 'Número correlativo de la licitación para este emprendedor.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tenders.round_hours IS 'Horas que dura cada ronda.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tenders.round_count IS 'Cantidad de rondas.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tenders.decrement_percent IS 'Porcentaje de baja entre rondas (10.00 = 10 %).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tenders.starts_at IS 'Fecha y hora de inicio (UTC).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tenders.ends_at IS 'Fecha y hora de cierre (UTC).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tenders.cancelled_at IS 'Fecha y hora de cancelación (UTC). NULL si no fue cancelada.';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.tender_items WITH (security_barrier = true) AS
SELECT
  i.id,
  i.tender_id,
  t.number AS tender_number,
  i.supply_name,
  i.unit,
  i.quantity,
  i.specs,
  i.starting_price,
  i.reference_price
FROM public.tender_items i
JOIN public.tenders t ON t.id = i.tender_id
WHERE t.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.tender_items IS 'Insumos pedidos en cada licitación del emprendedor, uno por fila.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.id IS 'Identificador del renglón.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.tender_id IS 'Licitación a la que pertenece (analyst.tenders.id).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.tender_number IS 'Número de esa licitación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.supply_name IS 'Nombre del insumo pedido.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.unit IS 'Unidad en que se pide y se cotiza.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.quantity IS 'Cantidad pedida, en esa unidad.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.specs IS 'Aclaraciones del pedido. Puede estar vacío.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.starting_price IS 'Precio de arranque por unidad, en pesos argentinos (ARS).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_items.reference_price IS 'Último precio del catálogo del emprendedor, en pesos argentinos (ARS). Es solo para quien licita: no se muestra a los proveedores. NULL si no había precio.';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.tender_invitations WITH (security_barrier = true) AS
SELECT
  inv.id,
  inv.tender_id,
  t.number AS tender_number,
  s.business_name AS supplier_name,
  (inv.negotiation_requested_at IS NOT NULL) AS negotiation_requested
FROM public.tender_invitations inv
JOIN public.tenders t ON t.id = inv.tender_id
JOIN public.suppliers s ON s.user_id = inv.supplier_user_id
WHERE t.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.tender_invitations IS 'Proveedores invitados a cada licitación del emprendedor, uno por fila. Solo muestra el nombre comercial.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_invitations.id IS 'Identificador de la invitación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_invitations.tender_id IS 'Licitación (analyst.tenders.id).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_invitations.tender_number IS 'Número de esa licitación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_invitations.supplier_name IS 'Nombre comercial del proveedor invitado.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_invitations.negotiation_requested IS 'true si el emprendedor pidió negociar con ese proveedor.';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.tender_offers WITH (security_barrier = true) AS
SELECT
  o.id,
  i.tender_id,
  t.number AS tender_number,
  i.supply_name,
  s.business_name AS supplier_name,
  o.round,
  o.unit_price,
  o.created_at
FROM public.tender_offers o
JOIN public.tender_items i ON i.id = o.tender_item_id
JOIN public.tenders t ON t.id = i.tender_id
JOIN public.tender_invitations inv ON inv.id = o.invitation_id
JOIN public.suppliers s ON s.user_id = inv.supplier_user_id
WHERE t.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.tender_offers IS 'Ofertas recibidas, una por fila. La oferta vigente de un proveedor para un insumo es la de created_at más reciente.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_offers.id IS 'Identificador de la oferta.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_offers.tender_id IS 'Licitación (analyst.tenders.id).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_offers.tender_number IS 'Número de esa licitación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_offers.supply_name IS 'Insumo cotizado.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_offers.supplier_name IS 'Nombre comercial del proveedor que ofertó.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_offers.round IS 'Ronda en la que se hizo la oferta. La primera es 1.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_offers.unit_price IS 'Precio ofertado por unidad, en pesos argentinos (ARS).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_offers.created_at IS 'Fecha y hora de la oferta (UTC).';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.tender_awards WITH (security_barrier = true) AS
SELECT
  a.id,
  i.tender_id,
  t.number AS tender_number,
  i.supply_name,
  s.business_name AS supplier_name,
  a.unit_price,
  a.created_at
FROM public.tender_awards a
JOIN public.tender_items i ON i.id = a.tender_item_id
JOIN public.tenders t ON t.id = i.tender_id
JOIN public.tender_invitations inv ON inv.id = a.invitation_id
JOIN public.suppliers s ON s.user_id = inv.supplier_user_id
WHERE t.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.tender_awards IS 'Adjudicaciones, una por fila. La elección vigente de un insumo es la de created_at más reciente.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_awards.id IS 'Identificador de la adjudicación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_awards.tender_id IS 'Licitación (analyst.tenders.id).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_awards.tender_number IS 'Número de esa licitación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_awards.supply_name IS 'Insumo adjudicado.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_awards.supplier_name IS 'Nombre comercial del proveedor elegido.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_awards.unit_price IS 'Precio acordado por unidad, en pesos argentinos (ARS).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_awards.created_at IS 'Fecha y hora de la elección (UTC).';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.purchase_orders WITH (security_barrier = true) AS
SELECT
  po.id,
  po.number,
  t.number AS tender_number,
  s.business_name AS supplier_name,
  po.delivery_terms,
  po.payment_terms,
  po.total,
  po.issued_at
FROM public.purchase_orders po
JOIN public.tenders t ON t.id = po.tender_id
JOIN public.tender_invitations inv ON inv.id = po.invitation_id
JOIN public.suppliers s ON s.user_id = inv.supplier_user_id
WHERE po.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.purchase_orders IS 'Órdenes de compra emitidas por el emprendedor, una por fila.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_orders.id IS 'Identificador de la orden.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_orders.number IS 'Número correlativo de la orden para este emprendedor.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_orders.tender_number IS 'Número de la licitación de la que sale.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_orders.supplier_name IS 'Nombre comercial del proveedor.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_orders.delivery_terms IS 'Condiciones de entrega.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_orders.payment_terms IS 'Condiciones de pago.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_orders.total IS 'Total de la orden, en pesos argentinos (ARS).';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_orders.issued_at IS 'Fecha y hora de emisión (UTC).';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.purchase_order_lines WITH (security_barrier = true) AS
SELECT
  l.id,
  po.number AS order_number,
  l.supply_name,
  l.unit,
  l.quantity,
  l.unit_price,
  l.line_total
FROM public.purchase_order_lines l
JOIN public.purchase_orders po ON po.id = l.order_id
WHERE po.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.purchase_order_lines IS 'Renglones de las órdenes de compra del emprendedor, uno por fila.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_order_lines.id IS 'Identificador del renglón.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_order_lines.order_number IS 'Número de la orden (analyst.purchase_orders.number).';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_order_lines.supply_name IS 'Insumo comprado.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_order_lines.unit IS 'Unidad del renglón.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_order_lines.quantity IS 'Cantidad comprada, en esa unidad.';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_order_lines.unit_price IS 'Precio por unidad, en pesos argentinos (ARS).';--> statement-breakpoint
COMMENT ON COLUMN analyst.purchase_order_lines.line_total IS 'Total del renglón, en pesos argentinos (ARS).';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.tender_drafts WITH (security_barrier = true) AS
SELECT
  d.owner_user_id AS id,
  d.content->>'roundHours' AS round_hours,
  d.content->>'roundCount' AS round_count,
  d.content->>'decrementPercent' AS decrement_percent,
  d.updated_at
FROM public.tender_drafts d
WHERE d.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.tender_drafts IS 'Borrador de licitación sin publicar, uno por emprendedor. Los insumos están en analyst.tender_draft_items.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_drafts.id IS 'Identificador del borrador. Hay uno solo por emprendedor.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_drafts.round_hours IS 'Horas por ronda escritas en el borrador, como texto.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_drafts.round_count IS 'Cantidad de rondas escrita en el borrador, como texto.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_drafts.decrement_percent IS 'Porcentaje de baja escrito en el borrador, como texto.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_drafts.updated_at IS 'Fecha y hora del último guardado (UTC).';--> statement-breakpoint
CREATE OR REPLACE VIEW analyst.tender_draft_items WITH (security_barrier = true) AS
SELECT
  item.supply_id AS id,
  s.name AS supply_name,
  item.quantity,
  item.specs,
  item.starting_price
FROM (
  SELECT
    d.owner_user_id,
    CASE
      WHEN item->>'supplyId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      THEN (item->>'supplyId')::uuid
    END AS supply_id,
    item->>'quantity' AS quantity,
    NULLIF(item->>'specs', '') AS specs,
    item->>'startingPrice' AS starting_price
  FROM public.tender_drafts d
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE
      WHEN jsonb_typeof(d.content->'items') = 'array' THEN d.content->'items'
      ELSE '[]'::jsonb
    END
  ) AS item
  WHERE d.owner_user_id = analyst.current_user_id()
    AND item->>'supplyId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
) AS item
LEFT JOIN public.supplies s
  ON s.id = item.supply_id
 AND s.user_id = item.owner_user_id;--> statement-breakpoint
COMMENT ON VIEW analyst.tender_draft_items IS 'Insumos guardados en el borrador de licitación, uno por fila. No es una licitación publicada.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_draft_items.id IS 'Identificador del insumo del catálogo.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_draft_items.supply_name IS 'Nombre del insumo. NULL si ya no está en el catálogo.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_draft_items.quantity IS 'Cantidad escrita en el borrador, como texto.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_draft_items.specs IS 'Aclaraciones del borrador. NULL si no hay.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_draft_items.starting_price IS 'Precio de arranque escrito en el borrador, como texto.';--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA analyst FROM PUBLIC, anon, authenticated;--> statement-breakpoint
GRANT SELECT ON ALL TABLES IN SCHEMA analyst TO analyst_reader;
