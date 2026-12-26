import { useLayoutEffect, type RefObject } from "react";

// What someone typed or ticked before the page's script was running: the browser has it, React doesn't know, and would
// put the empty value back. Read once, as the page wakes, and handed over as if it had just been typed.
export function useTypedEarly(box: RefObject<HTMLInputElement | HTMLTextAreaElement | null>, known: string | boolean, take: (value: never) => void) {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const has = typeof known === "boolean" ? (el as HTMLInputElement).checked : el.value;
    if (has && has !== known) take(has as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
}
