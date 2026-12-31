import { describe, expect, it } from "vitest";
import { aggregateComboCapabilities, applyVisionMark } from "../../open-sse/providers/capabilities.js";

const caps = () => ({ vision: false, tools: true, contextWindow: 1000, maxOutput: 100 });

describe("manual combo vision mark", () => {
  it("overrides detection only when set", () => {
    expect(applyVisionMark(caps(), { vision: true }).vision).toBe(true);
    expect(applyVisionMark(caps(), {}).vision).toBe(false);
  });

  it("carries a nested combo's mark to its parent", () => {
    const lookup = { mid: ["x/a"] };
    expect(aggregateComboCapabilities(["mid"], lookup, caps, 0, { mid: { vision: true } }).vision).toBe(true);
    expect(aggregateComboCapabilities(["mid"], lookup, caps).vision).toBe(false);
  });
});
