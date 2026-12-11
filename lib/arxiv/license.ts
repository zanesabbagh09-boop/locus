// Which arXiv papers may come into locus: only those whose license lets anyone share and adapt them. Importing
// makes an editable copy that can be published here, so the license has to allow both. (Server only: it asks
// arXiv's metadata service.)
//
//   allowed  CC0, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA   (any version; the NC ones because locus is free and
//            carries no ads: revisit if that ever changes)
//   refused  arXiv's own license (the default: it lets arXiv distribute the paper, no one else), CC BY-ND and
//            CC BY-NC-ND (no adapted copies), and papers with no license on record (older ones: arXiv's default)
//
// An author can still bring in their own paper whatever its license: download its source from arXiv and drop
// the .tex into the library.

export type ArxivLicense = { url: string | null; name: string; allowed: boolean };

const CC = /creativecommons\.org\/(?:licenses\/(by(?:-nc)?(?:-sa|-nd)?)\/(\d(?:\.\d)?)|publicdomain\/zero\/(\d\.\d))/i;

export function judgeLicense(url: string | null): ArxivLicense {
  if (!url) return { url: null, name: "arXiv's standard license", allowed: false };
  const cc = CC.exec(url);
  if (cc?.[3]) return { url, name: `CC0 ${cc[3]}`, allowed: true };
  if (cc?.[1]) {
    const kind = cc[1].toLowerCase();
    return { url, name: `CC ${kind.toUpperCase()} ${cc[2]}`, allowed: !kind.endsWith("-nd") };
  }
  if (/arxiv\.org\/licenses\/(nonexclusive-distrib|assumed)/i.test(url)) return { url, name: "arXiv's standard license", allowed: false };
  return { url, name: "an unrecognized license", allowed: false };
}

// Why a paper can't come in, in words for the person who asked.
export function refusal(license: ArxivLicense): string {
  const own = "If it's your own paper, download its source from arXiv and drop the .tex into your library.";
  if (license.name === "arXiv's standard license") return `This paper is under arXiv's standard license, which lets arXiv share it but no one else, so it can't be imported. ${own}`;
  if (/-ND /.test(license.name)) return `This paper's license (${license.name}) doesn't allow changed copies, and an import is an editable copy, so it can't be imported. ${own}`;
  return `This paper's license (${license.name}) isn't one locus can import under. ${own}`;
}

// The license URL arXiv has on record for a paper ("2301.01234", "2301.01234v2", "math/0301001"), or null when
// it has none. Throws when arXiv can't be asked, or has no such paper.
export async function arxivLicenseUrl(id: string): Promise<string | null> {
  const bare = id.replace(/v\d+$/, "");
  const url = `https://oaipmh.arxiv.org/oai?verb=GetRecord&metadataPrefix=arXiv&identifier=${encodeURIComponent(`oai:arXiv.org:${bare}`)}`;
  const got = await fetch(url, { headers: { "user-agent": "locus.pub (checks a paper's license before importing it)" }, signal: AbortSignal.timeout(15_000) });
  if (!got.ok) throw new Error(`arXiv's records answered ${got.status}`);
  const xml = await got.text();
  if (/<error[^>]*code=["']idDoesNotExist["']/.test(xml)) throw new Error("no such paper");
  if (/<error\b/.test(xml)) throw new Error("arXiv's records returned an error");
  return /<license>\s*([^<\s]+)\s*<\/license>/.exec(xml)?.[1] ?? null;
}
