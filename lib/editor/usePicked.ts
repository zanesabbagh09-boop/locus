import { useEffect, useRef, type RefObject } from "react";
import { pickText, type Editor } from "@/lib/editor/insert";

// Picks the first of `texts` that's in the editor once for each document it opens on (`ready`: its id, once both it and the editor are here).
export function usePicked(editor: RefObject<Editor>, texts: string[], ready: string | null) {
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || done.current === ready) return;
    done.current = ready;
    for (const text of texts) if (pickText(editor.current, text)) return;
  }, [editor, texts, ready]);
}
