/**
 * Pure diff engine for the phase 1 change log.
 *
 * It only decides which rows must be written. Persistence lives in
 * change-log.ts so this module stays runnable without a database.
 */

export type ChangeState = Record<string, unknown>;

export type CollectionChangeSpec = {
  entityType: string;
  keyField: string;
  fields: string[];
  idPrefix?: string;
};

export type BuildChangeRowsInput = {
  changeSetId: string;
  userId: string;
  businessId: string;
  entityType: string;
  entityId: string;
  before: ChangeState | null;
  after: ChangeState | null;
  actorId?: string | null;
  reason?: string | null;
  requestId?: string | null;
  excludeFields?: string[];
  collections?: Record<string, CollectionChangeSpec>;
};

export type ChangeRow = {
  changeSetId: string;
  userId: string;
  businessId: string;
  entityType: string;
  entityId: string;
  field: string;
  before: unknown;
  after: unknown;
  actorId: string | null;
  reason: string | null;
  requestId: string | null;
  schemaVersion: number;
};

const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/;

function normalizeDecimal(value: string): string {
  const negative = value.startsWith("-");
  const unsigned = negative || value.startsWith("+") ? value.slice(1) : value;
  const [integerPart, fractionPart = ""] = unsigned.split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "") || "0";
  const fraction = fractionPart.replace(/0+$/, "");
  const normalized = fraction ? `${integer}.${fraction}` : integer;

  return negative && normalized !== "0" ? `-${normalized}` : normalized;
}

/** Canonical value used both for comparison and for the jsonb payload. */
export function canonicalChangeValue(value: unknown): unknown {
  if (value === undefined || value === null) return null;

  if (typeof value === "number" || typeof value === "string") {
    const text = String(value).trim();
    return DECIMAL_PATTERN.test(text) ? normalizeDecimal(text) : text;
  }

  if (typeof value === "boolean") return value;

  if (Array.isArray(value)) return value.map(canonicalChangeValue);

  if (typeof value === "object") {
    const entries = Object.keys(value as Record<string, unknown>)
      .sort()
      .map((key) => [key, canonicalChangeValue((value as Record<string, unknown>)[key])]);
    return Object.fromEntries(entries);
  }

  return String(value);
}

function isUnchanged(before: unknown, after: unknown): boolean {
  return JSON.stringify(canonicalChangeValue(before)) === JSON.stringify(canonicalChangeValue(after));
}

function indexCollection(
  value: unknown,
  keyField: string,
): Map<string, Record<string, unknown>> {
  const result = new Map<string, Record<string, unknown>>();

  if (!Array.isArray(value)) return result;

  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const record = item as Record<string, unknown>;
    const key = record[keyField];
    if (key === undefined || key === null) continue;
    result.set(String(key), record);
  }

  return result;
}

export function buildChangeRows(input: BuildChangeRowsInput): ChangeRow[] {
  const rows: ChangeRow[] = [];
  const excluded = new Set(input.excludeFields ?? []);
  const before = input.before ?? {};
  const after = input.after ?? {};

  const metadata = {
    changeSetId: input.changeSetId,
    userId: input.userId,
    businessId: input.businessId,
    actorId: input.actorId ?? null,
    reason: input.reason ?? null,
    requestId: input.requestId ?? null,
    schemaVersion: 1,
  };

  const collections = input.collections ?? {};
  const collectionFields = new Set(Object.keys(collections));
  const fieldNames = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const field of fieldNames) {
    if (excluded.has(field) || collectionFields.has(field)) continue;

    const previousValue = before[field] ?? null;
    const nextValue = after[field] ?? null;
    if (isUnchanged(previousValue, nextValue)) continue;

    rows.push({
      ...metadata,
      entityType: input.entityType,
      entityId: input.entityId,
      field,
      before: canonicalChangeValue(previousValue),
      after: canonicalChangeValue(nextValue),
    });
  }

  for (const [field, spec] of Object.entries(collections)) {
    if (excluded.has(field)) continue;

    const beforeItems = indexCollection(before[field], spec.keyField);
    const afterItems = indexCollection(after[field], spec.keyField);
    const itemKeys = new Set([...beforeItems.keys(), ...afterItems.keys()]);

    for (const itemKey of itemKeys) {
      const previousItem = beforeItems.get(itemKey);
      const nextItem = afterItems.get(itemKey);

      for (const itemField of spec.fields) {
        const previousValue = previousItem?.[itemField] ?? null;
        const nextValue = nextItem?.[itemField] ?? null;
        if (isUnchanged(previousValue, nextValue)) continue;

        rows.push({
          ...metadata,
          entityType: spec.entityType,
          entityId: `${spec.idPrefix ?? ""}${itemKey}`,
          field: itemField,
          before: canonicalChangeValue(previousValue),
          after: canonicalChangeValue(nextValue),
        });
      }
    }
  }

  return rows;
}
