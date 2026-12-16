"use client";

import { useEffect, useMemo, useState } from "react";
import { getModelsByProviderId, getModelKind } from "@/shared/constants/models";
import { getProviderAlias } from "@/shared/constants/providers";
import { disabledIdsForKind } from "@/shared/utils/disabledModelKey";

/**
 * Models of one kind for a provider, matching the Models card: registry models plus
 * saved custom models (added or fetched), minus anything hidden. Refreshes when the card
 * emits "customModelChanged", so the Example dropdown never drifts from the list above it.
 */
export function useKindModels(providerId, kind, { aliasOverride } = {}) {
  const alias = aliasOverride || getProviderAlias(providerId);
  const [custom, setCustom] = useState([]);
  const [disabledKeys, setDisabledKeys] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch("/api/models/custom", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { models: [] }))
        .then((d) => { if (!cancelled) setCustom(d.models || []); })
        .catch(() => {});
      fetch(`/api/models/disabled?providerAlias=${encodeURIComponent(alias)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { ids: [] }))
        .then((d) => { if (!cancelled) setDisabledKeys(d.ids || []); })
        .catch(() => {});
    };
    load();
    window.addEventListener("customModelChanged", load);
    return () => { cancelled = true; window.removeEventListener("customModelChanged", load); };
  }, [alias]);

  return useMemo(() => {
    const disabled = new Set(disabledIdsForKind(disabledKeys, kind));
    const builtIn = getModelsByProviderId(providerId).filter((m) => getModelKind(m) === kind);
    const seen = new Set(builtIn.map((m) => m.id));
    const extra = custom
      .filter((m) => m.providerAlias === alias && getModelKind(m, "llm") === kind && !seen.has(m.id))
      .map((m) => ({ id: m.id, name: m.name || m.id, isCustom: true }));
    return [...builtIn, ...extra].filter((m) => !disabled.has(m.id));
  }, [providerId, kind, alias, custom, disabledKeys]);
}

/** Keep a picked id only while it is still in the list; otherwise fall back to the first model. */
export const resolveSelectedModel = (models, picked) => (
  models.some((m) => m.id === picked) ? picked : (models[0]?.id ?? picked)
);
