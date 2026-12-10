import { describe, expect, it } from "vitest";

import { nextSupplyTab } from "./tab-navigation";

describe("nextSupplyTab", () => {
  it("moves with the arrow keys and wraps around", () => {
    expect(nextSupplyTab("supply", "ArrowRight")).toBe("packaging");
    expect(nextSupplyTab("packaging", "ArrowRight")).toBe("supply");
    expect(nextSupplyTab("packaging", "ArrowLeft")).toBe("supply");
    expect(nextSupplyTab("supply", "ArrowLeft")).toBe("packaging");
  });

  it("jumps to the first and last tabs with Home and End", () => {
    expect(nextSupplyTab("packaging", "Home")).toBe("supply");
    expect(nextSupplyTab("supply", "End")).toBe("packaging");
  });

  it("leaves other keys to the browser", () => {
    for (const key of ["Tab", "Enter", " ", "Escape", "ArrowUp", "ArrowDown"]) {
      expect(nextSupplyTab("supply", key)).toBeNull();
    }
  });
});
