import { useEffect, useRef, type RefObject } from "react";

// What the keyboard needs from anything that opens: menus take the arrows and give the focus back, dialogs keep it in.
export const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]';
export const focusables = (root: Element) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && el.checkVisibility());

// A menu under a button. box holds both: the button has aria-expanded, the list data-menu. Open, its first item has the
// focus; arrows, Home and End move; Escape and Tab close it from its button; so does a press anywhere else.
export function useMenu(box: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  const shut = useRef(close);
  useEffect(() => {
    shut.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const items = () => {
      const list = box.current?.querySelector("[data-menu]");
      return list ? focusables(list) : [];
    };
    const first = items()[0];
    if (first && !first.matches("input, textarea")) first.focus({ preventScroll: true });
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && shut.current();
    const key = (e: KeyboardEvent) => {
      const inside = box.current?.contains(e.target as Node);
      if (e.key === "Escape" || (e.key === "Tab" && inside && !(e.target as Element).closest("form"))) {
        if (inside) box.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus({ preventScroll: true });
        if (e.key === "Escape") e.preventDefault();
        return shut.current();
      }
      if (!inside || (e.target as Element).matches("input:not([type=color]), textarea")) return;
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at < 0 ? list.length - 1 : at - 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[e.key];
      if (to === undefined || list.length === 0) return;
      e.preventDefault();
      list[(to + list.length) % list.length].focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open, box]);
}

// A dialog over the page: Tab goes round inside it, and when it goes, the focus is back where it was.
// (Call it before the effect that puts the focus in.)
export function useModal(root: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    if (!on) return;
    const was = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || e.defaultPrevented || !root.current) return;
      const list = focusables(root.current);
      const at = list.indexOf(document.activeElement as HTMLElement);
      const leaving = at < 0 || (e.shiftKey ? at === 0 : at === list.length - 1);
      if (!leaving) return;
      e.preventDefault();
      (e.shiftKey ? list.at(-1) : list[0])?.focus();
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      requestAnimationFrame(() => {
        if (document.activeElement === document.body && was?.isConnected) was.focus({ preventScroll: true });
      });
    };
  }, [on, root]);
}
