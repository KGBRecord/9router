import { describe, it, expect } from "vitest";
import { HUMANIZER_LEVELS, HUMANIZER_PROMPTS } from "../../open-sse/rtk/humanizerPrompts.js";
import { injectHumanizer } from "../../open-sse/rtk/humanizer.js";
import { FORMATS } from "../../open-sse/translator/formats.js";

describe("Humanizer", () => {
  it("has a non-empty prompt for every level", () => {
    for (const level of Object.values(HUMANIZER_LEVELS)) {
      expect(typeof HUMANIZER_PROMPTS[level]).toBe("string");
      expect(HUMANIZER_PROMPTS[level].length).toBeGreaterThan(0);
    }
  });

  it("injects into an OpenAI system message idempotently", () => {
    const body = { messages: [{ role: "system", content: "base" }, { role: "user", content: "hi" }] };
    injectHumanizer(body, FORMATS.OPENAI, "full");
    injectHumanizer(body, FORMATS.OPENAI, "full");
    expect(body.messages[0].content).toBe(`base\n\n${HUMANIZER_PROMPTS.full}`);
  });

  it("injects into Claude system field", () => {
    const body = { system: "base", messages: [] };
    injectHumanizer(body, FORMATS.CLAUDE, "lite");
    expect(body.system).toContain(HUMANIZER_PROMPTS.lite);
  });

  it("no-ops on unknown level", () => {
    const body = { messages: [{ role: "user", content: "hi" }] };
    injectHumanizer(body, FORMATS.OPENAI, "nope");
    expect(body.messages).toHaveLength(1);
  });
});
