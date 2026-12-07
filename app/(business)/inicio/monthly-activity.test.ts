import { describe, expect, it } from "vitest";

import { buildMonthlyActivity, changeQueryRange, monthOptions } from "./monthly-activity";

const emptyInput = {
  period: "2026-12",
  currentPeriod: "2026-12",
  expenseLineCount: 0,
  expenseTotal: "0.00",
  changes: [],
  pendingTaskCount: 0,
  allReady: true,
};

describe("buildMonthlyActivity", () => {
  it("counts one save even when it changed several fields", () => {
    const activity = buildMonthlyActivity({
      ...emptyInput,
      expenseLineCount: 2,
      expenseTotal: "1500.50",
      changes: [
        {
          changeSetId: "set-1",
          entityType: "Supply",
          occurredAt: new Date("2026-12-05T12:00:00.000Z"),
          before: null,
          after: "Harina",
        },
        {
          changeSetId: "set-1",
          entityType: "Supply",
          occurredAt: new Date("2026-12-05T12:00:00.000Z"),
          before: null,
          after: "50",
        },
      ],
      pendingTaskCount: 1,
      allReady: false,
    });

    expect(activity.savedCount).toBe(1);
    expect(activity.creationCount).toBe(1);
    expect(activity.updateCount).toBe(0);
    expect(activity.expenseCount).toBe(2);
    expect(activity.expenseTotal).toBe("$ 1.500,50");
    expect(activity.pendingTaskCount).toBe(1);
    expect(activity.isCurrentMonth).toBe(true);
    expect(activity.label).toBe("Diciembre de 2026");
    expect(activity.hasActivity).toBe(true);
  });

  it("ignores changes from another Argentina month and labels updates in Spanish", () => {
    const activity = buildMonthlyActivity({
      ...emptyInput,
      changes: [
        {
          changeSetId: "old",
          entityType: "Product",
          occurredAt: new Date("2026-12-01T01:00:00.000Z"),
          before: null,
          after: "Torta",
        },
        {
          changeSetId: "edit",
          entityType: "Product",
          occurredAt: new Date("2026-12-10T15:30:00.000Z"),
          before: "Torta",
          after: "Torta nueva",
        },
      ],
    });

    expect(activity.savedCount).toBe(1);
    expect(activity.updateCount).toBe(1);
    expect(activity.entries).toEqual([{ id: "edit", label: "Cambio de Producto", when: "10-dic, 12:30" }]);
  });

  it("shows no activity when the month has no data", () => {
    expect(buildMonthlyActivity(emptyInput).hasActivity).toBe(false);
  });
});

describe("changeQueryRange", () => {
  it("covers the Argentina month even when UTC is ahead", () => {
    const { from, to } = changeQueryRange("2026-12");
    const firstArgentinaInstant = new Date("2026-12-01T03:00:00.000Z");
    const nextArgentinaInstant = new Date("2027-01-01T03:00:00.000Z");

    expect(firstArgentinaInstant.getTime()).toBeGreaterThanOrEqual(from.getTime());
    expect(firstArgentinaInstant.getTime()).toBeLessThan(to.getTime());
    expect(nextArgentinaInstant.getTime()).toBeLessThan(to.getTime());
  });
});

describe("monthOptions", () => {
  it("adds a historical month that is outside the recent window", () => {
    const options = monthOptions("2026-12", "2025-03", 3);

    expect(options).toContain("2026-12");
    expect(options).toContain("2025-03");
    expect(options[0]).toBe("2026-12");
  });
});
