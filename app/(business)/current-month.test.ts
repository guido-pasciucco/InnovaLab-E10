import { describe, expect, it } from "vitest";

import { currentMonth } from "./current-month";

describe("currentMonth", () => {
  it("names the Argentina month when UTC is already the next month", () => {
    expect(currentMonth(new Date("2026-12-01T02:00:00.000Z"))).toEqual({
      period: "2026-11",
      label: "Noviembre",
    });
  });

  it("capitalizes the Spanish month name", () => {
    expect(currentMonth(new Date("2026-01-15T12:00:00.000Z"))).toEqual({
      period: "2026-01",
      label: "Enero",
    });
  });

  it("keeps December together with its period key", () => {
    expect(currentMonth(new Date("2026-12-31T23:30:00.000Z"))).toEqual({
      period: "2026-12",
      label: "Diciembre",
    });
  });
});
