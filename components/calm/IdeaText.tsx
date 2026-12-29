import MathText from "@/components/MathText";
import type { Idea } from "@/lib/ideas";
import { readRich, type Run } from "@/lib/ideas/rich";

// An idea's words as they were set: subheadings, bold, italic (lib/ideas/rich.ts), its math, and the fields
// it names in their colors, as they were in the box it was written in.
export default function IdeaText({ idea, className }: { idea: Pick<Idea, "body" | "rich">; className?: string }) {
  if (!idea.rich) return <MathText said text={idea.body} className={className} />;
  // the lines between two subheadings go together: a formula can run over several
  const parts: { sub: boolean; runs: Run[] }[] = [];
  for (const line of readRich(idea.rich)) {
    const last = parts.at(-1);
    if (last && !last.sub && !line.sub) last.runs.push({ text: "\n" }, ...line.runs);
    else parts.push({ sub: line.sub, runs: [...line.runs] });
  }
  const set = (runs: Run[]) => {
    const joined: Run[] = [];
    for (const r of runs) {
      const last = joined.at(-1);
      if (last && !last.bold === !r.bold && !last.italic === !r.italic) last.text += r.text;
      else joined.push({ ...r });
    }
    return joined.map((r, i) => (
      <span key={i} style={{ fontWeight: r.bold ? 700 : undefined, fontStyle: r.italic ? "italic" : undefined }}>
        <MathText inline said text={r.text} />
      </span>
    ));
  };
  return (
    <div className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${className ?? ""}`}>
      {parts.map((p, i) => (p.sub ? <strong key={i} className="idea-sub">{set(p.runs)}</strong> : <div key={i}>{set(p.runs)}</div>))}
    </div>
  );
}
