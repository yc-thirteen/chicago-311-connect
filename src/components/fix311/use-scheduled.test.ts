import { describe, expect, it } from "vitest";
import type { Plan, PlanItem } from "@/lib/plan-store";
import { scheduledFromPlan, scheduledLine, scheduledMessage } from "./use-scheduled";

const item = (p: Partial<PlanItem>): PlanItem => ({
  blockId: "b-woodlawn-5800",
  amount: 112_400,
  quantities: {},
  sortOrder: 0,
  status: "published",
  month: "Apr 2027",
  variant: "full",
  ...p,
});

describe("public repair schedule (month + predicted cost)", () => {
  it("shows the published month and predicted cost for the marker's block", () => {
    const plan: Plan = { items: [item({})], publishedAt: 1 };
    const s = scheduledFromPlan(plan, "m1")!;
    expect(s).toMatchObject({ month: "Apr 2027", cost: 112_400, costLabel: "$112K", daysOnSite: 3 });
    expect(scheduledLine(s)).toBe("Scheduled by the City · Apr 2027 · predicted $112K");
    expect(scheduledMessage(s)).toBe("The City scheduled this repair for Apr 2027. Predicted cost: $112K.");
  });

  it("nothing until the plan is published; no cost part when the amount is unknown", () => {
    expect(scheduledFromPlan({ items: [item({ status: "in_plan" })], publishedAt: null }, "m1")).toBeNull();
    expect(scheduledFromPlan({ items: [item({})], publishedAt: 1 }, "m-not-in-a-block")).toBeNull();
    const s = scheduledFromPlan({ items: [item({ amount: 0 })], publishedAt: 1 }, "m1")!;
    expect(s.costLabel).toBeNull();
    expect(scheduledLine(s)).toBe("Scheduled by the City · Apr 2027");
  });

  it("formats large amounts en-US", () => {
    const s = scheduledFromPlan({ items: [item({ amount: 1_412_000 })], publishedAt: 1 }, "m1")!;
    expect(s.costLabel).toBe("$1,412K");
  });
});
