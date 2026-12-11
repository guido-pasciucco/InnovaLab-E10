import { describe, expect, it } from "vitest";

import {
  formatMonthlyCapacity,
  isMonthlyCapacityMissing,
} from "./monthly-capacity";

describe("isMonthlyCapacityMissing", () => {
  it.each([null, undefined, "", "   "])(
    "returns true when the capacity is missing (%j)",
    (value) => {
      expect(isMonthlyCapacityMissing(value)).toBe(true);
    },
  );

  it.each([0, "0", "00", 120, "120"])(
    "returns false when the capacity is loaded (%j)",
    (value) => {
      expect(isMonthlyCapacityMissing(value)).toBe(false);
    },
  );
});

describe("formatMonthlyCapacity", () => {
  it.each([null, undefined])(
    "shows Sin cargar when the capacity is missing (%j)",
    (value) => {
      expect(formatMonthlyCapacity(value)).toBe("Sin cargar");
    },
  );

  it("shows the saved zero", () => {
    expect(formatMonthlyCapacity(0)).toBe("0");
  });

  it("shows the saved number when the capacity is positive", () => {
    expect(formatMonthlyCapacity(120)).toBe("120");
  });
});
