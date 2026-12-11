import type { CatalogKey, SeedCatalog } from "./types";

// Each rubro is a self-contained catalog of a traditional small or medium
// business. All values are user-entered data; minimum units, conversion
// factors and costs stay derived at read time.

// Confitería: the original bakery catalog, now assigned to an emprendedor.
const pasteleria: SeedCatalog = {
  supplies: [
    { kind: "supply", name: "Harina 000", purchasePrice: "18750", purchaseQuantity: "25", purchaseUnit: "kg" },
    { kind: "supply", name: "Azúcar", purchasePrice: "1800", purchaseQuantity: "1", purchaseUnit: "kg" },
    { kind: "supply", name: "Manteca", purchasePrice: "9500", purchaseQuantity: "1", purchaseUnit: "kg" },
    { kind: "supply", name: "Huevos", purchasePrice: "4200", purchaseQuantity: "1", purchaseUnit: "docena" },
    { kind: "supply", name: "Dulce de leche", purchasePrice: "6500", purchaseQuantity: "1", purchaseUnit: "kg" },
    { kind: "packaging", name: "Caja de cartón", purchasePrice: "15000", purchaseQuantity: "50", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Bolsa kraft", purchasePrice: "8000", purchaseQuantity: "100", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Etiqueta", purchasePrice: "2400", purchaseQuantity: "3", purchaseUnit: "docena" },
    { kind: "packaging", name: "Cinta", purchasePrice: "3000", purchaseQuantity: "10", purchaseUnit: "m" },
  ],
  products: [
    {
      name: "Alfajores de maicena",
      yieldQuantity: "24",
      recipe: [
        { supply: "Harina 000", quantity: "500", unit: "g" },
        { supply: "Azúcar", quantity: "200", unit: "g" },
        { supply: "Manteca", quantity: "250", unit: "g" },
        { supply: "Huevos", quantity: "3", unit: "unidad" },
        { supply: "Dulce de leche", quantity: "400", unit: "g" },
      ],
      presentations: [
        {
          name: "Unidad",
          unitsPerPresentation: "1",
          monthlyCapacity: 240,
          packaging: [{ supply: "Bolsa kraft", quantity: "1", unit: "unidad" }],
        },
        {
          name: "Caja x6",
          unitsPerPresentation: "6",
          monthlyCapacity: 20,
          packaging: [
            { supply: "Caja de cartón", quantity: "1", unit: "unidad" },
            { supply: "Etiqueta", quantity: "1", unit: "unidad" },
            { supply: "Cinta", quantity: "40", unit: "cm" },
          ],
        },
        {
          name: "Caja x12",
          unitsPerPresentation: "12",
          monthlyCapacity: 10,
          packaging: [
            { supply: "Caja de cartón", quantity: "1", unit: "unidad" },
            { supply: "Etiqueta", quantity: "2", unit: "unidad" },
            { supply: "Cinta", quantity: "60", unit: "cm" },
          ],
        },
      ],
    },
    {
      name: "Budín de vainilla",
      yieldQuantity: "1",
      recipe: [
        { supply: "Harina 000", quantity: "300", unit: "g" },
        { supply: "Azúcar", quantity: "250", unit: "g" },
        { supply: "Manteca", quantity: "200", unit: "g" },
        { supply: "Huevos", quantity: "4", unit: "unidad" },
      ],
      presentations: [
        {
          name: "Unidad",
          unitsPerPresentation: "1",
          monthlyCapacity: 60,
          packaging: [
            { supply: "Bolsa kraft", quantity: "1", unit: "unidad" },
            { supply: "Etiqueta", quantity: "1", unit: "unidad" },
          ],
        },
      ],
    },
  ],
  periodCosts: [
    { concept: "Alquiler del local", amountPeriod: "120000" },
    { concept: "Luz y gas", amountPeriod: "35000" },
    { concept: "Internet", amountPeriod: "12000" },
  ],
};

