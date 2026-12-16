import { describe, it, expect } from "vitest";
import { disabledKey, disabledIdsForKind } from "@/shared/utils/disabledModelKey.js";
import { buildModelGroups } from "@/shared/utils/selectableModels.js";

const conn = [{ provider: "ollama", isActive: true }];
const values = (g) => Object.values(g).flatMap((x) => x.models.map((m) => m.value));

describe("kind-scoped disabled models", () => {
  it("keys: chat bare, other kinds scoped", () => {
    expect(disabledKey("llm", "clef")).toBe("clef");
    expect(disabledKey("systemone", "clef")).toBe("systemone:clef");
    expect(disabledKey("systemone", "clef:cloud")).toBe("systemone:clef:cloud");
  });

  it("disabledIdsForKind splits one stored list per kind", () => {
    const stored = ["gpt-oss:120b", "systemone:clef", "systemone:clef:cloud", "image:x"];
    expect(disabledIdsForKind(stored, "systemone")).toEqual(["clef", "clef:cloud"]);
    expect(disabledIdsForKind(stored, "llm")).toEqual(["gpt-oss:120b"]);
    expect(disabledIdsForKind(stored, "image")).toEqual(["x"]);
  });

  it("hiding the chat id does not hide the System One model with the same id", () => {
    const g = buildModelGroups({ connections: conn, kindFilter: "systemone", disabledModels: { ollama: ["clef"] } });
    expect(values(g)).toContain("ollama/clef");
  });

  it("hiding the System One model hides it from the System One picker only", () => {
    const g = buildModelGroups({ connections: conn, kindFilter: "systemone", disabledModels: { ollama: ["systemone:clef"] } });
    expect(values(g)).not.toContain("ollama/clef");
    expect(values(g)).toContain("ollama/clef-flash");
  });
});
