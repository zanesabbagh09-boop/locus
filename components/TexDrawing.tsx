"use client";

import { useEffect, useState } from "react";
import PdfPicture from "@/components/PdfPicture";
import { Drawing, ERROR, HINT, Preview } from "@/components/panel";
import Rose from "@/components/Rose";
import type { DrawingPreview } from "@/lib/tex/preview";

// A molecule or a circuit as TeX draws it, a moment after you stop typing. A ready-made one shows at once (its picture
// is on the site), and what was drawn before stays, dimmed, while the next is on its way.
export default function TexDrawing({ code, ready, wrong, draw, caption }: { code: string; ready: string | null; wrong: boolean; draw: (code: string) => Promise<DrawingPreview>; caption?: string }) {
  const [made, setMade] = useState<{ code: string; url?: string; error?: string } | null>(null);
  const skip = !code || wrong || ready !== null;
  useEffect(() => {
    if (skip) return;
    let over = false;
    const timer = setTimeout(() => {
      draw(code).then(
        (r) => !over && setMade((was) => (r.ok ? { code, url: r.pdfUrl } : { code, url: was?.url, error: r.error })),
        () => {},
      );
    }, 700);
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [code, skip, draw]);
  const current = made?.code === code;
  return (
    <div>
      <Preview tall>
        {ready !== null ? (
          <Drawing of={ready} big />
        ) : made?.url ? (
          <div className={`max-w-full ${current && !made.error && !wrong ? "" : "opacity-40"}`}>
            <PdfPicture url={made.url} maxWidth={520} maxHeight={240} onDark />
          </div>
        ) : skip || (current && made?.error) ? (
          <p className={HINT}>% nothing to draw yet</p>
        ) : (
          <Rose />
        )}
        {caption?.trim() && <figcaption className="text-center text-[15px] text-soft">{caption}</figcaption>}
      </Preview>
      {!skip && current && made?.error && <p className={`mt-2 ${ERROR}`}>can&rsquo;t draw this yet: {made.error}</p>}
    </div>
  );
}
