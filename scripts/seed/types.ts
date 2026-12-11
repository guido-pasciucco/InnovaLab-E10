// Declarative shape of everything the seed creates. No service, DB or Admin API
// imports here: this module only describes data.

export type SeedSupply = {
  kind: "supply" | "packaging";
  name: string;
  purchasePrice: string;
  purchaseQuantity: string;
  purchaseUnit: string;
};

export type SeedLine = { supply: string; quantity: string; unit: string };

export type SeedPresentation = {
  name: string;
  unitsPerPresentation: string;
  monthlyCapacity: number;
  packaging: SeedLine[];
};

export type SeedProduct = {
  name: string;
  yieldQuantity: string;
  recipe: SeedLine[];
  presentations: SeedPresentation[];
};

export type SeedPeriodCost = { concept: string; amountPeriod: string };

export type SeedCatalog = {
  supplies: SeedSupply[];
  products: SeedProduct[];
  periodCosts: SeedPeriodCost[];
  defaultMarkupPercent?: string;
};

// A rubro is just a named catalog. Adding a rubro means adding a key to
// CATALOGS and selecting it from a user in users.ts; no runner changes.
export type CatalogKey = "panaderia" | "pasteleria" | "cafeteria" | "jugueria";

export type SeedSupplierProfile = {
  businessName: string;
  cuitBase: string;
  contactName: string;
  phone: string;
  categories: string;
};

type SeedUserBase = { email: string; displayName: string };

export type SeedEmprendedorSpec = SeedUserBase & {
  kind: "emprendedor";
  catalogKey: CatalogKey;
};

export type SeedProveedorSpec = SeedUserBase & {
  kind: "proveedor";
  profile: SeedSupplierProfile;
};

export type SeedDemoSpec = SeedUserBase & {
  kind: "demo";
  catalogKey: CatalogKey;
  saveVersion: boolean;
};

export type SeedUserSpec = SeedEmprendedorSpec | SeedProveedorSpec | SeedDemoSpec;
