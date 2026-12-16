// Disabled-model entries are stored per provider as a flat id list. A provider can carry
// the same id under several kinds (ollama "clef" as chat vs System One), so non-chat kinds
// are stored scoped as "<kind>:<id>" and chat keeps the bare id (backward compatible).
const SCOPED_KINDS = ["image", "tts", "stt", "embedding", "imageToText", "systemone", "webSearch", "webFetch"];

export const disabledKey = (kind, id) => (!kind || kind === "llm" ? id : `${kind}:${id}`);

export const isModelDisabled = (disabledSet, model, kind) => {
  const k = kind || model?.kind || model?.type || "llm";
  return disabledSet.has(disabledKey(k, model.id));
};

/** Raw model ids disabled for one kind, from a provider's stored list. */
export const disabledIdsForKind = (storedKeys, kind) => {
  const list = Array.isArray(storedKeys) ? storedKeys : [];
  if (kind && kind !== "llm") {
    const prefix = `${kind}:`;
    return list.filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
  }
  // Chat: bare ids only, i.e. entries that do not start with a scoped kind prefix.
  return list.filter((k) => !SCOPED_KINDS.some((sk) => k.startsWith(`${sk}:`)));
};
