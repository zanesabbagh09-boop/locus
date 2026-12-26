import { useEffect, useRef, type RefObject } from "react";
import { pickText, type Editor } from "@/lib/editor/insert";

// Picks `text` in the editor once for each document it opens on (`ready`: its id, once both it and the editor are here).
export function usePicked(editor: RefObject<Editor>, text: string, ready: string | null) {
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || done.current === ready) return;
    done.current = ready;
    pickText(editor.current, text);
  }, [editor, text, ready]);
}
