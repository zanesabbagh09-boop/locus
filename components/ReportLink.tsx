"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { reportItem, type ReportKind } from "@/lib/reports";

const QUIET = "text-xs text-paper/55 underline underline-offset-4 transition-opacity hover:opacity-70 disabled:opacity-50";

export default function ReportLink({ kind, targetId }: { kind: ReportKind; targetId: string }) {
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
      <Link href="/sign-in" className={QUIET}>
        Sign in to report
      </Link>
    );
  }

  if (step === "sent") return <span className="text-xs text-paper/55">Reported. Thank you.</span>;

  if (step === "idle") {
    return (
      <button onClick={() => setStep("asking")} className={QUIET}>
        Report
      </button>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-4">
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        placeholder="Why? (optional)"
        className="w-64 border-b border-paper/40 bg-transparent py-1 text-xs text-paper outline-none placeholder:text-paper/40"
      />
      <button
        disabled={step === "sending"}
        className={QUIET}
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
        {step === "sending" ? "Sending…" : "Send report"}
      </button>
      <button onClick={() => setStep("idle")} className={QUIET}>
        Cancel
      </button>
      {failed && <span className="text-xs text-paper/70">Could not send. Please try again.</span>}
    </span>
  );
}