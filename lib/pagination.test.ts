import { describe, expect, it } from "vitest";

import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  filterHref,
  lastPageFor,
  paginationSchema,
  paginationHref,
  parsePaginationParams,
  searchParamValue,
  toPaginated,
} from "./pagination";

describe("parsePaginationParams", () => {
  it("returns the defaults when the params are absent", () => {
    const pagination = parsePaginationParams({});

    expect(pagination).toEqual({
      page: DEFAULT_PAGE,
      pageSize: DEFAULT_PAGE_SIZE,
      offset: 0,
    });
  });

  it("parses the page and the page size from strings", () => {
    const pagination = parsePaginationParams({ page: "3", pageSize: "10" });

    expect(pagination).toEqual({ page: 3, pageSize: 10, offset: 20 });
  });

  it.each(["0", "-1", "1.5", "abc", "", String(MAX_PAGE + 1), "99999999999999999999"])(
    "falls back to page %s when it is not an integer within 1..MAX_PAGE",
    (page) => {
      expect(parsePaginationParams({ page }).page).toBe(DEFAULT_PAGE);
    },
  );

  it.each(["0", "-1", "1.5", "abc", String(MAX_PAGE_SIZE + 1)])(
    "falls back to pageSize %s when it is outside 1..100",
    (pageSize) => {
      expect(parsePaginationParams({ pageSize }).pageSize).toBe(DEFAULT_PAGE_SIZE);
    },
  );

  it("uses the single value of a repeated key", () => {
    expect(parsePaginationParams({ page: ["2"], pageSize: ["5"] })).toEqual({
      page: 2,
      pageSize: 5,
      offset: 5,
    });
  });

  it("falls back to the defaults for an ambiguous repeated key", () => {
    expect(parsePaginationParams({ page: ["1", "2"], pageSize: ["5", "10"] })).toEqual({
      page: DEFAULT_PAGE,
      pageSize: DEFAULT_PAGE_SIZE,
      offset: 0,
    });
  });
});

describe("toPaginated", () => {
  it("drops the extra row and reports hasMore when another page exists", () => {
    const rows = [1, 2, 3];

    expect(toPaginated(rows, { page: 1, pageSize: 2 })).toEqual({
      items: [1, 2],
      page: 1,
      pageSize: 2,
      hasMore: true,
    });
  });

  it("keeps every row and reports no more pages on the last page", () => {
    expect(toPaginated([1], { page: 2, pageSize: 2 })).toEqual({
      items: [1],
      page: 2,
      pageSize: 2,
      hasMore: false,
    });
  });
});

describe("paginationHref", () => {
  it("preserves filters and rewrites the page", () => {
    expect(paginationHref("/supplies", { kind: "packaging", q: "kraft" }, 2)).toBe(
      "/supplies?kind=packaging&q=kraft&page=2&pageSize=20",
    );
  });

  it("normalizes invalid page and pageSize values", () => {
    expect(
      paginationHref("/supplies", { page: "abc", pageSize: "500", q: "harina" }, 1),
    ).toBe("/supplies?q=harina&page=1&pageSize=20");
  });

  it("drops empty and ambiguous filters", () => {
    expect(
      paginationHref("/supplies", { q: "", kind: ["supply", "packaging"], page: "1" }, 2),
    ).toBe("/supplies?page=2&pageSize=20");
  });
});

describe("searchParamValue", () => {
  it("returns the single value of a repeated key and ignores ambiguous ones", () => {
    expect(searchParamValue(["kraft"])).toBe("kraft");
    expect(searchParamValue(["a", "b"])).toBeUndefined();
    expect(searchParamValue(undefined)).toBeUndefined();
  });
});

describe("filterHref", () => {
  it("sets a filter, resets the page and keeps pageSize and unrelated filters", () => {
    expect(
      filterHref(
        "/supplies",
        { page: "3", pageSize: "10", kind: "packaging", origen: "qa" },
        { q: "azucar" },
      ),
    ).toBe("/supplies?kind=packaging&origen=qa&q=azucar&page=1&pageSize=10");
  });

  it("removes a filter when its value is undefined", () => {
    expect(filterHref("/supplies", { page: "2", q: "sal" }, { q: undefined })).toBe(
      "/supplies?page=1&pageSize=20",
    );
  });
});

describe("paginationSchema", () => {
  it.each([
    { page: 0, pageSize: 20 },
    { page: 1.5, pageSize: 20 },
    { page: MAX_PAGE + 1, pageSize: 20 },
    { page: 1, pageSize: 0 },
    { page: 1, pageSize: MAX_PAGE_SIZE + 1 },
  ])("rejects %o", (params) => {
    expect(paginationSchema.safeParse(params).success).toBe(false);
  });

  it("accepts the bounds", () => {
    expect(paginationSchema.parse({ page: MAX_PAGE, pageSize: MAX_PAGE_SIZE })).toEqual({
      page: MAX_PAGE,
      pageSize: MAX_PAGE_SIZE,
    });
  });
});

describe("lastPageFor", () => {
  it.each([
    { total: 0, pageSize: 20, expected: 1 },
    { total: 1, pageSize: 20, expected: 1 },
    { total: 20, pageSize: 20, expected: 1 },
    { total: 21, pageSize: 20, expected: 2 },
    { total: 5, pageSize: 1, expected: 5 },
    { total: MAX_PAGE * 10, pageSize: 1, expected: MAX_PAGE },
  ])("returns $expected for $total rows of $pageSize", ({ total, pageSize, expected }) => {
    expect(lastPageFor(total, pageSize)).toBe(expected);
  });
});
