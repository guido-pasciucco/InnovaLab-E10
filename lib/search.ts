// Shared text-search rules for list views. Pure and universal: no Next, no
// Drizzle, no server-only. The service builds its SQL from these values, so the
// browser-side normalization and the database comparison cannot drift apart.

// Longest search the server accepts. Longer input is cut, not rejected: an odd
// URL must not break the page, and a short prefix already narrows a catalog.
export const MAX_SEARCH_LENGTH = 100;

// Spanish accents folded to their base letter. One map feeds both sides: the
// JS normalization below and the `translate(column, from, to)` call in SQL,
// whose two strings must have the same length to pair letters by position.
const ACCENT_FOLDS: Record<string, string> = {
  á: "a",
  é: "e",
  í: "i",
  ó: "o",
  ú: "u",
  ü: "u",
  ñ: "n",
  Á: "A",
  É: "E",
  Í: "I",
  Ó: "O",
  Ú: "U",
  Ü: "U",
  Ñ: "N",
};

export const ACCENT_FOLD_FROM = Object.keys(ACCENT_FOLDS).join("");
export const ACCENT_FOLD_TO = Object.values(ACCENT_FOLDS).join("");

// The search term as the database compares it: trimmed, capped, lowercase and
// without accents. Folds the same letters as `translate(ACCENT_FOLD_FROM,
// ACCENT_FOLD_TO)` followed by `lower()`.
export function normalizeSearch(value: string): string {
  const folded = Array.from(value.trim(), (char) => ACCENT_FOLDS[char] ?? char).join("");
  return folded.toLowerCase().slice(0, MAX_SEARCH_LENGTH);
}

// `%`, `_` and the escape character itself match literally inside a LIKE
// pattern. The SQL must declare `escape '\'` so this does not depend on the
// database default.
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
