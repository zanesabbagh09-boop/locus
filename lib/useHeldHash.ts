import { useEffect } from "react";

// A link to a part of a page (/p/…#discussion) whose page is still growing above it: the PDF's pages come in and push
// the part thousands of pixels away. This keeps it in place until the page settles or the reader does anything.
export function useHeldHash(skip: RegExp) {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id || skip.test(id)) return;
    const hold = () => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" });
    const growing = new ResizeObserver(hold); // (runs once at the start too)
    growing.observe(document.body);
    const stop = () => {
      growing.disconnect();
      clearTimeout(settled);
      for (const e of ["wheel", "touchstart", "pointerdown", "keydown"]) window.removeEventListener(e, stop);
    };
    const settled = setTimeout(stop, 12_000);
    for (const e of ["wheel", "touchstart", "pointerdown", "keydown"]) window.addEventListener(e, stop, { passive: true });
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
}
