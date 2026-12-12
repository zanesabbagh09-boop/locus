"use client";

import { useSyncExternalStore } from "react";
import { downloadLine, getEngineStatus, subscribeEngineStatus, type EngineStatus } from "@/lib/compiler/engineStatus";

const IDLE: EngineStatus = { phase: "idle" };

// What the TeX engine is doing right now (lib/compiler/engineStatus.ts).
export function useEngineStatus(): EngineStatus {
  return useSyncExternalStore(subscribeEngineStatus, getEngineStatus, () => IDLE);
}

// The one line that says where the first PDF is: "downloading TeX 8.2 / 53.0 MB", "starting TeX",
// "typesetting". null when there's nothing to say (the engine is ready and nothing is compiling).
export function engineWords(status: EngineStatus, compiling: boolean): string | null {
  if (status.phase === "downloading") return `downloading TeX ${downloadLine(status)}`;
  if (status.phase === "starting") return "starting TeX";
  if (status.phase === "failed") return status.offline ? "couldn't download TeX: you're offline" : "couldn't download TeX";
  return compiling ? "typesetting" : null;
}

// The same line, and when the download failed, a way to try again.
export default function EngineLine({ compiling, onRetry, className = "" }: { compiling: boolean; onRetry: () => void; className?: string }) {
  const status = useEngineStatus();
  const words = engineWords(status, compiling);
  if (!words) return null;
  return (
    <span role="status" className={`tabular-nums ${status.phase === "failed" ? "text-error" : ""} ${className}`}>
      {words}
      {status.phase === "failed" && (
        <>
          {" "}
          <button type="button" onClick={onRetry} className="text-paper underline underline-offset-4 hover:text-accent">
            {"\\retry"}
          </button>
        </>
      )}
    </span>
  );
}
