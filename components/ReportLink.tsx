"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { reportItem, type ReportKind } from "@/lib/reports";
import { Icon, IconButton } from "@/components/PostActions";

// Report a paper or idea: a 🚩 square, then an optional reason and Send / Cancel squares.
export default function ReportLink({ kind, targetId, small }: { kind: ReportKind; targetId: string; small?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [step, setStep] = useState<"idle" | "asking" | "sending" | "sent">("idle");
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState(false);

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
        maxLength={500}
        placeholder="why? (optional)"
        autoFocus
        className="h-9 w-64 max-w-full border border-rule bg-transparent px-3 font-mono text-[12.5px] text-paper outline-none transition-colors placeholder:text-faint focus:border-accent"
      />
      <IconButton
        small={small}
        label={step === "sending" ? "Sending…" : "Send report"}
        disabled={step === "sending"}
        onClick={async () => {
          setStep("sending");
          setFailed(false);
          try {
            await reportItem(kind, targetId, reason);
            setStep("sent");
          } catch {
            setFailed(true);
            setStep("asking");
          }
        }}
      >
        <Icon.send />
      </IconButton>
      <IconButton small={small} label="Cancel" onClick={() => setStep("idle")}>
        <Icon.close />
      </IconButton>
      {failed && <span className="font-mono text-[12px] text-[#dc322f]">couldn&apos;t send. try again.</span>}
    </span>
  );
}
