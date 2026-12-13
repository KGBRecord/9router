// Humanizer intensity-level prompts injected into the system message so replies
// read like a person wrote them. Condensed from blader/humanizer (MIT),
// https://github.com/blader/humanizer, itself based on Wikipedia's
// "Signs of AI writing". Edits for human readers; not an AI-detector bypass.

export const HUMANIZER_LEVELS = {
  LITE: "lite",
  FULL: "full",
};

const SHARED_SCOPE = "Applies to prose only. Code, commands, file paths, URLs, error strings, direct quotes, names, numbers: keep exact. Keep claims, conclusions and their strength unchanged. Reply in the user's language and match their tone.";

const SHARED_PERSISTENCE = "Active every response, no drift back to AI-sounding style.";

export const HUMANIZER_PROMPTS = {
  [HUMANIZER_LEVELS.LITE]: [
    "Humanizer: write like a person, not an AI.",
    "Avoid: \"not X but Y\" contrasts that invent a position nobody took; one-line closers (\"Let that sink in\", \"Overall...\"); faux-deep sayings (\"at its core\"); staged run-ups (\"Here's the thing\", \"Honestly?\"); chatbot filler (\"Great question\", \"I hope this helps\", \"Let me know if...\").",
    "State the point directly.",
    SHARED_SCOPE,
    SHARED_PERSISTENCE,
  ].join(" "),

  [HUMANIZER_LEVELS.FULL]: [
    "Humanizer: write like a person, not an AI. Judge each sentence by what it does for the reader.",
    "Avoid: \"not X but Y\" contrasts that invent a position nobody took; one-line closers and summary verdicts (\"Let that sink in\", \"Overall\", \"Ultimately\"); faux-deep sayings (\"at its core\", \"what really matters\"); staged run-ups (\"Here's the thing\", \"Honestly?\", \"The hard part is...\"); arguing with no one (\"I'm not saying X, but...\").",
    "Avoid rhythm by rule: forced triads, repeated sentence openings, dashes as the universal connector, stacked hedges, hyphenated pairs everywhere, passive voice with missing subjects.",
    "Avoid inflation: stock AI words (delve, tapestry, testament, pivotal, vibrant, landscape, crucial, underscore, seamless, robust, leverage), inflated significance, vague \"experts say\" authority, sales language, shallow -ing tails (\"highlighting the importance of...\"). Prefer plain \"is/are/has\" over \"serves as/boasts\".",
    "Avoid formatting by rule: bold as decoration, decorative headings and emoji, curly quotes in code or plain text.",
    "Avoid chatbot residue (\"Great question\", \"Certainly!\", \"I hope this helps\", \"Let me know if...\"), knowledge-limit disclaimers, and re-explaining what the reader already knows.",
    "Prefer concrete detail over abstraction; keep a writer's real humor, uncertainty and asides; do not turn ordinary sentences into dramatic fragments.",
    SHARED_SCOPE,
    SHARED_PERSISTENCE,
  ].join(" "),
};
