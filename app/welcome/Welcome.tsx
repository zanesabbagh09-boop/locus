"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Rose from "@/components/Rose";
import Writers from "@/components/Writers";
import { safeNext } from "@/lib/auth/next";
import { engineShouldWait, warmEngine } from "@/lib/compiler";
import { documentStore } from "@/lib/documents";
import { fieldMark, FIELDS } from "@/lib/fields";
import { setMyName } from "@/lib/profile/avatar";
import { myPublicName } from "@/lib/profile/name";
import { say } from "@/lib/say";
import { pickFeedFields } from "@/lib/settings";
import { createClient } from "@/lib/supabase/client";
import { documentFromTemplate, TEMPLATES, type Template } from "@/lib/templates";
import { whatWentWrong } from "@/lib/wrong";

// A new account's first minute, a screen each: the fields you read (and your name, if you signed in without one), a few
// people to follow, a first paper that's already written. Every screen can be left, for good, to wherever you were going
// (?next=). The step is in the address, so the browser's back goes back a step.
const STEPS = 3;
const WELCOMED = "locus-welcomed"; // the account that has seen it in this browser
const FIRST: { id: string; name: string }[] = [
  { id: "note", name: "a short note" },
  { id: "proof", name: "a proof" },
  { id: "graph-essay", name: "an essay with a graph" },
];

export default function Welcome() {
  const router = useRouter();
  const params = useSearchParams();
  const step = Math.min(STEPS, Math.max(1, Number(params.get("step")) || 1));
  const next = safeNext(params.get("next"));
  const [me, setMe] = useState<string | null>(null);
  const [fields, setFields] = useState<string[]>([]);
  const [named, setNamed] = useState(true); // whether they have a name already (then it isn't asked)
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const head = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        const id = data.session?.user.id ?? null;
        if (!id) return router.replace("/sign-in");
        // (seen before in this browser, by this account: on to where they were going. Coming back to it on purpose has no
        // ?next=, and a step back into it has a step: both are let in)
        try {
          const at = new URLSearchParams(window.location.search);
          if (localStorage.getItem(WELCOMED) === id && at.has("next") && !at.has("step")) return router.replace(safeNext(at.get("next")));
        } catch {}
        setMe(id);
        myPublicName()
          .then((n) => setNamed(!!n))
          .catch(() => {});
      });
  }, [router]);

  // (somebody still here at the second screen is likely to write: TeX is on its way before they pick what)
  useEffect(() => {
    if (step >= 2 && !engineShouldWait()) warmEngine().catch(() => {});
  }, [step]);

  const seen = () => {
    try {
      if (me) localStorage.setItem(WELCOMED, me);
    } catch {}
  };
  function go(to: number) {
    seen();
    const at = new URLSearchParams(params);
    at.set("step", String(to));
    window.history.pushState(null, "", `/welcome?${at}`);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => head.current?.focus({ preventScroll: true })); // (a new screen: say its name)
  }

  async function keepFields() {
    if (busy) return;
    setBusy("next");
    setError("");
    try {
      if (!named && name.trim()) {
        await setMyName(name);
        setNamed(true);
      }
      if (fields.length) await pickFeedFields(fields);
      go(2);
    } catch (e) {
      setError(whatWentWrong(e, "That didn't save. Try again."));
    }
    setBusy(null);
  }

  async function start(t: Template) {
    if (busy) return;
    setBusy(t.id);
    try {
      const doc = documentFromTemplate(t, (await myPublicName().catch(() => "")) || undefined);
      if (fields.length === 1) doc.metadata = { ...doc.metadata, field: fields[0] }; // (one field read: most likely the one they write in)
      await documentStore.save(doc);
      router.push(`/documents/${doc.id}`);
    } catch (e) {
      say(whatWentWrong(e, "that didn't open. try again"), undefined, true);
      setBusy(null);
    }
  }

  const title = ["what do you read?", "follow someone.", "write something."][step - 1];
  return (
    <section className="locus-wrap pb-[72px] pt-8 lg:pb-[136px] lg:pt-12">
      <div className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-2" role="img" aria-label={`Step ${step} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={`h-[9px] w-[9px] rounded-full border border-paper ${i < step ? "bg-paper" : ""}`} />
          ))}
        </p>
        <Link href={next} onClick={seen} className="locus-control">
          skip
        </Link>
      </div>
      <h1 ref={head} tabIndex={-1} className="locus-head mt-10 outline-none">
        {title}
      </h1>

      {step === 1 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void keepFields();
          }}
        >
          <div role="group" aria-label="The fields you read" className="mt-10 grid border-b border-rule sm:grid-cols-2 sm:gap-x-10">
            {FIELDS.map((f) => {
              const on = fields.includes(f);
              return (
                <button key={f} type="button" aria-pressed={on} onClick={() => setFields(on ? fields.filter((x) => x !== f) : [...fields, f])} className={`flex min-h-16 items-center gap-4 border-t border-rule text-left text-[clamp(22px,1rem+1vw,30px)] font-bold tracking-[-0.02em] transition-colors hover:text-paper ${on ? "text-paper" : "text-muted"}`}>
                  <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border" style={{ borderColor: fieldMark(f), background: on ? fieldMark(f) : "transparent" }} />
                  {f.toLowerCase()}
                </button>
              );
            })}
          </div>
          {!named && (
            <label className="mt-10 block">
              <span className="locus-meta block text-muted">% the name people will see</span>
              <input value={name} maxLength={60} autoComplete="name" onChange={(e) => setName(e.target.value)} className="mt-2 h-12 w-full max-w-md border border-rule bg-transparent px-4 text-[18px] text-paper outline-none transition-colors focus:border-accent" />
            </label>
          )}
          {error && (
            <p role="alert" className="locus-meta mt-4 text-error">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy !== null} className="locus-control locus-primary mt-10 min-w-28 justify-center">
            {busy ? <Rose label={null} /> : "next"}
          </button>
        </form>
      )}

      {step === 2 && (
        <>
          {me && <Writers me={me} fields={fields} className="mt-10 max-w-3xl" />}
          <button type="button" onClick={() => go(3)} className="locus-control locus-primary mt-10 min-w-28 justify-center">
            next
          </button>
        </>
      )}

      {step === 3 && (
        <>
          <ul className="mt-10 border-b border-rule">
            {FIRST.map(({ id, name: called }) => {
              const t = TEMPLATES.find((x) => x.id === id)!;
              return (
                <li key={id} className="border-t border-rule">
                  <button type="button" onClick={() => start(t)} disabled={busy !== null} className="locus-link-row flex w-full items-center gap-6 py-5 text-left sm:gap-10">
                    {/* its first page, as it's really typeset */}
                    {/* eslint-disable-next-line @next/next/no-img-element -- a small picture of a page, already the right size */}
                    <img src={`/templates/${id}.png`} alt="" width={680} height={880} className="aspect-[17/13] w-28 shrink-0 bg-white object-cover object-top shadow-[0_0_0_1px_var(--color-rule)] sm:w-56" />
                    <span className="locus-title min-w-0">{called}</span>
                    {busy === id && <Rose label="opening" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-6">
            <Link href="/create" className="locus-link locus-meta">
              or a blank page
            </Link>
          </p>
        </>
      )}
    </section>
  );
}