// Panadería: all demo data from catalogo-numora-demo.md (2026-12-01). The nine
// supplies and five packaging items are the exact user-entered values; the
// products, period costs and default markup were loaded in the same session.
// Agua is the one realism correction: focaccia needs a liquid and none of the
// extracted supplies covered it. Licitaciones are intentionally absent: they
// are outside the versioning scope.
const panaderia: SeedCatalog = {
  supplies: [
    { kind: "supply", name: "Harina", purchasePrice: "20496.00", purchaseQuantity: "25", purchaseUnit: "kg" },
    { kind: "supply", name: "Leche", purchasePrice: "1715.00", purchaseQuantity: "1", purchaseUnit: "L" },
    { kind: "supply", name: "Avena", purchasePrice: "4700.00", purchaseQuantity: "1", purchaseUnit: "kg" },
    { kind: "supply", name: "Azúcar", purchasePrice: "11500.00", purchaseQuantity: "10", purchaseUnit: "kg" },
    { kind: "supply", name: "Manteca", purchasePrice: "35000.00", purchaseQuantity: "2.5", purchaseUnit: "kg" },
    { kind: "supply", name: "Sal", purchasePrice: "1200.00", purchaseQuantity: "5", purchaseUnit: "kg" },
    { kind: "supply", name: "Levadura", purchasePrice: "2600.00", purchaseQuantity: "500", purchaseUnit: "g" },
    { kind: "supply", name: "Aceite de girasol", purchasePrice: "25680.35", purchaseQuantity: "5", purchaseUnit: "L" },
    { kind: "supply", name: "Levadura seca", purchasePrice: "1200.00", purchaseQuantity: "20", purchaseUnit: "g" },
    { kind: "supply", name: "Agua", purchasePrice: "3000.00", purchaseQuantity: "50", purchaseUnit: "L" },
    { kind: "packaging", name: "Bolsas plásticas pan lactal", purchasePrice: "20000.00", purchaseQuantity: "100", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Bolsas panes hamburguesa x 4", purchasePrice: "18000.00", purchaseQuantity: "100", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Bolsas panes de hamburguesa x 6", purchasePrice: "19000.00", purchaseQuantity: "100", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Bolsas panes de hamburguesa x 15", purchasePrice: "20000.00", purchaseQuantity: "100", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Bolsa cristal 20x25", purchasePrice: "3500.00", purchaseQuantity: "100", purchaseUnit: "unidad" },
  ],
  products: [
    {
      name: "Pan lactal de avena",
      yieldQuantity: "6",
      recipe: [
        { supply: "Harina", quantity: "1800", unit: "g" },
        { supply: "Leche", quantity: "1100", unit: "ml" },
        { supply: "Avena", quantity: "180", unit: "g" },
        { supply: "Manteca", quantity: "90", unit: "g" },
        { supply: "Azúcar", quantity: "90", unit: "g" },
        { supply: "Sal", quantity: "36", unit: "g" },
        { supply: "Levadura", quantity: "36", unit: "g" },
      ],
      presentations: [
        {
          name: "1 unidad",
          unitsPerPresentation: "1",
          monthlyCapacity: 96,
          packaging: [{ supply: "Bolsas plásticas pan lactal", quantity: "1", unit: "unidad" }],
        },
      ],
    },
    {
      name: "Pan de hamburguesas",
      yieldQuantity: "15",
      recipe: [
        { supply: "Harina", quantity: "1100", unit: "g" },
        { supply: "Leche", quantity: "310", unit: "ml" },
        { supply: "Aceite de girasol", quantity: "100", unit: "ml" },
        { supply: "Azúcar", quantity: "55", unit: "g" },
        { supply: "Levadura", quantity: "33", unit: "g" },
        { supply: "Sal", quantity: "22", unit: "g" },
      ],
      presentations: [
        {
          name: "Bolsa x 4",
          unitsPerPresentation: "4",
          monthlyCapacity: 60,
          packaging: [{ supply: "Bolsas panes hamburguesa x 4", quantity: "1", unit: "unidad" }],
        },
        {
          name: "Bolsa x 6",
          unitsPerPresentation: "6",
          monthlyCapacity: 40,
          packaging: [{ supply: "Bolsas panes de hamburguesa x 6", quantity: "1", unit: "unidad" }],
        },
        {
          name: "Bolsa x 15",
          unitsPerPresentation: "15",
          monthlyCapacity: 14,
          packaging: [{ supply: "Bolsas panes de hamburguesa x 15", quantity: "1", unit: "unidad" }],
        },
      ],
    },
    {
      name: "Focaccia",
      yieldQuantity: "8",
      recipe: [
        { supply: "Harina", quantity: "1000", unit: "g" },
        { supply: "Agua", quantity: "600", unit: "ml" },
        { supply: "Aceite de girasol", quantity: "30", unit: "ml" },
        { supply: "Levadura seca", quantity: "10", unit: "g" },
        { supply: "Sal", quantity: "25", unit: "g" },
      ],
      presentations: [
        {
          name: "Focaccia",
          unitsPerPresentation: "1",
          monthlyCapacity: 50,
          packaging: [{ supply: "Bolsa cristal 20x25", quantity: "1", unit: "unidad" }],
        },
      ],
    },
  ],
  periodCosts: [
    { concept: "Alquiler del local", amountPeriod: "350000" },
    { concept: "Sueldo del mes (trabajo propio)", amountPeriod: "600000" },
    { concept: "Luz", amountPeriod: "45000" },
    { concept: "Gas", amountPeriod: "32000" },
    { concept: "Agua", amountPeriod: "12000" },
    { concept: "Internet", amountPeriod: "18000" },
    { concept: "Nafta / reparto", amountPeriod: "40000" },
  ],
  defaultMarkupPercent: "30.00",
};

