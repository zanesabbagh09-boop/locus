"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { reportItem, type ReportKind } from "@/lib/reports";
import { Icon, IconButton } from "@/components/PostActions";
import { say } from "@/lib/say";
import { limitMessage } from "@/lib/rateLimit";
import Rose from "@/components/Rose";

// Report a comment, a margin note or a referee report (`paperId`: the paper those two are on): a 🚩 square, then an optional reason and Send / Cancel squares.
export default function ReportLink({ kind, targetId, paperId, small }: { kind: ReportKind; targetId: string; paperId?: string; small?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [step, setStep] = useState<"idle" | "asking" | "sending" | "sent">("idle");
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState<string | false>(false); // (a rate limit's message, or just "failed")

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setSignedIn(!!data.session));
  }, []);

  if (signedIn === null) return null;

  if (!signedIn) {
    return (
      <IconButton small={small} label="Sign in to report" href="/sign-in">
        <Icon.flag />
      </IconButton>
    );
  }

  const send = async () => {
    if (step === "sending") return;
    setStep("sending");
    setFailed(false);
    try {
      await reportItem(kind, targetId, reason, paperId);
      setStep("sent");
      say("reported. thank you");
    } catch (e) {
      setFailed(limitMessage(e) ?? "couldn't send. try again.");
      setStep("asking");
    }
  };

  if (step === "sent") return <span className="font-mono text-[12px] text-soft">reported. thank you.</span>;

  if (step === "idle") {
    return (
      <IconButton small={small} label="Report" onClick={() => setStep("asking")}>
        <Icon.flag />
      </IconButton>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-3">
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && (e.preventDefault(), send())}
        aria-label="Why? (optional)"
        maxLength={500}
        placeholder="why? (optional)"
        autoFocus
        className="h-9 w-64 max-w-full border border-rule bg-transparent px-3 font-mono text-[12.5px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
      />
      <IconButton
        small={small}
        label={step === "sending" ? "Sending…" : "Send report"}
        disabled={step === "sending"}
        onClick={send}
      >
        {step === "sending" ? <Rose label={null} /> : <Icon.send />}
      </IconButton>
      <IconButton small={small} label="Cancel" onClick={() => setStep("idle")}>
        <Icon.close />
      </IconButton>
      {failed && <span className="font-mono text-[12px] text-error">{failed}</span>}
    </span>
  );
}
