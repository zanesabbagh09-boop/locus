"use client";

import { useEffect, useRef, useState } from "react";
import Meaning from "@/components/Meaning";
import Link from "next/link";
import { BUTTON, PRIMARY, SMALL } from "@/components/panelUi";
import { createClient } from "@/lib/supabase/client";
import { VERSION_NOTE_MAX } from "@/lib/publications/versions";
import {
  getPublicationForDocument,
  publishDocument,
  type SyncLine,
  unpublish,
  type Publication,
} from "@/lib/publications";
import { DEFAULT_METADATA, type TheoremDocument } from "@/lib/documents";
import { abstractIsStarters } from "@/lib/templates";
import { fieldColor } from "@/lib/fields";
import { referencedImages } from "@/lib/images/figure";
import { loadImage } from "@/lib/images/store";
import { captionFor, MAX_PHOTOS } from "@/lib/publications/photos";
import { Fields } from "@/components/Pick";
import { myPublicName } from "@/lib/profile/name";
import { setMyName } from "@/lib/profile/avatar";
import { HOOK_MAX, hooksOf, openingOf } from "@/lib/tex/opening";
import EngineLine from "@/components/EngineLine";
import Rose from "@/components/Rose";
import { copyText } from "@/components/calm/QuietActions";
import { say } from "@/lib/say";
import { coverFromSource } from "@/lib/cover/cover";
import { isPoster } from "@/lib/cover/poster";
import { whatWentWrong } from "@/lib/wrong";

type PublishBarProps = {
  getDocument: () => TheoremDocument; // the draft exactly as it is right now
  getPdf: () => Promise<Blob>; // the current, error-free preview PDF (throws if not ready)
  getSync?: () => SyncLine[] | null; // where each line of the source landed in that PDF (for \replay)
  broken?: boolean; // the paper has an error in it: nothing to publish until it's fixed
  // what a paper needs first, to fill in right here; a \title or \author written in the LaTeX wins, and isn't asked for
  front: { title: string; author: string; fields: string[]; setTitle: (v: string) => void; setAuthor: (v: string) => void; setFields: (v: string[]) => void };
  first: boolean; // no pdf yet: publishing waits for TeX to come down
  onClose: () => void;
};

// Opens under the editor's header when you press \publish: one line saying what will be published,
// one clear button, and what's missing first (a title, a field) if anything is.
// A paper that uses uploaded images publishes them as photos (Discover shows them under it); one of them can be
// ticked "feature this photo", to show large, like a print.

const TITLE_MAX = 500; // (the database's own limit: supabase/migrations/20261221000000_limits.sql)
const CLOSE = "px-1 text-muted transition-colors hover:text-paper";

