// Apply a fetched provider catalogue to the models 9router stores (custom models,
// disabled list). Shared by the provider page (chat) and the media-provider
// ModelsCard (image / stt / embedding / systemone ...). Callers refresh their own state.
import { disabledKey } from "@/shared/utils/disabledModelKey";

const BATCH = 10;

const post = (url, body) => fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const inBatches = async (items, fn) => {
  const out = [];
  for (let i = 0; i < items.length; i += BATCH) {
    out.push(...await fn(items.slice(i, i + BATCH)));
  }
  return out;
};

/**
 * @param {object} p
 * @param {string} p.providerAlias  storage alias the models are saved under
 * @param {string} [p.kind="llm"]   kind of the page being edited (removeCustom rows use it)
 * @param {Array}  p.add            [{ id, name, type, caps, upstreamModelId, convertFromLlm }]
 * @param {string[]} p.removeCustom custom model ids to delete (of `kind`)
 * @param {string[]} [p.hide]       raw model ids to hide (stored kind-scoped via disabledKey)
 * @param {string[]} [p.show]       ids removed from the disabled list
 * @returns {Promise<string>} human summary
 */
export async function applyFetchedModels({ providerAlias, kind = "llm", add, removeCustom, hide = [], show = [] }) {
  let added = 0;
  let removed = 0;
  for (let i = 0; i < add.length; i += BATCH) {
    const chunk = add.slice(i, i + BATCH);
    const results = await Promise.all(chunk.map((m) => post("/api/models/custom", {
      providerAlias,
      id: m.id,
      type: m.type || kind,
      ...(m.name && m.name !== m.id ? { name: m.name } : {}),
      ...(m.caps && (m.type || kind) === "llm" ? { caps: m.caps } : {}),
      ...(m.upstreamModelId ? { upstreamModelId: m.upstreamModelId } : {}),
    })));
    added += results.filter((r) => r.ok).length;
    // Converted models: drop the old chat row once the typed one is saved.
    await Promise.all(chunk.filter((m, k) => m.convertFromLlm && results[k].ok).map((m) => fetch(
      `/api/models/custom?${new URLSearchParams({ providerAlias, id: m.id, type: "llm" })}`,
      { method: "DELETE" },
    )));
  }
  const delResults = await inBatches(removeCustom, (chunk) => Promise.all(chunk.map((id) => fetch(
    `/api/models/custom?${new URLSearchParams({ providerAlias, id, type: kind })}`,
    { method: "DELETE" },
  ))));
  removed = delResults.filter((r) => r.ok).length;

  let hidden = 0;
  if (hide.length > 0) {
    const res = await post("/api/models/disabled", { providerAlias, ids: hide.map((id) => disabledKey(kind, id)) });
    if (res.ok) hidden = hide.length;
  }
  const showResults = await inBatches(show, (chunk) => Promise.all(chunk.map((id) => fetch(
    `/api/models/disabled?providerAlias=${encodeURIComponent(providerAlias)}&id=${encodeURIComponent(disabledKey(kind, id))}`,
    { method: "DELETE" },
  ))));
  const shown = showResults.filter((r) => r.ok).length;

  const parts = [`added ${added}/${add.length}`];
  if (removeCustom.length) parts.push(`deleted ${removed}/${removeCustom.length}`);
  if (hide.length) parts.push(`hidden ${hidden}/${hide.length}`);
  if (show.length) parts.push(`shown ${shown}/${show.length}`);
  return `Done: ${parts.join(", ")}.`;
}
