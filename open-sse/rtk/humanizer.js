// Humanizer injector: appends a "write like a person" instruction into the system
// message of the final request body, just before dispatch to the provider executor.
// Independent of the token savers (own toggle, not bypassed by the token-saver header).

import { injectSystemPrompt } from "./systemInject.js";
import { HUMANIZER_PROMPTS } from "./humanizerPrompts.js";

export function injectHumanizer(body, format, level) {
  injectSystemPrompt(body, format, HUMANIZER_PROMPTS[level]);
}