export default function PublishBar({ getDocument, getPdf, getSync, broken = false, front, first, onClose }: PublishBarProps) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [publication, setPublication] = useState<Publication | null | undefined>(undefined); // undefined = loading
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean; about?: string } | null>(null); // about: the source it was said of; edited since, it goes
  const [confirmingUnpublish, setConfirmingUnpublish] = useState(false);
  const [note, setNote] = useState(""); // updating: one line on what changed, kept with the new version
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => void (closed.current = true);
  }, []);
  const [hook, setHook] = useState(""); // the line people meet it with
  const [featured, setFeatured] = useState<string | null>(null); // the image name ticked "feature this photo"
  const [thumbs, setThumbs] = useState<Record<string, string>>({}); // image name → a picture of it, to choose by

  // When the bar opens: are you signed in, and is this draft already published?
  useEffect(() => {
    (async () => {
      const { data } = await createClient().auth.getSession();
      setSignedIn(!!data.session);
      if (!data.session) return;
      const doc = getDocument();
      // a poster cover is what Discover shows large, unless the author ticks another photo
      const cover = coverFromSource(doc.source);
      if (cover && isPoster(cover.layout) && cover.page) setFeatured(cover.page);
      // the paper's photos, as pictures to choose from (each loads on its own; one that won't is just a name)
      for (const name of referencedImages(doc.source).slice(0, MAX_PHOTOS))
        loadImage(doc.id, name)
          .then((image) => setThumbs((t) => ({ ...t, [name]: image.url })))
          .catch(() => {});
      try {
        const found = (await getPublicationForDocument(doc.id)) ?? null;
        setPublication(found);
        setHook(found?.hook ?? "");
        // the account's name, on a paper still signed "Your Name"
        if (!found && (!doc.metadata.author.trim() || doc.metadata.author === DEFAULT_METADATA.author)) {
          const name = await myPublicName().catch(() => "");
          if (name) front.setAuthor(name);
        }
        // updating: the photo featured last time stays ticked
        setFeatured(found?.storedPhotos.find((photo) => photo.featured)?.path.split("/").pop() ?? null);
      } catch {
        setPublication(null);
        setMessage({ text: "Couldn't check whether this is published.", error: true });
      }
    })();
    // Only needed once, when the bar opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // (asked for as they are when it goes out: the PDF is waited for, and typing may go on meanwhile)
  const latest = useRef({ getDocument, getSync });
  useEffect(() => {
    latest.current = { getDocument, getSync };
  });
  const bar = useRef<HTMLDivElement>(null); // it takes the focus as it opens: what is next to do is said, and Tab goes on into it
  useEffect(() => bar.current?.focus({ preventScroll: true }), []);
  const answer = useRef<HTMLParagraphElement>(null);

  async function publish() {
    setBusy(true);
    setMessage(null);
    const isUpdate = !!publication;
    try {
      const pdf = await getPdf(); // waits for the preview to have the last edit in it; refuses if the paper has errors
      if (!isUpdate && closed.current) return; // (cancelled while it waited)
      const result = await publishDocument(latest.current.getDocument(), pdf, latest.current.getSync?.(), isUpdate ? note : "", featured, hook);
      // a new account is called what its first paper is signed with
      if (!isUpdate && !(await myPublicName().catch(() => "?"))) await setMyName(latest.current.getDocument().metadata.author.split(",")[0]).catch(() => {});
      setNote("");
      setPublication(result);
      setMessage({ text: isUpdate ? "updated: the public copy matches your draft now." : "published. it's on discover now.", about: latest.current.getDocument().source });
      say(isUpdate ? "updated" : "published", { label: "see it", href: `/p/${result.slug}` });
    } catch (err) {
      setMessage({ text: whatWentWrong(err, "Publishing failed."), error: true, about: latest.current.getDocument().source });
    } finally {
      setBusy(false);
      requestAnimationFrame(() => answer.current?.focus()); // (the button that was pressed has gone or changed)
    }
  }

  async function remove() {
    if (!publication) return;
    setBusy(true);
    setMessage(null);
    try {
      await unpublish(publication);
      setPublication(null);
      setConfirmingUnpublish(false);
      setMessage({ text: "unpublished. your draft is unchanged." });
    } catch (err) {
      setMessage({ text: whatWentWrong(err, "Couldn't unpublish."), error: true });
    } finally {
      setBusy(false);
    }
  }

  const doc = getDocument();
  const title = doc.metadata.title.trim();
  const author = doc.metadata.author.trim();
  const field = doc.metadata.field;
  // What publishing needs first (it would refuse anyway): said plainly, with where to fix it. The starter's own
  // "Untitled Article" and "Your Name" count as missing: a paper isn't published under the placeholders.
  const missing =
    !title || title === DEFAULT_METADATA.title
      ? "a title"
      : !author || author === DEFAULT_METADATA.author
        ? "your name"
        : !field
          ? "a field"
          : title.length > TITLE_MAX
            ? `a shorter title (it's ${title.length} characters, and ${TITLE_MAX} fit)`
            : abstractIsStarters(doc.metadata)
              ? "an abstract of your own, or none: this one is the starter's (\\abstract, in the project panel)"
              : broken
              ? "fix the error in the paper"
              : null;
  // The paper's photos, to feature one of them.
  const photoNames = signedIn ? referencedImages(doc.source).slice(0, MAX_PHOTOS) : [];
  const photos = photoNames.length > 0 && publication !== undefined && (
    <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 pt-0.5">
      <span className="text-muted">
        % {photoNames.length === 1 ? "its photo shows" : `its ${photoNames.length} photos show`} under it on \discover.
      </span>
      {photoNames.map((name) => {
        const caption = captionFor(doc.source, name);
        return (
          <label key={name} className="flex cursor-pointer items-center gap-2.5 border border-rule py-1 pl-1 pr-3 transition-colors hover:border-rule-strong has-[:checked]:border-accent">
            {thumbs[name] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbs[name]} alt={caption || name} className="h-9 w-12 bg-ink object-cover" />
            ) : (
              <span aria-hidden="true" className="h-9 w-12 bg-ink" />
            )}
            <input type="checkbox" checked={featured === name} onChange={(e) => setFeatured(e.target.checked ? name : null)} className="accent-[var(--color-accent)]" />
            <span className={featured === name ? "text-accent" : "text-soft"}>feature this photo</span>
          </label>
        );
      })}
    </div>
  );
  // Filled in here, not hunted for in the project panel.
  const box = "mt-1 h-11 w-full border border-rule-strong bg-ink px-3 font-sans text-[17px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent";
  const mine = (v: string, starter: string) => (v === starter ? "" : v);
  const lines = hooksOf(openingOf(doc.source, abstractIsStarters(doc.metadata) ? "" : doc.metadata.abstract));
  const ask = signedIn && publication !== undefined && (
    <div className="grid w-full gap-x-5 gap-y-4 py-2 font-sans text-[15px] text-soft md:grid-cols-3">
      {!publication && (
        <>
          {title === front.title.trim() && (
            <label>
              title
              <input value={mine(front.title, DEFAULT_METADATA.title)} maxLength={TITLE_MAX} onChange={(e) => front.setTitle(e.target.value)} className={box} />
            </label>
          )}
          {author === front.author.trim() && (
            <label>
              your name
              <input value={mine(front.author, DEFAULT_METADATA.author)} autoComplete="name" onChange={(e) => front.setAuthor(e.target.value)} className={box} />
            </label>
          )}
          <div>
            field
            <div className="mt-1 [&_button]:min-h-11 [&_button]:text-[17px]">
              <Fields value={front.fields} onChange={front.setFields} />
            </div>
          </div>
        </>
      )}
      <div className="md:col-span-3">
        <label>
          the line that makes people open it, if you want one
          <input value={hook} maxLength={HOOK_MAX} onChange={(e) => setHook(e.target.value)} className={box} />
        </label>
        {lines.some((l) => l !== hook) && (
          <div className="mt-1 flex flex-col items-start">
            {lines.filter((l) => l !== hook).map((l) => (
              <button key={l} type="button" onClick={() => setHook(l)} className="min-h-10 py-1 text-left text-[16px] leading-snug text-paper underline decoration-rule-strong decoration-2 underline-offset-4 hover:decoration-current pointer-coarse:min-h-11">
                {l}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
  const close = (
    <button type="button" onClick={onClose} className={CLOSE} aria-label="Close" title="Close">
      ✕
    </button>
  );

  return (
    <div ref={bar} role="region" aria-label="Publish" tabIndex={-1} className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-rule bg-panel outline-none px-6 py-2.5 font-mono text-[14px]">
      <span className="text-muted">
        {"\\publish"} <Meaning of="publish" className="ml-1" />
      </span>

      {signedIn === false ? (
        <>
          <span className="text-soft">publishing needs an account. your draft comes with you.</span>
          <span className="ml-auto flex items-center gap-4">
            <Link href={`/sign-in?next=${encodeURIComponent(`/documents/${doc.id}?publish=1`)}`} className={PRIMARY}>
              sign in to publish
            </Link>
            {close}
          </span>
        </>
      ) : publication === undefined ? (
        <>
          <span className="text-muted"><Rose label={null} /> % checking…</span>
          <span className="ml-auto">{close}</span>
        </>
      ) : publication ? (
        <>
          <span className="flex min-w-0 items-center gap-2 text-soft">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-paper" />
            published at
            <Link href={`/p/${publication.slug}`} target="_blank" className="truncate text-paper underline-offset-4 hover:underline">
              /p/{publication.slug}
            </Link>
          </span>
          <span className="ml-auto flex flex-wrap items-center gap-4">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, VERSION_NOTE_MAX))}
              onKeyDown={(e) => e.key === "Enter" && !busy && publish()}
              placeholder="what changed? (one line, optional)"
              aria-label="What changed in this version"
              title="Kept with the new version: readers see it in the paper's history"
              className="w-[270px] max-w-full border border-rule bg-transparent px-2.5 py-1.5 text-[14px] text-paper outline-none transition-colors placeholder:text-muted focus:border-accent"
            />
            <button type="button" onClick={() => void copyText(`${window.location.origin}/p/${publication.slug}`, "link")} className={BUTTON}>
              copy link
            </button>
            <button type="button" onClick={publish} disabled={busy} className={PRIMARY} title="Replace the public copy with your draft as it is now">
              {busy ? <><Rose label={null} /> updating</> : "update publication"}
            </button>
            {confirmingUnpublish ? (
              <>
                <button type="button" onClick={remove} disabled={busy} className={`${SMALL} !text-error`}>
                  unpublish for good
                </button>
                <button type="button" onClick={() => setConfirmingUnpublish(false)} className={SMALL}>
                  keep it
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmingUnpublish(true)} className={SMALL}>
                unpublish
              </button>
            )}
            {close}
          </span>
        </>
      ) : (
        <>
          <span className="min-w-0 truncate text-soft">
            “<span className="text-paper">{title || "Untitled"}</span>”, {doc.metadata.author.trim() || "Anonymous"}
            {field && (
              <>
                {", "}
                <span style={{ color: fieldColor(field) }}>{field.toLowerCase()}</span>
              </>
            )}
          </span>
          <span className="ml-auto flex items-center gap-4">
            {missing && <span id="publish-next" role="status" className="text-muted">next: {missing}</span>}
            <button type="button" onClick={() => missing === null && publish()} disabled={busy} aria-disabled={missing !== null} aria-describedby={missing ? "publish-next" : undefined} className={`${PRIMARY} aria-disabled:cursor-default aria-disabled:opacity-40`}>
              {busy ? <><Rose label={null} /> publishing</> : "publish now"}
            </button>
            <button type="button" onClick={onClose} className={SMALL}>
              cancel
            </button>
          </span>
        </>
      )}

      {ask}
      {busy && first && (
        <p role="status" className="w-full pb-1 font-sans text-[16px] text-paper">
          getting TeX first, only this once. keep this page open and it publishes by itself. <EngineLine compiling onRetry={() => {}} rose={false} className="text-soft" />
        </p>
      )}
      {photos}

      {message && (message.about === undefined || message.about === getDocument().source) && (
        <p ref={answer} tabIndex={-1} role={message.error ? "alert" : "status"} className={`w-full outline-none ${message.error ? "text-error" : "text-soft"}`}>
          {/* the end-of-proof mark: it's done */}
          {!message.error && /^(published|updated)/.test(message.text) && <span className="locus-pop mr-2.5 inline-block text-[22px] leading-none text-accent">∎</span>}
          {message.text}
        </p>
      )}
    </div>
  );
}
