import { describe, expect, it } from "vitest";

import {
  ACCENT_FOLD_FROM,
  ACCENT_FOLD_TO,
  MAX_SEARCH_LENGTH,
  escapeLikePattern,
  normalizeSearch,
} from "./search";

// Mirrors Postgres `lower(translate(value, from, to))`, which pairs the two
// strings character by character.
function foldLikeSql(value: string): string {
  const from = Array.from(ACCENT_FOLD_FROM);
  const to = Array.from(ACCENT_FOLD_TO);
  return Array.from(value, (char) => {
    const index = from.indexOf(char);
    return index === -1 ? char : to[index];
  })
    .join("")
    .toLowerCase();
}

describe("accent fold strings", () => {
  it("have one replacement per accented letter", () => {
    expect(Array.from(ACCENT_FOLD_TO)).toHaveLength(Array.from(ACCENT_FOLD_FROM).length);
  });

  it.each(["Pañal", "Ácido cítrico", "ÑANDÚ", "Pingüino", "Éxito", "Ítem", "Óleo", "Último"])(
    "fold %s the same way in the database and in the search box",
    (name) => {
      expect(foldLikeSql(name)).toBe(normalizeSearch(name));
    },
  );
});

describe("normalizeSearch", () => {
  it.each([
    { value: "  Pañal ", expected: "panal" },
    { value: "ÁCIDO", expected: "acido" },
    { value: "Ñandú", expected: "nandu" },
    { value: "pingüino", expected: "pinguino" },
  ])("turns $value into $expected", ({ value, expected }) => {
    expect(normalizeSearch(value)).toBe(expected);
  });

  it("cuts the term to the maximum search length", () => {
    expect(normalizeSearch("a".repeat(MAX_SEARCH_LENGTH + 50))).toHaveLength(MAX_SEARCH_LENGTH);
  });
});

describe("escapeLikePattern", () => {
  it("escapes the LIKE wildcards and the escape character", () => {
    expect(escapeLikePattern("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  });

  it("leaves plain text unchanged", () => {
    expect(escapeLikePattern("harina 000")).toBe("harina 000");
  });
});