// Cafetería de barrio: bebidas calientes y torta casera.
const cafeteria: SeedCatalog = {
  supplies: [
    { kind: "supply", name: "Café en grano", purchasePrice: "18000", purchaseQuantity: "1", purchaseUnit: "kg" },
    { kind: "supply", name: "Leche entera", purchasePrice: "1900", purchaseQuantity: "1", purchaseUnit: "L" },
    { kind: "supply", name: "Azúcar", purchasePrice: "1400", purchaseQuantity: "1", purchaseUnit: "kg" },
    { kind: "supply", name: "Harina 000", purchasePrice: "7500", purchaseQuantity: "10", purchaseUnit: "kg" },
    { kind: "supply", name: "Manteca", purchasePrice: "9500", purchaseQuantity: "1", purchaseUnit: "kg" },
    { kind: "supply", name: "Huevos", purchasePrice: "4200", purchaseQuantity: "1", purchaseUnit: "docena" },
    { kind: "supply", name: "Chocolate semiamargo", purchasePrice: "8500", purchaseQuantity: "1", purchaseUnit: "kg" },
    { kind: "packaging", name: "Vaso descartable 300 ml", purchasePrice: "4800", purchaseQuantity: "100", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Servilleta", purchasePrice: "1500", purchaseQuantity: "100", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Caja para torta", purchasePrice: "9000", purchaseQuantity: "20", purchaseUnit: "unidad" },
  ],
  products: [
    {
      name: "Café con leche",
      yieldQuantity: "20",
      recipe: [
        { supply: "Café en grano", quantity: "200", unit: "g" },
        { supply: "Leche entera", quantity: "4", unit: "L" },
        { supply: "Azúcar", quantity: "200", unit: "g" },
      ],
      presentations: [
        {
          name: "Vaso 300 ml",
          unitsPerPresentation: "1",
          monthlyCapacity: 600,
          packaging: [
            { supply: "Vaso descartable 300 ml", quantity: "1", unit: "unidad" },
            { supply: "Servilleta", quantity: "1", unit: "unidad" },
          ],
        },
      ],
    },
    {
      name: "Torta de chocolate",
      yieldQuantity: "1",
      recipe: [
        { supply: "Harina 000", quantity: "300", unit: "g" },
        { supply: "Azúcar", quantity: "200", unit: "g" },
        { supply: "Manteca", quantity: "150", unit: "g" },
        { supply: "Huevos", quantity: "3", unit: "unidad" },
        { supply: "Chocolate semiamargo", quantity: "150", unit: "g" },
      ],
      presentations: [
        {
          name: "Caja x1",
          unitsPerPresentation: "1",
          monthlyCapacity: 30,
          packaging: [{ supply: "Caja para torta", quantity: "1", unit: "unidad" }],
        },
      ],
    },
  ],
  periodCosts: [
    { concept: "Alquiler del local", amountPeriod: "150000" },
    { concept: "Luz y gas", amountPeriod: "40000" },
    { concept: "Internet", amountPeriod: "15000" },
  ],
};

