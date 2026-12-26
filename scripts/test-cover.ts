// The cover's colors.  Run with:  npx -y tsx scripts/test-cover.ts
import { COVER_START, coverFromSource, coverToLatex, NEW_COVER, posterSpec, withCover, type Cover } from "../lib/cover/cover";
import { POSTER_LAYOUTS } from "../lib/cover/poster";

let failed = 0;
const check = (name: string, ok: boolean) => {
  console.log(ok ? "ok  " : "FAIL", name);
  if (!ok) failed++;
};
const meta = { title: "T", author: "A", abstract: "", pageAspect: 0.77 };
const navy = { page: "#03061C", text: "#F5EEDC" };
const look = (c: Cover, colors = navy) => {
  const s = posterSpec(c, { title: "T", author: "A", colors })!;
  return `${s.bg} ${s.ink}`;
};
// a cover as it was saved before (without the newer key), read back
const old = (c: Partial<Cover>) => coverFromSource(`\\begin{document}\n${COVER_START}\n% cover settings: ${JSON.stringify({ ...NEW_COVER, ...c })}\n% cover: end\n`)!;

for (const layout of POSTER_LAYOUTS) {
  check(`${layout}: the paper's page and text`, look({ ...NEW_COVER, layout }) === "#03061C #F5EEDC");
  check(`${layout}: saved on the old defaults, now the paper's`, look(old({ layout })) === "#03061C #F5EEDC");
}
check("both picked by hand: kept", look(old({ layout: "stack", pageColor: "#2F5D3A", textColor: "#FFF6D6" })) === "#2F5D3A #FFF6D6");
check("an old one with only its page picked keeps the white text it had", look(old({ layout: "stack", pageColor: "#2F5D3A" })) === "#2F5D3A #FFFFFF");
check("an old one with only its text picked keeps the page it had", look(old({ layout: "stack", textColor: "#FFF6D6" })) === "#7A0000 #FFF6D6");
const one: Cover = { ...NEW_COVER, layout: "stack", pageColor: "#2F5D3A", follows: true };
check("one picked now: the other is the paper's, saved and read back", look(coverFromSource(withCover("\\begin{document}\nx", one, meta))!) === "#2F5D3A #F5EEDC");
check("picks cleared: the paper's", look({ ...one, pageColor: null }) === "#03061C #F5EEDC");
const band = (textColor?: string, picked: string | null = null) => /covertext\}\{HTML\}\{(\w+)\}/.exec(coverToLatex({ ...NEW_COVER, layout: "image", textColor: picked }, { ...meta, textColor }))?.[1];
check("full-bleed: dark text would vanish on the band: white", band("#111111") === "FFFFFF" && band() === "FFFFFF");
check("full-bleed: the paper's light text", band("#F5EEDC") === "F5EEDC");
check("full-bleed: a picked color wins", band("#F5EEDC", "#FFF6D6") === "FFF6D6");

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
