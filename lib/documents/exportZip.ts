import type { TheoremDocument } from "./types";

// Your documents, as a .zip of .tex files: each one's LaTeX, with its title, author and abstract written into the
// top as comments, and its references beside it as a .bib if it has any. Stored, not compressed (TeX is small),
// so it needs no library: just the zip format's headers and a CRC-32 for each file.

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// A name that works on every computer, and never twice in one zip.
export function fileName(title: string, taken: Set<string>): string {
  const base =
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "untitled";
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
  taken.add(name);
  return name;
}

export function texOf(doc: TheoremDocument): string {
  const m = doc.metadata;
  const lines = [
    `% ${m.title}`,
    `% by ${m.author}`,
    m.field ? `% field: ${m.field}` : "",
    `% last edited ${new Date(doc.updatedAt).toISOString().slice(0, 10)}, exported from locus.pub`,
    ...(m.abstract ? ["%", "% abstract:", ...m.abstract.split("\n").map((l) => `%   ${l}`)] : []),
    "",
  ].filter((l, i, all) => l !== "" || i === all.length - 1);
  return `${lines.join("\n")}\n${doc.source}`;
}

export function documentsZip(docs: TheoremDocument[]): Blob {
  const enc = new TextEncoder();
  const taken = new Set<string>();
  const files: { name: Uint8Array; data: Uint8Array }[] = [];
  for (const doc of docs) {
    const name = fileName(doc.metadata.title, taken);
    files.push({ name: enc.encode(`${name}.tex`), data: enc.encode(texOf(doc)) });
    if (doc.metadata.references?.trim()) files.push({ name: enc.encode(`${name}.bib`), data: enc.encode(doc.metadata.references) });
  }
  return zipBytes(files);
}

// Any files, as one .zip (stored, not compressed): names may hold folders ("drafts/euler/euler.tex").
export function zip(entries: { name: string; data: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  return zipBytes(entries.map((e) => ({ name: enc.encode(e.name), data: e.data })));
}

function zipBytes(files: { name: Uint8Array; data: Uint8Array }[]): Blob {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const crc = crc32(f.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // names are UTF-8
    local.setUint32(14, crc, true);
    local.setUint32(18, f.data.length, true);
    local.setUint32(22, f.data.length, true);
    local.setUint16(26, f.name.length, true);
    parts.push(new Uint8Array(local.buffer), f.name, f.data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x0800, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, f.data.length, true);
    entry.setUint32(24, f.data.length, true);
    entry.setUint16(28, f.name.length, true);
    entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), f.name);
    offset += 30 + f.name.length + f.data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: "application/zip" });
}
