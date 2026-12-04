import type { SeedUserSpec } from "./types";

// The whole roster is data. `catalogKey` is the rubro: changing one user's
// value reassigns its catalog without touching any seeding logic. Proveedores
// are always linked to every emprendedor by the runner.

export const SEED_USERS: SeedUserSpec[] = [
  {
    kind: "emprendedor",
    email: "emprendedor1@example.test",
    displayName: "Emprendedor Uno",
    catalogKey: "pasteleria",
  },
  {
    kind: "emprendedor",
    email: "emprendedor2@example.test",
    displayName: "Emprendedor Dos",
    catalogKey: "cafeteria",
  },
  {
    kind: "emprendedor",
    email: "emprendedor3@example.test",
    displayName: "Emprendedor Tres",
    catalogKey: "jugueria",
  },
  {
    kind: "proveedor",
    email: "proveedor1@example.test",
    displayName: "Distribuidora Andina",
    profile: {
      businessName: "Distribuidora Andina SRL",
      cuitBase: "3071234567",
      contactName: "Carla Andina",
      phone: "+54 11 4000-0001",
      categories: "Harinas, Cereales",
    },
  },
  {
    kind: "proveedor",
    email: "proveedor2@example.test",
    displayName: "Lácteos del Valle",
    profile: {
      businessName: "Lácteos del Valle SA",
      cuitBase: "3377654321",
      contactName: "Martín Valle",
      phone: "+54 11 4000-0002",
      categories: "Lácteos, Huevos",
    },
  },
  {
    kind: "proveedor",
    email: "proveedor3@example.test",
    displayName: "Insumos Packaging",
    profile: {
      businessName: "Insumos Packaging SRL",
      cuitBase: "3078899001",
      contactName: "Lucía Prado",
      phone: "+54 11 4000-0003",
      categories: "Packaging, Etiquetado",
    },
  },
  {
    kind: "demo",
    email: "demo@example.test",
    displayName: "Usuario Demo",
    catalogKey: "panaderia",
    saveVersion: true,
  },
];
