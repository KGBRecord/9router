"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import PropTypes from "prop-types";
import { Button, Modal } from "@/shared/components";

// Non-chat kinds a provider catalog can mix in; this modal only manages LLM rows.
const NON_LLM_KINDS = new Set(["image", "embedding", "embeddings", "tts", "stt", "audio", "moderation", "rerank", "video"]);

const APPLY_MODES = [
  { value: "add", label: "Add selected", desc: "Add the ticked models to the saved list. Nothing is removed." },
  { value: "replace", label: "Sync custom list", desc: "Add the ticked models and delete saved custom models that are not ticked." },
  { value: "hide", label: "Add + hide the rest", desc: "Add the ticked models, show ticked built-ins, and hide every listed or saved model that is not ticked." },
];

// Why Apply is disabled, per mode — each mode has a different "no-op" condition.
const IDLE_HINT = {
  add: "nothing to add: every ticked model is already saved or built-in.",
  replace: "nothing to change: the ticked list already matches your saved custom models.",
  hide: "nothing to change: every unticked built-in is already hidden.",
};

const EMPTY_SET = new Set();

function stripPrefix(id, prefixes) {
  for (const prefix of prefixes) {
    if (prefix && id.startsWith(`${prefix}/`)) return id.slice(prefix.length + 1);
  }
  return id;
}

