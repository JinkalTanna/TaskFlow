import { addDays } from "date-fns";
import { describe, expect, it } from "vitest";

import { safeRedirect } from "@/components/auth/flow";
import { isOverdue, isRiskyCommitment, toDateKey } from "@/lib/format";

describe("safeRedirect", () => {
  it("keeps a path on this site", () => {
    expect(safeRedirect("/invite/abc?x=1#y")).toBe("/invite/abc?x=1#y");
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "/login",
    "/Register",
    "",
    undefined,
  ])("rejects %s", (value) => {
    expect(safeRedirect(value)).toBeUndefined();
  });
});

describe("dates", () => {
  const today = toDateKey();
  const yesterday = toDateKey(addDays(new Date(), -1));

  it("does not count a task due today as overdue", () => {
    expect(isOverdue(today, "todo")).toBe(false);
    expect(isOverdue(yesterday, "todo")).toBe(true);
    expect(isOverdue(yesterday, "completed")).toBe(false);
  });

  it("uses the local calendar day", () => {
    expect(toDateKey(new Date(2027, 0, 2, 0, 30))).toBe("2027-01-02");
  });

  it("flags risky commitments", () => {
    const solid = { status: "open", confidence: 80, dueDate: today };
    expect(isRiskyCommitment(solid)).toBe(false);
    expect(isRiskyCommitment({ ...solid, confidence: 40 })).toBe(true);
    expect(isRiskyCommitment({ ...solid, dueDate: yesterday })).toBe(true);
    expect(isRiskyCommitment({ ...solid, status: "met", dueDate: yesterday })).toBe(false);
  });
});
