import { Pathway_Gothic_One } from "next/font/google";

const pathway = Pathway_Gothic_One({ weight: "400", subsets: ["latin"] });

type Props = {
  className?: string; // size, e.g. "text-5xl"
  stretch?: number; // how much taller the letters get (1 = normal)
  scratch?: number; // how rough the edges are (0 = clean). Smaller text needs less.
  spacing?: number; // space between letters, as a fraction of the font size
};

// The "locus" wordmark: a condensed font, stretched taller, spaced out, with scratchy edges.
export default function Wordmark({ className = "", stretch = 2, scratch = 3, spacing = 0.3 }: Props) {
  const filterId = `locus-scratch-${scratch}`;
  return (
    <span className={`${pathway.className} inline-block leading-none ${className}`}>
      <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
        <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.015 0.9" numOctaves={2} seed={3} />
          <feDisplacementMap in="SourceGraphic" scale={scratch} xChannelSelector="R" yChannelSelector="A" />
        </filter>
      </svg>
      <span
        className="inline-block"
        style={{
          letterSpacing: `${spacing}em`,
          marginRight: `-${spacing}em`, // cancel the gap after the last letter
          marginBlock: `${(stretch - 1) / 2}em`, // reserve room for the stretched height
          transform: `scaleY(${stretch})`,
          filter: scratch > 0 ? `url(#${filterId})` : undefined,
        }}
      >
        locus
      </span>
    </span>
  );
}
