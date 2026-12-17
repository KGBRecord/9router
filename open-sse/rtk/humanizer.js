// Humanizer injector: appends a "write like a person" instruction into the system
// message of the final request body, just before dispatch to the provider executor.
// Independent of the token savers (own toggle, not bypassed by the token-saver header).
//
// The prompt follows the language of the user's latest message (English or
// Vietnamese). Prompts are vendored from KGBRecord/humanizer; see
// scripts/syncHumanizerPrompts.mjs.

import { injectSystemPrompt } from "./systemInject.js";
import { HUMANIZER_PROMPTS } from "./humanizerPrompts.js";
import { ROLE } from "../translator/schema/roles.js";

export const HUMANIZER_LEVELS = {
  LITE: "lite",
  FULL: "full",
};

export const HUMANIZER_LANGUAGES = {
  EN: "en",
  VI: "vi",
};

// Letters only Vietnamese uses: ă đ ơ ư and the tone-marked block U+1EA0..U+1EF9.
// â ê ô are left out because Portuguese and French use them too.
const VI_ONLY = /[\u0103\u0111\u01A1\u01B0\u1EA0-\u1EF9]/gi;
const LETTERS = /\p{L}/gu;
const CODE_FENCE = /```[\s\S]*?```|`[^`\n]*`/g;
const URL = /\bhttps?:\/\/\S+/g;
const MAX_SCAN_CHARS = 500000;
const SAMPLE_CHARS = 2000; // taken from the start and the end of the prose
const MIN_LETTERS = 8;
const MIN_VI_LETTERS = 3;
const MIN_VI_RATIO = 0.08;

// Text parts of one message content: a string, or an array of typed blocks.
// tool_result, images and the like are skipped on purpose.
function textOf(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
    .filter(Boolean)
    .join("\n");
}

function lastUserIn(items, roleOf, contentOf) {
  if (!Array.isArray(items)) return "";
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (!item || roleOf(item) !== ROLE.USER) continue;
    const text = textOf(contentOf(item)).trim();
    if (text) return text;
  }
  return "";
}

// Latest user-written text of a request body, whatever the wire format. Returns ""
// when nothing is found. Never throws.
export function lastUserText(body) {
  try {
    if (!body || typeof body !== "object") return "";
    const candidates = [
      () => lastUserIn(body.messages, (m) => m.role, (m) => m.content),
      () => (typeof body.input === "string" ? body.input : lastUserIn(body.input, (m) => m.role, (m) => m.content)),
      () => lastUserIn(body.contents, (m) => m.role || ROLE.USER, (m) => m.parts),
      () => lastUserIn(body.request?.contents, (m) => m.role || ROLE.USER, (m) => m.parts),
    ];
    for (const find of candidates) {
      const text = find();
      if (text) return text;
    }
  } catch (_) {
    // fail-open
  }
  return "";
}

// "vi" when the text is mostly Vietnamese prose, else "en". Unaccented Vietnamese
// ("toi can ban giup") is not detected and falls back to English.
export function detectLanguage(text) {
  try {
    if (typeof text !== "string" || !text) return HUMANIZER_LANGUAGES.EN;
    // Strip code and URLs first, so a long pasted file cannot hide the question.
    const prose = text.slice(-MAX_SCAN_CHARS).replace(CODE_FENCE, " ").replace(URL, " ");
    const sample =
      prose.length > 2 * SAMPLE_CHARS ? prose.slice(0, SAMPLE_CHARS) + " " + prose.slice(-SAMPLE_CHARS) : prose;
    const letters = (sample.match(LETTERS) || []).length;
    if (letters < MIN_LETTERS) return HUMANIZER_LANGUAGES.EN;
    const vi = (sample.match(VI_ONLY) || []).length;
    return vi >= MIN_VI_LETTERS && vi / letters >= MIN_VI_RATIO
      ? HUMANIZER_LANGUAGES.VI
      : HUMANIZER_LANGUAGES.EN;
  } catch (_) {
    return HUMANIZER_LANGUAGES.EN;
  }
}

export function detectBodyLanguage(body) {
  return detectLanguage(lastUserText(body));
}

// Injects the prompt for `level` in `language` (English when omitted or unknown).
// Returns the language injected, or null when nothing was injected.
export function injectHumanizer(body, format, level, language) {
  const lang = HUMANIZER_PROMPTS[language] ? language : HUMANIZER_LANGUAGES.EN;
  const prompt = HUMANIZER_PROMPTS[lang]?.[level];
  if (!prompt) return null;
  injectSystemPrompt(body, format, prompt);
  return lang;
}