export default function FetchModelsModal({
  isOpen,
  onClose,
  providerId,
  providerStorageAlias,
  kind = "llm",
  allowHide = true,
  connections,
  builtInIds,
  hideableIds = EMPTY_SET,
  customIds,
  systemoneIds = EMPTY_SET,
  disabledIds = EMPTY_SET,
  onApply,
}) {
  const activeConnections = useMemo(() => connections.filter((c) => c.isActive !== false), [connections]);
  const [connectionId, setConnectionId] = useState(() => connections.find((c) => c.isActive !== false)?.id || "");
  const [loading, setLoading] = useState(() => connections.some((c) => c.isActive !== false));
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [fetched, setFetched] = useState([]); // [{ id, name, upstreamModelId, caps }]
  const [selected, setSelected] = useState(() => new Set());
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("add");
  // Kind the newly added models are stored as. "systemone" feeds the System One
  // router picker; the provider catalogue carries no kind, so the user chooses.
  const [addAs, setAddAs] = useState("llm");
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState("");

  // Fetch only; callers reset state first (the mount effect starts clean).
  const fetchModels = useCallback(async (connId) => {
    if (!connId) return;
    try {
      const res = await fetch(`/api/providers/${connId}/models`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || `Failed to fetch models (${res.status})`);
        return;
      }
      if (data.warning) setWarning(data.warning);
      const seen = new Set();
      const rows = [];
      for (const model of data.models || []) {
        const raw = model?.id || model?.slug || model?.model || model?.name;
        if (typeof raw !== "string" || !raw) continue;
        const modelKind = model.kind || model.type;
        if (typeof modelKind === "string") {
          // Chat page: skip non-chat rows. Media page: skip rows the catalogue tags as another kind.
          if (kind === "llm" ? NON_LLM_KINDS.has(modelKind.toLowerCase()) : modelKind.toLowerCase() !== kind) continue;
        }
        const id = stripPrefix(raw.replace(/^models\//, ""), [providerId, providerStorageAlias]);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const caps = {};
        if (typeof model.isVL === "boolean") caps.vision = model.isVL;
        if (typeof model.isReasoning === "boolean") caps.reasoning = model.isReasoning;
        rows.push({
          id,
          name: model.name || model.displayName || model.display_name || id,
          upstreamModelId: model.upstreamModelId && model.upstreamModelId !== id ? model.upstreamModelId : undefined,
          caps: Object.keys(caps).length ? caps : undefined,
        });
      }
      setFetched(rows);
      // Default: tick everything that is not saved yet.
      setSelected(new Set(rows.filter((r) => !builtInIds.has(r.id) && !customIds.has(r.id)).map((r) => r.id)));
    } catch (err) {
      setError(err.message || "Failed to fetch models");
    } finally {
      setLoading(false);
    }
  }, [providerId, providerStorageAlias, kind, builtInIds, customIds]);

  const load = (connId) => {
    setLoading(true);
    setError("");
    setWarning("");
    setResult("");
    setFetched([]);
    setSelected(new Set());
    return fetchModels(connId);
  };

  // The page mounts this component per open, so mount == "modal opened".
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
    fetchModels(connectionId);
  }, []);

  const statusOf = (id) => (builtInIds.has(id) ? "built-in" : systemoneIds.has(id) ? "system one" : customIds.has(id) ? "saved" : "new");
  const needle = search.trim().toLowerCase();
  const visible = fetched.filter((r) => !needle || r.id.toLowerCase().includes(needle) || String(r.name).toLowerCase().includes(needle));

  const toggle = (id) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const setMany = (rows, on) => setSelected((prev) => {
    const next = new Set(prev);
    for (const r of rows) { if (on) next.add(r.id); else next.delete(r.id); }
    return next;
  });

  // Chat: only models not saved yet. System One: also ticked models saved as chat, which
  // are converted (stored as systemone, chat row removed).
  // Media pages (kind != llm) always save as their own kind; only the chat page can pick.
  const saveType = kind === "llm" ? addAs : kind;
  const savedAs = kind !== "llm" ? customIds : saveType === "systemone" ? systemoneIds : customIds;
  const toAdd = fetched
    .filter((r) => selected.has(r.id) && !builtInIds.has(r.id) && !savedAs.has(r.id)
      && !(kind === "llm" && saveType === "llm" && systemoneIds.has(r.id)))
    .map((r) => ({ ...r, type: saveType, convertFromLlm: kind === "llm" && saveType === "systemone" && customIds.has(r.id) }));
  const toRemove = mode === "replace" ? [...customIds].filter((id) => !selected.has(id)) : [];
  const toHide = mode === "hide" ? [...hideableIds].filter((id) => !selected.has(id) && !disabledIds.has(id)) : [];
  const toShow = mode === "hide" ? [...hideableIds].filter((id) => selected.has(id) && disabledIds.has(id)) : [];
  const nothingToDo = toAdd.length === 0 && toRemove.length === 0 && toHide.length === 0 && toShow.length === 0;

  const handleApply = async () => {
    if (applying || nothingToDo) return;
    setApplying(true);
    setResult("");
    try {
      const summary = await onApply({ add: toAdd, removeCustom: toRemove, hide: toHide, show: toShow });
      setResult(summary || "Applied.");
      // Refresh statuses against the updated saved list.
      setSelected(new Set());
    } catch (err) {
      setError(err.message || "Failed to apply");
    } finally {
      setApplying(false);
    }
  };

  const newCount = fetched.filter((r) => statusOf(r.id) === "new").length;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={kind === "llm" ? "Fetch models from provider" : `Fetch ${kind} models from provider`} size="full">
      <div className="flex flex-col gap-3">
        {activeConnections.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="fetch-models-connection" className="text-xs text-text-muted">Connection</label>
            <select
              id="fetch-models-connection"
              value={connectionId}
              onChange={(e) => { setConnectionId(e.target.value); load(e.target.value); }}
              className="px-2 py-1 text-sm border border-border rounded-lg bg-background"
            >
              {activeConnections.map((c) => (
                <option key={c.id} value={c.id}>{c.name || c.email || c.displayName || c.id}</option>
              ))}
            </select>
          </div>
        )}

        {activeConnections.length === 0 && (
          <p className="text-sm text-text-muted">Add an active connection first.</p>
        )}
        {loading && <p className="text-sm text-text-muted">Fetching…</p>}
        {error && <p className="text-sm text-red-500">{error}</p>}
        {warning && <p className="text-xs text-amber-500">{warning}</p>}

        {fetched.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter models"
                className="flex-1 min-w-[180px] px-3 py-1.5 text-sm border border-border rounded-lg bg-background focus:outline-none focus:border-primary"
              />
              <Button size="sm" variant="secondary" onClick={() => setMany(visible.filter((r) => statusOf(r.id) === "new"), true)}>Select new</Button>
              <Button size="sm" variant="secondary" onClick={() => setMany(visible, true)}>{needle ? "Select all shown" : "Select all"}</Button>
              <Button size="sm" variant="secondary" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>Deselect all</Button>
            </div>
            <p className="text-xs text-text-muted">
              {fetched.length} fetched · {newCount} new · {selected.size} selected
            </p>

            <div className="max-h-[320px] overflow-y-auto rounded-lg border border-border divide-y divide-border">
              {visible.map((r) => {
                const status = statusOf(r.id);
                return (
                  <label key={r.id} className="flex items-center gap-3 px-3 py-1.5 text-sm cursor-pointer hover:bg-sidebar/50">
                    <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                    <span className="flex-1 min-w-0 truncate font-mono text-xs">{r.id}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${status === "new" ? "bg-green-500/15 text-green-600" : "bg-sidebar text-text-muted"}`}>
                      {status}
                    </span>
                  </label>
                );
              })}
              {visible.length === 0 && <p className="p-3 text-xs text-text-muted">No matches.</p>}
            </div>

            {kind === "llm" && <div className="flex items-center gap-2">
              <label htmlFor="fetch-models-add-as" className="text-xs text-text-muted">Add new models as</label>
              <select
                id="fetch-models-add-as"
                value={addAs}
                onChange={(e) => setAddAs(e.target.value)}
                className="px-2 py-1 text-sm border border-border rounded-lg bg-background"
              >
                <option value="llm">Chat / LLM</option>
                <option value="systemone">System One (router)</option>
              </select>
              {addAs === "systemone" && (
                <span className="text-xs text-text-muted">Ticked models saved as chat are converted. Manage them under Media → System One.</span>
              )}
            </div>}

            <fieldset className="flex flex-col gap-1.5">
              <legend className="text-xs text-text-muted mb-1">Apply as</legend>
              {APPLY_MODES.filter((m) => allowHide || m.value !== "hide").map((m) => (
                <label key={m.value} className="flex items-start gap-2 text-sm cursor-pointer">
                  <input type="radio" name="fetch-models-mode" className="mt-1" checked={mode === m.value} onChange={() => setMode(m.value)} />
                  <span>
                    <span className="font-medium">{m.label}</span>
                    <span className="block text-xs text-text-muted">{m.desc}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <p className="text-xs text-text-muted">
              Will add {toAdd.length}{saveType !== "llm" ? ` as ${saveType}` : ""}
              {mode === "replace" ? ` · delete ${toRemove.length} custom` : ""}
              {mode === "hide" ? ` · hide ${toHide.length} listed · show ${toShow.length}` : ""}
              {nothingToDo ? ` — ${IDLE_HINT[mode]}` : ""}
            </p>
          </>
        )}

        {result && <p className="text-sm text-green-600">{result}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" icon="refresh" onClick={() => load(connectionId)} disabled={loading || !connectionId}>Refetch</Button>
          <Button size="sm" icon="check" onClick={handleApply} disabled={applying || nothingToDo || fetched.length === 0}>
            {applying ? "Applying..." : "Apply"}
          </Button>
          <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
        </div>
      </div>
    </Modal>
  );
}

FetchModelsModal.propTypes = {
  isOpen: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  providerId: PropTypes.string.isRequired,
  providerStorageAlias: PropTypes.string.isRequired,
  kind: PropTypes.string,
  allowHide: PropTypes.bool,
  connections: PropTypes.arrayOf(PropTypes.object).isRequired,
  builtInIds: PropTypes.instanceOf(Set).isRequired,
  hideableIds: PropTypes.instanceOf(Set),
  customIds: PropTypes.instanceOf(Set).isRequired,
  systemoneIds: PropTypes.instanceOf(Set),
  disabledIds: PropTypes.instanceOf(Set),
  onApply: PropTypes.func.isRequired,
};
