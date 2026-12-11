import { describe, expect, it } from "vitest";

import { getYAxisWidth } from "./chart-view";

// The Y axis of a money chart has to hold the whole label Recharts formats:
// "$ 167.000,00" does not fit in the fixed 72 pixels the chart used to reserve.
// These cases pin the three rules of the computation (minimum, estimate and cap)
// without rendering SVG, since the label is all the axis needs to know.
describe("getYAxisWidth", () => {
  it("sizes the axis for a six-figure amount with its currency sign", () => {
    // "$ 167.000,00" is 12 characters: 12 * 7.2 + 16 = 102.4, rounded up.
    expect(getYAxisWidth([{ mes: "enero", gasto: 167_000 }], ["gasto"], "currency")).toBe(103);
  });

  it("keeps the minimum width for labels that already fit", () => {
    // A short number must not leave a hole between the axis and the bars.
    expect(getYAxisWidth([{ mes: "enero", gasto: 5 }], ["gasto"], "number")).toBe(72);
  });

  it("grows with the longest label instead of staying fixed", () => {
    const small = getYAxisWidth([{ mes: "enero", gasto: 1_000 }], ["gasto"], "currency");
    const large = getYAxisWidth([{ mes: "enero", gasto: 1_000_000 }], ["gasto"], "currency");

    expect(large).toBeGreaterThan(small);
  });

  it("accounts for a negative amount, which is longer than its positive", () => {
    // "$ -167.000,00" adds the sign the issue showed cut off in the axis.
    expect(getYAxisWidth([{ mes: "enero", gasto: -167_000 }], ["gasto"], "currency")).toBe(110);
  });

  it("uses the longest label across every series", () => {
    const data = [{ mes: "enero", chico: 5, grande: 167_000 }];

    expect(getYAxisWidth(data, ["chico", "grande"], "currency")).toBe(103);
  });

  it("ignores columns the chart does not plot on the y axis", () => {
    const data = [{ mes: "un texto muchísimo más largo que cualquier número", gasto: 5 }];

    expect(getYAxisWidth(data, ["gasto"], "number")).toBe(72);
  });

  it("formats empty values as a dash, which fits in the minimum", () => {
    expect(getYAxisWidth([{ mes: "enero", gasto: null }], ["gasto"], "currency")).toBe(72);
  });

  it("caps the width so an absurd amount does not eat the plot area", () => {
    // "$ 1.000.000.000.000,00" would ask for ~174 pixels; the cap keeps it at 128.
    expect(getYAxisWidth([{ mes: "enero", gasto: 1_000_000_000_000 }], ["gasto"], "currency")).toBe(128);
  });
});
