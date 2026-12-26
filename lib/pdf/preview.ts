// Opening a PDF just to draw its first page (Discover's torn page tops, the library's thumbnails).
// pdf.js can fetch only the parts of a file a page needs, but it only tries when the server says
// "Accept-Ranges: bytes" — and Supabase's CORS headers hide that header from the browser, so pdf.js
// quietly downloads the whole file. Supabase does answer Range requests (206), so we ask for the
// ranges ourselves and hand them to pdf.js: page 1 of a long paper costs a few chunks, not the paper.
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

const CHUNK = 64 * 1024; // bytes per request

export async function openForPreview(url: string): Promise<PDFDocumentProxy> {
  // pdf.js itself, how big the file is, and its first chunk, all at the same time.
  const [pdfjs, head, first] = await Promise.all([import("pdfjs-dist"), fetch(url, { method: "HEAD" }), fetch(url, { headers: { Range: `bytes=0-${CHUNK - 1}` } })]);
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  if (!first.ok) throw new Error(`The PDF couldn't be loaded (${first.status}).`);
  const start = new Uint8Array(await first.arrayBuffer());
  const length = head.ok ? Number(head.headers.get("content-length")) || 0 : 0;

  // The whole file is already here (the server ignored the range, or the file is smaller than a chunk).
  if (first.status === 200 || (length > 0 && start.length >= length)) return pdfjs.getDocument({ data: start }).promise;
  // A range came back but the size is unknown: let pdf.js load it the ordinary way.
  if (first.status !== 206 || length === 0) return pdfjs.getDocument({ url }).promise;

  let task: PDFDocumentLoadingTask | null = null;
  const transport = new pdfjs.PDFDataRangeTransport(length, start);
  transport.requestDataRange = (begin: number, end: number) => {
    fetch(url, { headers: { Range: `bytes=${begin}-${end - 1}` } })
      .then((r) => (r.status === 206 ? r.arrayBuffer() : Promise.reject(new Error(`range ${r.status}`))))
      .then((buf) => transport.onDataRange(begin, new Uint8Array(buf)))
      .catch(() => task?.destroy()); // a chunk didn't come: give up on this preview (the caller sees an error)
  };
  task = pdfjs.getDocument({ range: transport, rangeChunkSize: CHUNK, disableAutoFetch: true, disableStream: true });
  return task.promise;
}
