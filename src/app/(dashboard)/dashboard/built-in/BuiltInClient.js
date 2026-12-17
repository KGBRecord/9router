"use client";

import { useState, useEffect } from "react";
import { Card, Toggle } from "@/shared/components";

const HUMANIZER_LEVELS = [
  { id: "lite", label: "Lite", desc: "Cut the 5 strongest tells and chatbot filler" },
  { id: "full", label: "Full", desc: "All pattern families: rhythm, inflation, formatting, residue" },
];

export default function BuiltInClient() {
  const [humanizerEnabled, setHumanizerEnabled] = useState(false);
  const [humanizerLevel, setHumanizerLevel] = useState("full");

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => {
        setHumanizerEnabled(!!data.humanizerEnabled);
        setHumanizerLevel(data.humanizerLevel || "full");
      })
      .catch((error) => console.log("Error loading settings:", error));
  }, []);

  const patchSetting = async (patch) => {
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    } catch (error) {
      console.log("Error updating setting:", error);
    }
  };

  const handleEnabled = (value) => {
    setHumanizerEnabled(value);
    patchSetting({ humanizerEnabled: value });
  };

  const handleLevel = (level) => {
    setHumanizerLevel(level);
    patchSetting({ humanizerLevel: level });
  };

  return (
    <div className="space-y-6 p-6">
      <Card id="humanizer">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-medium">
              Humanizer{" "}
              <a
                href="https://github.com/KGBRecord/humanizer"
                target="_blank"
                rel="noreferrer"
                className="text-sm font-normal text-primary underline hover:opacity-80"
              >
                (KGBRecord/humanizer)
              </a>
            </p>
            <p className="text-sm text-text-muted">
              System prompt that makes replies read like a person wrote them. Follows
              the language of your latest message (English or Vietnamese). Edits
              style only, not meaning; not an AI-detector bypass. Adds input tokens
              to every request.
            </p>
          </div>
          <div className="flex items-start justify-between gap-3 sm:shrink-0 sm:justify-end">
            {humanizerEnabled && (
              <div className="flex min-w-0 flex-col items-start gap-1 sm:items-end">
                <div className="flex flex-wrap items-center gap-1.5">
                  {HUMANIZER_LEVELS.map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      aria-pressed={humanizerLevel === lvl.id}
                      onClick={() => handleLevel(lvl.id)}
                      className={`min-h-11 px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
                        humanizerLevel === lvl.id
                          ? "bg-primary/10 text-primary border-primary/40"
                          : "bg-transparent border-border text-text-muted hover:bg-surface-2"
                      }`}
                      title={lvl.desc}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
                <p className="text-sm font-medium text-text-main sm:text-right">
                  {HUMANIZER_LEVELS.find((lvl) => lvl.id === humanizerLevel)?.desc}
                </p>
              </div>
            )}
            <div className="shrink-0 pt-1">
              <Toggle
              checked={humanizerEnabled}
              onChange={() => handleEnabled(!humanizerEnabled)}
              />
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
