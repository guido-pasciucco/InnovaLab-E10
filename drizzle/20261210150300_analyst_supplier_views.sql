-- Analyst views over tender suppliers, keyed by supplier instead of invitation
-- (#309). 20261210150200 drops the invitation-based views together with
-- tender_invitations; this recreates tender_offers, tender_awards and
-- purchase_orders with the same columns, and replaces tender_invitations with
-- tender_negotiations (the RN-21 state that used to live on the invitation).
--
-- Rollback: DROP VIEW of each view in this file.
CREATE OR REPLACE VIEW analyst.tender_negotiations WITH (security_barrier = true) AS
SELECT
  n.id,
  n.tender_id,
  t.number AS tender_number,
  s.business_name AS supplier_name,
  n.negotiation_requested_at
FROM public.tender_negotiations n
JOIN public.tenders t ON t.id = n.tender_id
JOIN public.suppliers s ON s.user_id = n.supplier_user_id
WHERE t.owner_user_id = analyst.current_user_id();--> statement-breakpoint
COMMENT ON VIEW analyst.tender_negotiations IS 'Pedidos de negociación del emprendedor a un proveedor de su licitación, uno por fila. Solo muestra el nombre comercial.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_negotiations.id IS 'Identificador del pedido de negociación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_negotiations.tender_id IS 'Licitación (analyst.tenders.id).';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_negotiations.tender_number IS 'Número de esa licitación.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_negotiations.supplier_name IS 'Nombre comercial del proveedor con quien se pidió negociar.';--> statement-breakpoint
COMMENT ON COLUMN analyst.tender_negotiations.negotiation_requested_at IS 'Fecha y hora en que el emprendedor pidió negociar (UTC).';--> statement-breakpoint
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
JOIN public.suppliers s ON s.user_id = o.supplier_user_id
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
JOIN public.suppliers s ON s.user_id = a.supplier_user_id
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
JOIN public.suppliers s ON s.user_id = po.supplier_user_id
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
REVOKE ALL ON ALL TABLES IN SCHEMA analyst FROM PUBLIC, anon, authenticated;--> statement-breakpoint
GRANT SELECT ON ALL TABLES IN SCHEMA analyst TO analyst_reader;
