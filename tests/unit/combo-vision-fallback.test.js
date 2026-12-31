// "Vision: On" combo: images reach the Vision Adapter before a member that cannot read them.
import { describe, it, expect, vi, beforeEach } from "vitest";

const fx = vi.hoisted(() => ({ settings: {}, combos: [], calls: [], down: new Set() }));

vi.mock("@/lib/localDb", () => ({
  getSettings: async () => fx.settings,
  getModelAliases: async () => ({}),
  getComboByName: async (name) => fx.combos.find((c) => c.name === name) || null,
  getProviderNodes: async () => [],
  getCombos: async () => fx.combos,
}));
vi.mock("@/lib/db/repos/combosRepo.js", () => ({ getCombos: async () => fx.combos }));
vi.mock("@/lib/db/repos/apiKeysRepo.js", () => ({ getApiKeyByKey: async () => null }));
vi.mock("@/lib/usageDb.js", () => ({ saveRequestUsage: vi.fn() }));
vi.mock("@/sse/services/auth.js", () => ({
  getProviderCredentials: async () => ({ connectionId: "c", connectionName: "mock" }),
  markAccountUnavailable: async () => ({ shouldFallback: false }),
  clearAccountError: vi.fn(),
  extractApiKey: () => null,
  isValidApiKey: async () => true,
}));
vi.mock("@/sse/services/tokenRefresh.js", () => ({ checkAndRefreshToken: async (_p, c) => c, updateProviderCredentials: vi.fn() }));
vi.mock("open-sse/handlers/chatCore.js", () => ({
  handleChatCore: async ({ modelInfo }) => {
    fx.calls.push(modelInfo.model);
    if (fx.down.has(modelInfo.model)) {
      return { success: false, status: 429, error: "quota", response: Response.json({ error: { message: "quota" } }, { status: 429 }) };
    }
    return { success: true, response: Response.json({ choices: [{ message: { content: "ok" } }] }) };
  },
}));

const { handleChat } = await import("../../src/sse/handlers/chat.js");

const OPUS = "claude-opus-5-6";
const PRO = "deepseek-v4-pro";
const BACKUP = "claude-sonnet-5-6";
const image = [{ type: "image_url", image_url: { url: "data:image/png;base64,iVBORw0KGgo=" } }];
const ask = (model, content = image) => handleChat(new Request("http://localhost/v1/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ model, messages: [{ role: "user", content }] }),
}));

beforeEach(() => {
  fx.calls = [];
  fx.down = new Set([OPUS]);
  fx.combos = [
    { id: "1", name: "one", models: ["high"] },
    { id: "2", name: "high", models: [`cc/${OPUS}`, `ds/${PRO}`] },
  ];
  fx.settings = {
    comboStrategy: "fallback",
    comboStrategies: { one: { vision: true } },
    capacityAdapter: { vision: { enabled: true, models: [`cc/${BACKUP}`] } },
  };
});

describe("combo marked Vision: On", () => {
  it("tries the adapter before a nested member that cannot read images", async () => {
    expect((await ask("one")).status).toBe(200);
    expect(fx.calls).toEqual([OPUS, BACKUP]);
  });

  it("works on the combo called directly", async () => {
    fx.settings.comboStrategies = { high: { vision: true } };
    await ask("high");
    expect(fx.calls).toEqual([OPUS, BACKUP]);
  });

  it("still reaches the blind member when the adapter fails too", async () => {
    fx.down.add(BACKUP);
    await ask("one");
    expect(fx.calls).toEqual([OPUS, BACKUP, PRO]);
  });

  it("changes nothing when the mark is off or the request has no image", async () => {
    await ask("one", "hi");
    expect(fx.calls).toEqual([OPUS, PRO]);
    fx.calls = [];
    fx.settings.comboStrategies = {};
    await ask("one");
    expect(fx.calls).toEqual([OPUS, PRO]);
  });
});
