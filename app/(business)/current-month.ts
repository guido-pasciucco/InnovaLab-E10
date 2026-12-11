import "server-only";

import { currentPeriodKey } from "@/lib/services/business-cost";

export type CurrentMonth = {
  period: string;
  label: string;
};

// The navbar label and the home panel share the same month. It is derived on
// the server from the period key used by the cost services (Argentina time),
// so the browser clock or its timezone can never change what the user sees.
export function currentMonth(now: Date = new Date()): CurrentMonth {
  const period = currentPeriodKey(now);
  const [year, month] = period.split("-").map(Number);
  // Format the key in UTC: the day is fixed by the Argentina period above, so
  // another timezone cannot shift it to the previous or the next month.
  const label = new Intl.DateTimeFormat("es-AR", {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  return { period, label: label.charAt(0).toUpperCase() + label.slice(1) };
}
