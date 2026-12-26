"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { reportItem, type ReportKind } from "@/lib/reports";
import { useMenu } from "@/lib/keyboard";
import { say } from "@/lib/say";
import { limitMessage } from "@/lib/rateLimit";
import Rose from "@/components/Rose";

// The ⋯ at the top right of a paper or an idea: what you'd rarely do to a post. Report it (someone else's), or
// edit or delete it (your own idea). Opens a small list under the ⋯; Escape or a click elsewhere puts it away.
// Renders nothing when there's nothing in it.
export default function PostMenu({
  report,
  signedIn,
  onEdit,
  onDelete,
  className = "",
  calm = false,
  extra,
}: {
  calm?: boolean; // the calmer pages: "more" as a grey word's worth of dots, its rows in the text font
  extra?: (close: () => void) => ReactNode; // rows of its own, before these
  report?: { kind: ReportKind; targetId: string }; // someone else's post
  signedIn: boolean;
  onEdit?: () => void; // your own idea: change its words
  onDelete?: () => Promise<void> | void; // your own idea
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"menu" | "asking" | "sending" | "sent" | "deleting">("menu");
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState<string | false>(false); // (a rate limit's message, or just "failed")
  const box = useRef<HTMLDivElement>(null);

  useMenu(box, open, close);

  if (!report && !onDelete && !extra) return null;

  function close() {
    setOpen(false);
    setStep((s) => (s === "sent" ? s : "menu"));
    setFailed(false);
  }

  const ITEM = calm ? "flex min-h-11 w-full items-center px-4 py-2 text-left text-[15px] text-soft transition-colors hover:bg-panel hover:text-paper focus-visible:bg-panel focus-visible:text-paper" : "flex min-h-10 w-full items-center px-3 py-2 text-left font-mono text-[12.5px] lowercase text-soft transition-colors hover:bg-panel hover:text-paper focus-visible:bg-panel focus-visible:text-paper";

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        type="button"
        aria-label="more"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        className={calm ? "calm-act px-1" : "flex h-11 w-11 items-center justify-center font-mono text-[17px] leading-none text-muted transition-colors hover:text-paper focus-visible:text-paper sm:h-10 sm:w-10"}
      >
        {calm ? "more" : "⋯"}
      </button>
      {open && (
        <div role={step === "menu" ? "menu" : undefined} data-menu="" className={`absolute top-full z-30 mt-1 min-w-[180px] border border-rule-strong bg-ink py-1 ${calm ? "calm-menu right-0 w-[15rem] sm:left-0 sm:right-auto" : "right-0"}`}>
          {step === "menu" && extra?.(close)}
          {report && step === "sent" && <p className="px-3 py-2 font-mono text-[12.5px] text-soft">reported. thank you.</p>}
          {report && step === "menu" &&
            (signedIn ? (
              <button type="button" role="menuitem" className={ITEM} onClick={() => setStep("asking")}>
                report
              </button>
            ) : (
              <Link role="menuitem" href="/sign-in" className={ITEM}>
                sign in to report
              </Link>
            ))}
          {report && (step === "asking" || step === "sending") && (
            <form
              className="flex w-[260px] flex-col gap-2 px-3 py-2"
              onSubmit={async (e) => {
                e.preventDefault();
                setStep("sending");
                setFailed(false);
                try {
                  await reportItem(report.kind, report.targetId, reason);
                  setStep("sent");
                  say("reported. thank you");
                  setOpen(false);
                } catch (e) {
                  setFailed(limitMessage(e) ?? "couldn't send. try again.");
                  setStep("asking");
                }
              }}
            >
              <label className="font-mono text-[12px] text-muted" htmlFor={`why-${report.targetId}`}>
                report: why? (optional)
              </label>
              <input
                id={`why-${report.targetId}`}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                autoFocus
                className="h-9 w-full border border-rule bg-transparent px-2.5 font-mono text-[12.5px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
              />
              <span className="flex gap-3 font-mono text-[12.5px]">
                <button type="submit" disabled={step === "sending"} className="text-accent underline-offset-4 hover:underline disabled:opacity-60">
                  {step === "sending" ? <><Rose label={null} /> sending</> : "send"}
                </button>
                <button type="button" onClick={() => setStep("menu")} className="text-muted hover:text-paper">
                  cancel
                </button>
              </span>
              {failed && <span className="font-mono text-[12px] text-error">{failed}</span>}
            </form>
          )}
          {onEdit && step === "menu" && (
            <button type="button" role="menuitem" className={ITEM} onClick={() => (close(), onEdit())}>
              edit
            </button>
          )}
          {onDelete && step === "menu" && (
            <button type="button" role="menuitem" className={ITEM} onClick={() => setStep("deleting")}>
              delete
            </button>
          )}
          {onDelete && step === "deleting" && (
            <div className="px-3 py-2 font-mono text-[12.5px]">
              <p className="text-soft">delete it for good?</p>
              <span className="mt-1.5 flex gap-3">
                <button type="button" onClick={async () => (await onDelete(), close())} className="text-error underline-offset-4 hover:underline">
                  delete
                </button>
                <button type="button" onClick={() => setStep("menu")} className="text-muted hover:text-paper">
                  keep it
                </button>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
