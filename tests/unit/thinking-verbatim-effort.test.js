import { describe, expect, it } from "vitest";
import { applyThinking } from "../../open-sse/translator/concerns/thinkingUnified.js";

const wire = (format, provider, model, effort) => {
  const body = { reasoning_effort: effort };
  applyThinking(format, model, body, provider);
  return body;
};

describe("chosen effort is what gets sent", () => {
  it.each(["low", "medium", "high", "xhigh", "max"])("DeepSeek forwards %s", (e) => {
    expect(wire("openai", "deepseek", "deepseek-v4-pro", e).reasoning_effort).toBe(e);
  });

  it.each([["none", false], ["minimal", "low"], ["low", "low"], ["medium", "medium"], ["high", "high"], ["xhigh", "max"], ["max", "max"]])(
    "Ollama %s -> think=%s",
    (e, think) => {
      expect(wire("ollama", "ollama", "deepseek-v4.1-flash:1214", e)).toEqual({ think });
    },
  );
});
