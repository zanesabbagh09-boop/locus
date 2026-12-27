"use client";

import { useRef, useState } from "react";
import MathText from "@/components/MathText";
import { Icon } from "@/components/PostActions";
import { FIELDS, fieldColor } from "@/lib/fields";

// Publishing, to try: write an idea, pick its field, press \publish, and it's the first row of a small Discover, over
// the paper the demo above has just written. The rows are set as Discover's are. Nothing typed here goes anywhere.
type Post = { id: string; by: string; when: string; field: string; title?: string; body: string; up: number };
const FIRST = "is there a short proof that $\\sqrt{2} + \\sqrt{3}$ is irrational? mine takes a page.";
const FEED: Post[] = [
  { id: "basel", by: "you", when: "1h", field: "Mathematics", title: "On the Basel problem", body: "Euler showed that the reciprocals of the squares add up to $\\pi^2/6$.", up: 12 },
  { id: "tea", by: "a student", when: "3h", field: "Physics", body: "tea cools faster in a wide cup, but by how much? i timed six cups and the surface area doesn't explain all of it.", up: 7 },
];

function Row({ post }: { post: Post }) {
  const [on, setOn] = useState(false);
  const own = post.by === "you";
  return (
    <li className="border-b border-rule py-6">
      <p className="flex flex-wrap items-baseline gap-x-3 text-[16px]">
        <span className="font-medium text-paper">{post.by}</span>
        <span className="calm-small">{post.when}</span>
        <span className="text-[15px]" style={{ color: fieldColor(post.field) }}>
          {post.field.toLowerCase()}
        </span>
      </p>
      {post.title && <p className="calm-title mt-1.5">{post.title}</p>}
      <MathText text={post.body} className={post.title ? "calm-sum mt-1.5" : "locus-idea mt-1.5 text-[20px] leading-[1.45] text-paper [overflow-wrap:anywhere]"} />
      <div className="calm-acts mt-1">
        <button type="button" data-up="" disabled={own} aria-pressed={on} aria-label={`upvote, ${post.up + (on ? 1 : 0)}`} title={own ? "not on your own work" : "upvote"} onClick={() => setOn(!on)} className="calm-act">
          <Icon.upvote on={on} />
          {post.up + (on ? 1 : 0) || null}
        </button>
      </div>
    </li>
  );
}

export default function PublishDemo() {
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(FIRST);
  const [field, setField] = useState("Mathematics");
  const [mine, setMine] = useState<Post[]>([]);
  const publish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return box.current?.focus();
    setMine([{ id: `mine${mine.length}`, by: "you", when: "now", field, body: text.trim(), up: 0 }, ...mine].slice(0, 3));
    setText("");
  };
  return (
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <form onSubmit={publish} className="lg:sticky lg:top-28 lg:self-start">
        <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={280} aria-label="Your idea" placeholder="your idea. $math$ works." className="block w-full resize-none border border-rule-strong bg-transparent p-4 text-[20px] leading-[1.45] text-paper outline-none placeholder:text-muted focus:border-accent" />
        <div className="mt-4 flex items-center justify-between gap-4">
          <select aria-label="Its field" value={field} onChange={(e) => setField(e.target.value)} className="calm-pick">
            {FIELDS.map((f) => (
              <option key={f} value={f}>
                {f.toLowerCase()}
              </option>
            ))}
          </select>
          <button type="submit" className="locus-control locus-primary min-h-11 font-mono">
            \publish
          </button>
        </div>
        <p role="status" className="sr-only">
          {mine.length > 0 && "published: it's at the top of the feed"}
        </p>
      </form>
      <div>
        <p className="calm-small border-b border-rule pb-3">\discover (sample)</p>
        <ol aria-label="A sample of Discover">
          {[...mine, ...FEED].map((p) => (
            <Row key={p.id} post={p} />
          ))}
        </ol>
      </div>
    </div>
  );
}