// Jucería de barrio: jugos naturales en vaso y en botella.
const jugueria: SeedCatalog = {
  supplies: [
    { kind: "supply", name: "Naranjas", purchasePrice: "12000", purchaseQuantity: "25", purchaseUnit: "kg" },
    { kind: "supply", name: "Manzanas", purchasePrice: "9000", purchaseQuantity: "20", purchaseUnit: "kg" },
    { kind: "supply", name: "Azúcar", purchasePrice: "5000", purchaseQuantity: "10", purchaseUnit: "kg" },
    { kind: "supply", name: "Agua", purchasePrice: "3000", purchaseQuantity: "50", purchaseUnit: "L" },
    { kind: "packaging", name: "Vaso descartable 300 ml", purchasePrice: "4800", purchaseQuantity: "100", purchaseUnit: "unidad" },
    { kind: "packaging", name: "Botella plástica 500 ml", purchasePrice: "7500", purchaseQuantity: "100", purchaseUnit: "unidad" },
  ],
  products: [
    {
      name: "Jugo de naranja natural",
      yieldQuantity: "20",
      recipe: [
        { supply: "Naranjas", quantity: "4", unit: "kg" },
        { supply: "Azúcar", quantity: "200", unit: "g" },
        { supply: "Agua", quantity: "2", unit: "L" },
      ],
      presentations: [
        {
          name: "Vaso 300 ml",
          unitsPerPresentation: "1",
          monthlyCapacity: 150,
          packaging: [{ supply: "Vaso descartable 300 ml", quantity: "1", unit: "unidad" }],
        },
        {
          name: "Botella 500 ml",
          unitsPerPresentation: "1",
          monthlyCapacity: 150,
          packaging: [{ supply: "Botella plástica 500 ml", quantity: "1", unit: "unidad" }],
        },
      ],
    },
    {
      name: "Jugo mixto",
      yieldQuantity: "20",
      recipe: [
        { supply: "Naranjas", quantity: "2", unit: "kg" },
        { supply: "Manzanas", quantity: "2", unit: "kg" },
        { supply: "Azúcar", quantity: "150", unit: "g" },
        { supply: "Agua", quantity: "2", unit: "L" },
      ],
      presentations: [
        {
          name: "Vaso 300 ml",
          unitsPerPresentation: "1",
          monthlyCapacity: 200,
          packaging: [{ supply: "Vaso descartable 300 ml", quantity: "1", unit: "unidad" }],
        },
      ],
    },
  ],
  periodCosts: [
    { concept: "Alquiler del local", amountPeriod: "90000" },
    { concept: "Luz y gas", amountPeriod: "25000" },
    { concept: "Internet", amountPeriod: "10000" },
  ],
};

export const CATALOGS: Record<CatalogKey, SeedCatalog> = {
  panaderia,
  pasteleria,
  cafeteria,
  jugueria,
};
