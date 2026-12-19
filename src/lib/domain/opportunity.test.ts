import { describe, expect, it } from "vitest";

import type { Opportunity } from "@/lib/api/types";

import { isOwnedByAnotherAttendant, pickOpenOpportunity } from "./opportunity";

const base: Opportunity = {
  id: "o1",
  contactId: "c1",
  stage: "QUALIFIED",
  score: 80,
  estimatedValue: null,
  ownerType: "human",
  ownerUserId: "u-other",
  lostReason: null,
  stageChangedAt: "2026-12-18T10:00:00.000Z",
  createdAt: "2026-12-18T10:00:00.000Z",
  updatedAt: "2026-12-18T10:00:00.000Z",
};

describe("opportunity rules", () => {
  it("picks the newest non-terminal opportunity", () => {
    const won = { ...base, id: "won", stage: "WON" as const, createdAt: "2026-12-18T12:00:00.000Z" };
    const older = { ...base, id: "older", createdAt: "2026-12-01T10:00:00.000Z" };
    expect(pickOpenOpportunity([older, won, base])?.id).toBe("o1");
    expect(pickOpenOpportunity([won])).toBeUndefined();
  });

  it("blocks agents on leads owned by another attendant, never managers", () => {
    expect(isOwnedByAnotherAttendant(base, { id: "me", role: "agent" })).toBe(true);
    expect(isOwnedByAnotherAttendant(base, { id: "u-other", role: "agent" })).toBe(false);
    expect(isOwnedByAnotherAttendant(base, { id: "me", role: "manager" })).toBe(false);
    expect(isOwnedByAnotherAttendant({ ...base, ownerType: "ai", ownerUserId: null }, { id: "me", role: "agent" })).toBe(false);
    expect(isOwnedByAnotherAttendant(undefined, { id: "me", role: "agent" })).toBe(false);
  });
});
