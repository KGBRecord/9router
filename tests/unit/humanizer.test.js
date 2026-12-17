import { describe, it, expect } from "vitest";
import { HUMANIZER_PROMPTS, HUMANIZER_SOURCE } from "../../open-sse/rtk/humanizerPrompts.js";
import {
  HUMANIZER_LEVELS,
  HUMANIZER_LANGUAGES,
  detectLanguage,
  detectBodyLanguage,
  lastUserText,
  injectHumanizer,
} from "../../open-sse/rtk/humanizer.js";
import { FORMATS } from "../../open-sse/translator/formats.js";

const VI = "Mình cần viết lại email gửi sếp về tiến độ dự án tuần này, giúp mình với nhé.";
const EN = "Please rewrite my email to my manager about this week's project status.";

describe("Humanizer prompts", () => {
  it("has a non-empty prompt for every language and level", () => {
    for (const lang of Object.values(HUMANIZER_LANGUAGES)) {
      for (const level of Object.values(HUMANIZER_LEVELS)) {
        expect(typeof HUMANIZER_PROMPTS[lang][level]).toBe("string");
        expect(HUMANIZER_PROMPTS[lang][level].length).toBeGreaterThan(0);
      }
    }
  });

  it("starts each prompt with its marker and stays within 500 words", () => {
    for (const level of Object.values(HUMANIZER_LEVELS)) {
      expect(HUMANIZER_PROMPTS.en[level].startsWith("Humanizer:")).toBe(true);
      expect(HUMANIZER_PROMPTS.vi[level].startsWith("Humanizer tiếng Việt:")).toBe(true);
      for (const lang of Object.values(HUMANIZER_LANGUAGES)) {
        expect(HUMANIZER_PROMPTS[lang][level].split(/\s+/).length).toBeLessThanOrEqual(500);
      }
    }
  });

  it("never tells the model to add facts in Vietnamese", () => {
    for (const level of Object.values(HUMANIZER_LEVELS)) {
      expect(HUMANIZER_PROMPTS.vi[level]).toContain("Không thêm sự việc");
    }
  });

  it("records where the prompts came from", () => {
    expect(HUMANIZER_SOURCE.repo).toBe("KGBRecord/humanizer");
    expect(HUMANIZER_SOURCE.sha256).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("Humanizer language detection", () => {
  it("detects Vietnamese prose", () => {
    expect(detectLanguage(VI)).toBe("vi");
    expect(detectLanguage("Cảm ơn bạn rất nhiều vì đã giúp đỡ tôi hôm nay")).toBe("vi");
  });

  it("detects English prose", () => {
    expect(detectLanguage(EN)).toBe("en");
  });

  it("falls back to English for empty, short or non-string input", () => {
    expect(detectLanguage("")).toBe("en");
    expect(detectLanguage("ok")).toBe("en");
    expect(detectLanguage("đi")).toBe("en");
    expect(detectLanguage(null)).toBe("en");
    expect(detectLanguage(42)).toBe("en");
  });

  it("does not switch on a Vietnamese name inside English text", () => {
    expect(detectLanguage("Please send the invoice to Nguyễn Văn An before Friday.")).toBe("en");
  });

  it("does not switch on French or Portuguese accents", () => {
    expect(detectLanguage("Où est la bibliothèque? J'ai très envie de déjeuner à côté.")).toBe("en");
    expect(detectLanguage("Não sei onde fica a estação, você pode me ajudar então?")).toBe("en");
  });

  it("ignores code blocks and URLs when counting", () => {
    const code = "```js\nconst tên = 'Nguyễn Văn Ấn Đặng';\n```";
    expect(detectLanguage(`Fix this function please.\n${code}\nSee https://example.vn/đường-dẫn`)).toBe("en");
    const bigCode = "```js\n" + "const total = items.length;\n".repeat(200) + "```";
    expect(detectLanguage(`${VI}\n${bigCode}`)).toBe("vi");
  });

  it("treats unaccented Vietnamese as English (known limit)", () => {
    expect(detectLanguage("toi can ban giup viet lai email gui sep")).toBe("en");
  });
});

describe("Humanizer latest user text", () => {
  it("reads OpenAI chat messages, last user turn wins", () => {
    const body = { messages: [{ role: "user", content: EN }, { role: "assistant", content: "ok" }, { role: "user", content: VI }] };
    expect(lastUserText(body)).toBe(VI);
    expect(detectBodyLanguage(body)).toBe("vi");
  });

  it("reads content blocks and skips tool results", () => {
    const body = {
      messages: [
        { role: "user", content: [{ type: "text", text: VI }] },
        { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "x", input: {} }] },
        { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "Kết quả: không có lỗi nào được tìm thấy" }] },
      ],
    };
    expect(lastUserText(body)).toBe(VI);
  });

  it("reads Responses input arrays and strings", () => {
    expect(lastUserText({ input: [{ type: "message", role: "user", content: [{ type: "input_text", text: VI }] }] })).toBe(VI);
    expect(lastUserText({ input: VI })).toBe(VI);
  });

  it("reads Gemini contents, with and without a request wrapper", () => {
    expect(lastUserText({ contents: [{ role: "user", parts: [{ text: VI }] }] })).toBe(VI);
    expect(lastUserText({ request: { contents: [{ parts: [{ text: VI }] }] } })).toBe(VI);
  });

  it("returns empty text and English for bodies it cannot read", () => {
    expect(lastUserText(null)).toBe("");
    expect(lastUserText({})).toBe("");
    expect(lastUserText({ conversationState: { currentMessage: { userInputMessage: { content: VI } } } })).toBe("");
    expect(detectBodyLanguage({ messages: "not an array" })).toBe("en");
  });
});

describe("Humanizer injection", () => {
  it("injects into an OpenAI system message idempotently", () => {
    const body = { messages: [{ role: "system", content: "base" }, { role: "user", content: "hi" }] };
    expect(injectHumanizer(body, FORMATS.OPENAI, "full", "en")).toBe("en");
    injectHumanizer(body, FORMATS.OPENAI, "full", "en");
    expect(body.messages[0].content).toBe(`base\n\n${HUMANIZER_PROMPTS.en.full}`);
  });

  it("injects the Vietnamese prompt when asked", () => {
    const body = { messages: [{ role: "user", content: VI }] };
    expect(injectHumanizer(body, FORMATS.OPENAI, "lite", "vi")).toBe("vi");
    expect(body.messages[0]).toEqual({ role: "system", content: HUMANIZER_PROMPTS.vi.lite });
  });

  it("defaults to English when the language is missing or unknown", () => {
    const a = { messages: [{ role: "user", content: "hi" }] };
    const b = { messages: [{ role: "user", content: "hi" }] };
    expect(injectHumanizer(a, FORMATS.OPENAI, "lite")).toBe("en");
    expect(injectHumanizer(b, FORMATS.OPENAI, "lite", "fr")).toBe("en");
    expect(a.messages[0].content).toBe(HUMANIZER_PROMPTS.en.lite);
  });

  it("injects into Claude system field", () => {
    const body = { system: "base", messages: [] };
    injectHumanizer(body, FORMATS.CLAUDE, "lite", "vi");
    expect(body.system).toContain(HUMANIZER_PROMPTS.vi.lite);
  });

  it("no-ops and returns null on an unknown level", () => {
    const body = { messages: [{ role: "user", content: "hi" }] };
    expect(injectHumanizer(body, FORMATS.OPENAI, "nope", "en")).toBeNull();
    expect(body.messages).toHaveLength(1);
  });
});
