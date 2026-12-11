import { describe, expect, it } from "vitest";

import type { Db } from "@/lib/db/client";

import type { VerifiedUserId } from "./auth";
import { listChangesInRangeService } from "./change-log";

describe("listChangesInRangeService", () => {
  it("reads the caller's changes in the range and unwraps stored values", async () => {
    const occurredAt = new Date("2026-12-05T12:00:00.000Z");
    const row = {
      changeSetId: "set-1",
      entityType: "Supply",
      before: { value: null },
      after: { value: "Harina" },
      occurredAt,
    };
    const db = {
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: async () => [row],
          }),
        }),
      }),
    } as unknown as Db;

    const result = await listChangesInRangeService(
      "00000000-0000-4000-8000-000000000002" as VerifiedUserId,
      new Date("2026-12-01T00:00:00.000Z"),
      new Date("2027-01-01T00:00:00.000Z"),
      db,
    );

    expect(result).toEqual([{ ...row, before: null, after: "Harina" }]);
  });
});
