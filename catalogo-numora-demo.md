# Datos demo — Numora

- **Sitio**: https://numora-beige.vercel.app
- **Usuario**: Usuario Demo (demo@example.test)
- **Fecha de extracción**: 2026-12-01
- **Alcance**: solo datos cargados por el usuario. Se excluyen los cálculos derivados (costos por unidad, precios sugeridos, márgenes, punto de equilibrio).

---

## 1. Catálogo — Insumos (9)

| Nombre | Cantidad comprada | Unidad de medida | Precio de compra |
| --- | ---: | --- | ---: |
| Harina | 25 | kg | $ 20.496,00 |
| Leche | 1 | L | $ 1.715,00 |
| Avena | 1 | kg | $ 4.700,00 |
| Azúcar | 10 | kg | $ 11.500,00 |
| Manteca | 2,5 | kg | $ 35.000,00 |
| Sal | 5 | kg | $ 1.200,00 |
| Levadura | 500 | g | $ 2.600,00 |
| Aceite de girasol | 5 | L | $ 25.680,35 |
| Levadura seca | 20 | g | $ 1.200,00 |

## 2. Catálogo — Packaging (5)

| Nombre | Cantidad comprada | Unidad de medida | Precio de compra |
| --- | ---: | --- | ---: |
| Bolsas plásticas pan lactal | 100 | unidad | $ 20.000,00 |
| Bolsas panes hamburguesa x 4 | 100 | unidad | $ 18.000,00 |
| Bolsas panes de hamburguesa x 6 | 100 | unidad | $ 19.000,00 |
| Bolsas panes de hamburguesa x 15 | 100 | unidad | $ 20.000,00 |
| Bolsa cristal 20x25 | 100 | unidad | $ 3.500,00 |

## 3. Productos (3)

### Pan lactal de avena

- **Capacidad mensual**: 96 unidades

**Receta** (rinde 6 unidades por tanda):

| Insumo | Cantidad | Unidad |
| --- | ---: | --- |
| Harina | 1.800 | g |
| Leche | 1.100 | ml |
| Avena | 180 | g |
| Manteca | 90 | g |
| Azúcar | 90 | g |
| Sal | 36 | g |
| Levadura | 36 | g |

**Presentaciones**:

| Nombre | Unidades | Packaging |
| --- | ---: | --- |
| 1 unidad | 1 | Bolsas plásticas pan lactal ×1 |

### Pan de hamburguesas

- **Capacidad mensual**: 690 unidades

**Receta** (rinde 15 unidades por tanda):

| Insumo | Cantidad | Unidad |
| --- | ---: | --- |
| Harina | 1.100 | g |
| Leche | 310 | ml |
| Aceite de girasol | 100 | ml |
| Azúcar | 55 | g |
| Levadura | 33 | g |
| Sal | 22 | g |

**Presentaciones**:

| Nombre | Unidades | Packaging |
| --- | ---: | --- |
| Bolsa x 4 | 4 | Bolsas panes hamburguesa x 4 ×1 |
| Bolsa x 6 | 6 | Bolsas panes de hamburguesa x 6 ×1 |
| Bolsa x 15 | 15 | Bolsas panes de hamburguesa x 15 ×1 |

### Focaccia

- **Capacidad mensual**: 50 unidades

**Receta** (rinde 8 unidades por tanda):

| Insumo | Cantidad | Unidad |
| --- | ---: | --- |
| Harina | 1.000 | g |
| Aceite de girasol | 30 | ml |
| Levadura seca | 10 | g |
| Sal | 25 | g |

**Presentaciones**:

| Nombre | Unidades | Packaging |
| --- | ---: | --- |
| Focaccia | 1 | Bolsa cristal 20x25 ×1 |

## 4. Gastos del período — diciembre de 2026

| Concepto | Importe del mes |
| --- | ---: |
| Alquiler del local | $ 350.000 |
| Sueldo del mes (trabajo propio) | $ 600.000 |
| Luz | $ 45.000 |
| Gas | $ 32.000 |
| Agua | $ 12.000 |
| Internet | $ 18.000 |
| Nafta / reparto | $ 40.000 |
| **Total** | **$ 1.097.000** |

> Los 7 gastos se cargaron durante esta sesión para completar la demo (la sección estaba vacía).

## 5. Configuración de precios

- **Recargo por defecto del negocio**: 30,00 %
- Ninguna presentación tiene recargo propio: todas usan el del negocio.

## 6. Licitaciones (2)

### Licitación N° 1 — Cerrada

- **Publicada**: 22/11/2026, 15:49 hs · **Cerró**: 23/11/2026, 15:49 hs
- **Términos**: 4 rondas de 6 horas · baja del precio objetivo 5 % por ronda
- **Proveedor que ofertó**: carniceria (CUIT 20-94274172-4 · Alejandro Verduguez Vidal)

**Insumos** (precio de partida = precio por unidad mínima del catálogo):

| Insumo | Cantidad | Precio de partida | Precio objetivo por ronda |
| --- | ---: | ---: | --- |
| Avena | 10 kg | $ 4.700,00/kg | → $ 4.465,00 → $ 4.241,75 → $ 4.029,66 |
| Azúcar | 29 kg | $ 1.150,00/kg | → $ 1.092,50 → $ 1.037,88 → $ 985,99 |
| Leche | 20 L | $ 1.715,00/L | → $ 1.629,25 → $ 1.547,79 → $ 1.470,40 |

**Ofertas** (carniceria, ronda 1):

| Insumo | Última oferta |
| --- | ---: |
| Avena · 10 kg | $ 4.600,00/kg |
| Leche · 20 L | $ 1.600,00/L |
| Azúcar · 29 kg | Sin oferta |

**Estado**: licitación cerrada. El comprador no eligió proveedor para ningún insumo (los combos quedan preseleccionados pero sin confirmar). Se mostró nota de agradecimiento a los no elegidos el 25/11/2026.

> ⚠️ Dato a revisar: el ítem de Avena figura con la nota "moyo de color rosa" — texto residual de prueba que quedó cargado en la licitación. La licitación está cerrada y no se pudo editar desde la UI.

### Licitación N° 2 — En curso (ronda 2 de 2)

- **Publicada**: 30/11/2026, 14:39 hs · **Cierra**: 01/12/2026, 14:39 hs
- **Términos**: 2 rondas de 12 horas · baja del precio objetivo 10 % por ronda
- **Proveedor registrado**: carniceria (mismo proveedor de la licitación N° 1); todavía no ofertó

**Insumos**:

| Insumo | Cantidad | Precio de partida | Precio objetivo ronda 2 |
| --- | ---: | ---: | ---: |
| Avena | 50 kg | $ 4.700,00/kg | $ 4.230,00 |
| Azúcar | 30 kg | $ 1.150,00/kg | $ 1.035,00 |
| Bolsas panes de hamburguesa x 6 | 34 unidad | $ 190,00/unidad | $ 171,00 |

**Ofertas**: ninguna — la ronda 1 terminó sin ofertas para los 3 insumos.

---

## Notas sobre datos derivados (excluidos del documento)

- "Unidad mínima" y "Costo por unidad mínima" del catálogo se calculan solos (ej.: 25 kg de Harina → $ 0,8198/g).
- Costos variables de productos, precios sugeridos, ganancias, márgenes, punto de equilibrio y totales de costos son resultados calculados en cada lectura.
- Las licitaciones guardan el "precio de partida" por unidad mínima (kg/L/unidad), derivado del catálogo al momento de publicar.
