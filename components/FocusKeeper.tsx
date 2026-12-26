"use client";

import { useEffect } from "react";
import { FOCUSABLE } from "@/lib/keyboard";

// When what you're on with the keyboard goes away (a row removed, a button swapped for two, a box that closed), the
// browser drops the focus to the top of the page. This puts it on what took its place, or on what's nearest.
const EVERY = 180; // ms between looks, and only while the keyboard is in use

const first = (el: Element | undefined, last = false): HTMLElement | null => {
  if (!el?.checkVisibility()) return null;
  if (el.matches(`${FOCUSABLE}, [data-post-key]`)) return el as HTMLElement;
  const inside = [...el.querySelectorAll<HTMLElement>(`${FOCUSABLE}, [data-post-key]`)].filter((x) => x.checkVisibility());
  return (last ? inside.at(-1) : inside[0]) ?? null;
};

export default function FocusKeeper() {
  useEffect(() => {
    let timer = 0;
    let last: HTMLElement | null = null;
    let where = "";
    let trail: { parent: Element; at: number }[] = []; // from what had the focus up to the page: whose child, which one
    const look = () => {
      const now = document.activeElement;
      if (!last || (now && now !== document.body) || (last.isConnected && last.checkVisibility())) return;
      const [lost, from] = [trail, where];
      last = null;
      if (window.location.pathname !== from) return; // another page: it starts at its top
      for (const { parent, at } of lost) {
        if (!parent.isConnected || parent.matches("body, html, main")) continue;
        const to = first(parent.children[at]) ?? first(parent.children[at - 1], true) ?? first(parent);
        if (to) return to.focus({ preventScroll: true });
      }
    };
    const key = () => {
      if (!timer) timer = window.setInterval(look, EVERY);
    };
    const pointer = () => {
      window.clearInterval(timer);
      timer = 0;
    };
    const took = (e: FocusEvent) => {
      last = e.target as HTMLElement;
      where = window.location.pathname;
      trail = [];
      for (let el: Element | null = last; el?.parentElement; el = el.parentElement) trail.push({ parent: el.parentElement, at: [...el.parentElement.children].indexOf(el) });
    };
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("focusin", took);
    return () => {
      pointer();
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("focusin", took);
    };
  }, []);

  // What was reached with a click is marked (data-clicked), and has no focus ring: globals.css. The mark goes when the
  // focus moves on, or when the keyboard is used on it.
  useEffect(() => {
    let byPointer = false;
    let marked: Element | null = null;
    const unmark = () => {
      marked?.removeAttribute("data-clicked");
      marked = null;
    };
    const mark = (el: Element | null) => {
      unmark();
      if (!el || el === document.body) return;
      el.setAttribute("data-clicked", "");
      marked = el;
    };
    const pointer = () => {
      byPointer = true;
    };
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(Shift|Meta|Control|Alt|CapsLock)$/.test(e.key)) return; // (not a way round the page)
      byPointer = false;
      if (e.key === "Enter" || e.key === " ") unmark(); // (arrows only scroll, unless they move the focus, which unmarks it too)
    };
    const took = (e: FocusEvent) => (byPointer ? mark(e.target as Element) : unmark());
    const click = (e: MouseEvent) => {
      if (e.detail > 0 && document.activeElement?.contains(e.target as Node)) mark(document.activeElement); // (it had the focus already; detail 0: Enter or space)
    };
    document.addEventListener("pointerdown", pointer, true);
    document.addEventListener("keydown", key, true);
    document.addEventListener("focusin", took);
    document.addEventListener("focusout", unmark);
    document.addEventListener("click", click, true);
    return () => {
      unmark();
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("focusin", took);
      document.removeEventListener("focusout", unmark);
      document.removeEventListener("click", click, true);
    };
  }, []);
  return null;
}
