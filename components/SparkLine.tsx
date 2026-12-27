import MathText from "@/components/MathText";
import { fieldMark } from "@/lib/fields";
import { isQuestion, type Spark, type Sparks } from "@/lib/ideas/sparks";

// What a post builds on, itself, and what it sparked, as one thin line of dots: older to the left, newer to the right,
// each in its field's color, a paper full and an idea a ring. Pressing it opens the chain.
const [STEP, H, MOST] = [13, 16, 8]; // MOST: dots on each side; the words beside it have the count
const counted = (list: Spark[]) => {
  const kind = list.every((s) => s.kind === "idea") ? "idea" : list.every((s) => s.kind === "paper") ? "paper" : null; // (some of each: the number alone)
  return `${list.length}${kind ? ` ${kind}${list.length === 1 ? "" : "s"}` : ""}`;
};
const answers = (s: Spark) => s.kind === "idea" && isQuestion(s.title);
// (only a paper answers: an idea on a question builds on it)
const words = (self: "paper" | "idea", { on, grew }: Sparks) => [on.length && (self === "paper" && on.every(answers) ? `answers ${on.length === 1 ? "a question" : `${on.length} questions`}` : `builds on ${counted(on)}`), grew.length && `sparked ${counted(grew)}`].filter(Boolean).join(", ");

export default function SparkLine({ self, sparks, open, onToggle, says = words(self.kind, sparks) }: { self: { kind: "paper" | "idea"; field: string }; sparks: Sparks; open: boolean; onToggle: () => void; says?: string }) {
  const [on, grew] = [sparks.on.slice(-MOST), sparks.grew.slice(0, MOST)];
  const width = (on.length + grew.length) * STEP + 18;
  const me = 9 + on.length * STEP;
  const dot = (s: Pick<Spark, "kind" | "field">, x: number, r: number, key?: string) =>
    s.kind === "paper" ? <circle key={key} cx={x} cy={H / 2} r={r} fill={fieldMark(s.field)} /> : <circle key={key} cx={x} cy={H / 2} r={r - 0.4} fill="var(--color-ink)" stroke={fieldMark(s.field)} strokeWidth="1.3" />;
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className="locus-link locus-meta min-h-10 gap-3 text-left text-soft hover:text-paper">
      <svg aria-hidden="true" width={width} height={H} viewBox={`0 0 ${width} ${H}`} className="shrink-0">
        <line x1={on.length ? 9 : me} x2={grew.length ? me + grew.length * STEP : me} y1={H / 2} y2={H / 2} stroke="var(--color-rule-strong)" strokeWidth="1" />
        {on.map((s, i) => dot(s, 9 + i * STEP, 3, s.key))}
        {grew.map((s, i) => dot(s, me + (i + 1) * STEP, 3, s.key))}
        {dot(self, me, 5)}
      </svg>
      <span>
        {says} <span aria-hidden="true">{open ? "−" : "+"}</span>
      </span>
    </button>
  );
}

// The chain itself, a row each: what it is, who by, and a link to it.
export function SparkRows({ label, sparks }: { label: string; sparks: Spark[] }) {
  if (sparks.length === 0) return null;
  return (
    <div className="border-t border-rule py-3 first:border-t-0">
      <p className="locus-meta text-muted">{label}</p>
      <ul>
        {sparks.map((s) => (
          <li key={s.key}>
            <a href={s.href} className="group/spark flex min-h-10 items-center gap-3 py-1">
              <span aria-hidden="true" className="h-[7px] w-[7px] shrink-0 rounded-full border" style={{ borderColor: fieldMark(s.field), background: s.kind === "paper" ? fieldMark(s.field) : undefined }} />
              <span className="min-w-0 truncate text-[17px] font-bold tracking-[-0.02em] text-paper underline-offset-4 group-hover/spark:underline">
                <MathText inline text={s.title} />
              </span>
              <span className="locus-meta max-w-[40%] shrink-0 truncate text-muted">{s.by}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
