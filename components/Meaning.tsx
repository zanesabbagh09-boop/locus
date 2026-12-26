import InfoTip from "@/components/InfoTip";
import { PLAIN_WORDS, type PlainWord } from "@/lib/plainWords";

const ASKED: Record<PlainWord, string> = { publish: "what's publishing?", compile: "what's compiling?", cite: "what's citing?", buildon: "what's building on?" };

// ⓘ by a word a beginner may not know: what it means, in one sentence.
export default function Meaning({ of, className }: { of: PlainWord; className?: string }) {
  return (
    <InfoTip label={ASKED[of]} className={className}>
      {PLAIN_WORDS[of]}
    </InfoTip>
  );
}
