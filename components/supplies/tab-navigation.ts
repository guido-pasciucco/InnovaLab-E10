import type { SupplyKind } from "@/lib/schemas/supplies/fields";

// Single source of truth for the tab order: the visual order and the keyboard
// order (arrows, Home and End) must agree.
export const SUPPLY_TAB_ORDER: readonly SupplyKind[] = ["supply", "packaging"];

// Keyboard activation for the supplies tablist (ARIA Authoring Practices):
// ArrowRight/ArrowLeft wrap around, Home/End jump to the first/last tab. Other
// keys keep the browser's default behaviour (Tab leaves the tablist, Enter
// follows the link).
export function nextSupplyTab(current: SupplyKind, key: string): SupplyKind | null {
  const index = SUPPLY_TAB_ORDER.indexOf(current);
  if (index < 0) return null;

  switch (key) {
    case "ArrowRight":
      return SUPPLY_TAB_ORDER[(index + 1) % SUPPLY_TAB_ORDER.length];
    case "ArrowLeft":
      return SUPPLY_TAB_ORDER[(index - 1 + SUPPLY_TAB_ORDER.length) % SUPPLY_TAB_ORDER.length];
    case "Home":
      return SUPPLY_TAB_ORDER[0];
    case "End":
      return SUPPLY_TAB_ORDER[SUPPLY_TAB_ORDER.length - 1];
    default:
      return null;
  }
}
