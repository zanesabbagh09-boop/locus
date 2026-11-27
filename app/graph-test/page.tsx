// TEMPORARY: a page to look at GraphView. Delete before shipping.
import GraphView from "@/components/GraphView";
import type { GraphSpec } from "@/lib/graphs/types";

const EXAMPLES: GraphSpec[] = [
  {
    id: "a", title: "Parabola and data", xLabel: "$x$", yLabel: "$y$", xMin: -3, xMax: 3,
    series: [
      { kind: "function", expr: "x^2", label: "" },
      { kind: "data", style: "scatter", points: [[0, 1], [1, 2], [2, 3], [3, 2]], label: "" },
    ],
  },
  {
    id: "b", title: "Two waves", xLabel: "time", yLabel: "amplitude", xMin: 0, xMax: 12.6,
    series: [
      { kind: "function", expr: "sin(x)", label: "" },
      { kind: "function", expr: "0.5cos(2x)", label: "" },
    ],
  },
  {
    id: "c", title: "Bars", xLabel: "year", yLabel: "papers", xMin: 2019.5, xMax: 2025.5,
    series: [{ kind: "data", style: "bar", points: [[2020, 3], [2021, 5], [2022, 4], [2023, 8], [2024, 11], [2025, 9]], label: "" }],
  },
  {
    id: "d", title: "1/x (gap at zero)", xLabel: "$x$", yLabel: "$1/x$", xMin: -5, xMax: 5,
    series: [{ kind: "function", expr: "1/x", label: "" }],
  },
];

export default function GraphTest() {
  return (
    <main className="min-h-screen bg-ink p-10 text-paper">
      <div className="grid gap-12 md:grid-cols-2">
        {EXAMPLES.map((g) => (
          <div key={g.id}>
            <p className="mb-3 text-xs uppercase text-accent">{g.title}</p>
            <GraphView graph={g} />
            <p className="mb-2 mt-5 text-xs uppercase text-paper/50">Discover size</p>
            <GraphView graph={g} color="#4FD1C5" width={176} height={110} compact />
          </div>
        ))}
      </div>
    </main>
  );
}
