// A draft open in the editor, and the saving of it.
//
// Where it lives is settled when it's opened (an account's, or this browser's) and never changes while it's open. An
// account's draft is saved only while that account is the one signed in: sign out in another tab and it stops, rather
// than slipping into this browser for whoever uses it next. A save says which copy it started from, so a tab left
// behind can't write over a newer one. With no connection it keeps trying until the draft is saved.
import { createClient } from "@/lib/supabase/client";
import { indexedDbStore } from "./indexedDbStore";
import { supabaseStore, toRow } from "./supabaseStore";
import type { TheoremDocument } from "./types";

export type SaveState =
  | { is: "saved" | "saving" }
  | { is: "offline" } // no connection: it tries again by itself
  | { is: "signed-out" } // the account it belongs to isn't the one signed in here any more
  | { is: "conflict" } // a newer copy was saved somewhere else
  | { is: "failed"; why: string };

type Home = { account: string } | "browser"; // the account's id, or this browser
const WAIT = 600; // after the last change
const RETRY = [2000, 4000, 8000, 15_000];

class SignedOut extends Error {}
class Conflict extends Error {}
const noConnection = (e: unknown) => (typeof navigator !== "undefined" && !navigator.onLine) || /failed to fetch|networkerror|load failed|network request failed/i.test(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? ""));

async function whoIsHere(): Promise<string | null> {
  const { data } = await createClient().auth.getSession(); // (kept in the browser: no network call)
  return data.session?.user.id ?? null;
}
// When the stored copy was last saved, as the store writes it. undefined: there's no copy.
async function stampOf(home: Home, id: string): Promise<string | undefined> {
  if (home === "browser") return (await indexedDbStore.get(id))?.updatedAt.toString();
  const { data, error } = await createClient().from("documents").select("updated_at").eq("id", id).maybeSingle();
  if (error) throw error;
  return data?.updated_at as string | undefined;
}

export class DraftSaver {
  private waiting: TheoremDocument | null = null; // the newest copy not stored yet
  private timer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;
  private tries = 0;
  private sent = new Set<number>(); // the copies this tab has sent, by when they were made
  private halted = false; // a newer copy exists: nothing is saved until the writer chooses
  onState: (s: SaveState) => void = () => {};

  constructor(
    private home: Home,
    readonly id: string,
    private stamp: string | undefined, // the copy this tab started from (or last saved)
  ) {}

  get unsaved() {
    return this.waiting !== null || this.busy;
  }
  change(doc: TheoremDocument) {
    this.waiting = doc;
    if (this.halted) return;
    this.onState({ is: "saving" });
    this.later(WAIT);
  }
  // Now, not in a moment: leaving the page, the connection coming back, the tab being looked at again.
  flush = () => {
    if (this.waiting && !this.halted) void this.save();
  };
  private later(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.flush, ms);
  }

  // Has somebody (another tab, another device) saved a newer copy since this one was read? Only asked while there's
  // nothing unsaved here, to bring this tab up to date before it's typed in.
  async isBehind(): Promise<boolean> {
    if (this.unsaved || (this.home !== "browser" && (await whoIsHere()) !== this.home.account)) return false;
    const now = await stampOf(this.home, this.id);
    return !this.unsaved && now !== undefined && now !== this.stamp && !this.sent.has(Date.parse(now));
  }
  // "keep this one": what's here goes over the newer copy.
  async keepMine() {
    this.stamp = await stampOf(this.home, this.id).catch(() => this.stamp); // (couldn't ask: the save finds out again)
    this.halted = false;
    this.onState({ is: "saving" });
    this.flush();
  }

  // "open the newer one": what's here is let go.
  drop() {
    clearTimeout(this.timer);
    this.waiting = null;
    this.halted = false;
  }

  private async save() {
    if (this.busy) return; // (it looks again when it's done)
    const doc = this.waiting;
    if (!doc) return;
    clearTimeout(this.timer);
    this.busy = true;
    this.waiting = null;
    try {
      this.stamp = await this.write(doc);
      this.tries = 0;
      if (!this.waiting) this.onState({ is: "saved" });
    } catch (e) {
      this.waiting ??= doc; // still to be saved (unless something newer is)
      if (e instanceof Conflict) {
        this.halted = true;
        this.onState({ is: "conflict" });
      } else {
        this.onState(noConnection(e) ? { is: "offline" } : e instanceof SignedOut ? { is: "signed-out" } : { is: "failed", why: (e as { message?: string })?.message || "it couldn't be saved" });
        this.later(RETRY[Math.min(this.tries++, RETRY.length - 1)]);
      }
    } finally {
      this.busy = false;
      if (this.waiting && !this.halted && this.tries === 0) this.later(WAIT);
    }
  }

  // Stores a copy; answers its new stamp.
  private async write(doc: TheoremDocument): Promise<string> {
    if (this.home === "browser") {
      const there = await stampOf(this.home, this.id);
      if (there !== undefined && this.stamp !== undefined && there !== this.stamp) throw new Conflict();
      await indexedDbStore.save(doc);
      return doc.updatedAt.toString();
    }
    if ((await whoIsHere()) !== this.home.account) throw new SignedOut();
    const table = () => createClient().from("documents");
    // only over the copy this one started from
    if (this.stamp !== undefined) {
      this.sent.add(doc.updatedAt);
      const { data, error } = await table().update(toRow(doc)).eq("id", this.id).eq("updated_at", this.stamp).select("updated_at");
      if (error) throw error;
      if (data?.length) return data[0].updated_at as string;
      const there = await stampOf(this.home, this.id);
      if (there !== undefined && there !== this.stamp && this.sent.has(Date.parse(there))) {
        // an earlier save of this tab's own: it arrived, and only its answer was lost. Go on from there.
        this.stamp = there;
        return this.write(doc);
      }
      if (there !== undefined) throw new Conflict();
    }
    const { data, error } = await table().upsert(toRow(doc)).select("updated_at").single(); // it isn't there (any more)
    if (error) throw error;
    return data.updated_at as string;
  }
}

export async function openDraft(id: string): Promise<{ doc: TheoremDocument; saver: DraftSaver } | undefined> {
  const account = await whoIsHere();
  const home: Home = account ? { account } : "browser";
  const stamp = await stampOf(home, id); // (before the draft itself: if it changes in between, that's noticed, not missed)
  const doc = await (home === "browser" ? indexedDbStore : supabaseStore).get(id);
  return doc && { doc, saver: new DraftSaver(home, id, stamp) };
}
