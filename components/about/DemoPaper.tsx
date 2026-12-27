import type { ReactNode } from "react";
import katex from "katex";
import SineFigure from "@/components/about/SineFigure";

// The paper /about follows: typed in its first demo, read here, built on in its last. A short, whole paper, set as the
// pdf sets one (Computer Modern on a white page, day and night). Its mathematics is right: keep it so.
const tex = (src: string, display = false) => katex.renderToString(src, { displayMode: display, throwOnError: false });
const M = ({ children }: { children: string }) => <span dangerouslySetInnerHTML={{ __html: tex(children) }} />;
function Show({ children, n }: { children: string; n?: number }) {
  return (
    <div className="my-4 flex items-center">
      <div className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden py-1 [scrollbar-width:none] [&_.katex-display]:my-0" dangerouslySetInnerHTML={{ __html: tex(children, true) }} />
      {n && <span className="shrink-0 pl-2">({n})</span>}
    </div>
  );
}
function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h4 className="mb-3 text-[1.2em] font-bold">
        <span className="mr-4">{n}</span>
        {title}
      </h4>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

export default function DemoPaper() {
  return (
    <article aria-label="On the Basel problem, a sample paper" className="mx-auto max-w-[800px] border border-rule bg-white px-[6%] py-12 font-serif text-[17px] leading-[1.5] text-[#111] sm:px-[11%] sm:py-20 sm:text-[18px] [&_.katex]:text-[1em] [&_.katex]:[-webkit-text-stroke:0]" style={{ WebkitTextStroke: 0 }}>
      <header className="text-center">
        <h3 className="text-[1.65em] leading-tight">On the Basel problem</h3>
        <p className="mt-4">you</p>
      </header>
      <div className="mx-auto mt-9 max-w-[33em] text-[0.93em] sm:px-6">
        <p className="mb-2 text-center font-bold">Abstract</p>
        <p>
          The reciprocals of the squares add up to <M>{String.raw`\pi^2/6`}</M>. We follow Euler&rsquo;s first proof: write the sine as a product over its zeros, then compare a single coefficient.
        </p>
      </div>

      <Section n={1} title="The sum">
        <p>
          Add up <M>{String.raw`1 + \tfrac14 + \tfrac19 + \tfrac1{16} + \cdots`}</M> and the total creeps past 1.6 and all but stops. It is slow to settle: after a hundred terms it is still short by about 0.01. In 1734 Euler found where it was going [1]:
        </p>
        <Show n={1}>{String.raw`\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}.`}</Show>
        <p>Nothing in the sum looks like a circle, so the surprise is the <M>{String.raw`\pi`}</M>. It comes from the sine.</p>
      </Section>

      <Section n={2} title="The sine as a product">
        <p>
          The function <M>{String.raw`\sin x / x`}</M> is 1 at <M>x = 0</M>, and it is zero at <M>{String.raw`\pm\pi, \pm 2\pi, \pm 3\pi`}</M> and so on. A polynomial with that value and those zeros would have to be a product, with one factor for each pair of zeros. Euler wrote the sine the same way:
        </p>
        <Show n={2}>{String.raw`\frac{\sin x}{x} = \prod_{k=1}^{\infty} \left(1 - \frac{x^2}{k^2\pi^2}\right).`}</Show>
        <p>
          Let <M>P_n(x)</M> be the product of the first <M>n</M> factors. Figure 1 shows it closing in on the sine, from the middle outwards.
        </p>
        <SineFigure
          names={{ product: tex("P_n(x)"), sine: tex(String.raw`\sin x / x`) }}
          caption={`Figure 1: The first ${tex("n")} factors against ${tex(String.raw`\sin x / x`)}.`}
        />
      </Section>

      <Section n={3} title="One coefficient">
        <p>
          Multiply out the right side of (2). Each factor gives one piece of the <M>x^2</M> term, and together they make
        </p>
        <Show>{String.raw`-\frac{1}{\pi^2}\left(1 + \frac14 + \frac19 + \cdots\right).`}</Show>
        <p>The series for the sine gives that same term directly:</p>
        <Show>{String.raw`\frac{\sin x}{x} = 1 - \frac{x^2}{6} + \frac{x^4}{120} - \cdots.`}</Show>
        <p>
          The two have to agree, so the sum in brackets is <M>{String.raw`\pi^2/6`}</M>, which is (1). <span className="float-right">□</span>
        </p>
      </Section>

      <Section n={4} title="What was left to prove">
        <p>
          The step from a polynomial to a product with no last factor needs an argument of its own. Weierstrass gave the general theorem in 1876 [2]. Equation (2) holds for every <M>x</M>, and Euler&rsquo;s answer stands.
        </p>
      </Section>

      <section className="mt-9">
        <h4 className="mb-3 text-[1.2em] font-bold">References</h4>
        <ol className="flex flex-col gap-2 text-[0.93em]">
          <li className="flex gap-3">
            <span>[1]</span>
            <span>
              L. Euler. De summis serierum reciprocarum. <em>Commentarii academiae scientiarum Petropolitanae</em>, 7, 1740.
            </span>
          </li>
          <li className="flex gap-3">
            <span>[2]</span>
            <span>
              K. Weierstrass. Zur Theorie der eindeutigen analytischen Functionen. <em>Abhandlungen der Königlichen Akademie der Wissenschaften zu Berlin</em>, 1876.
            </span>
          </li>
        </ol>
      </section>
    </article>
  );
}
