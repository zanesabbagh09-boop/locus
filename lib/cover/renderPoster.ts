// A poster cover drawn to a picture file, in the browser: the PDF's page 1, or a 1080×1920 picture for a phone.
import { loadImage } from "@/lib/images/store";
import { drawPoster, type PosterSpec } from "./poster";
import { loadPosterFonts } from "./posterFonts";

// The poster's picture, ready to draw (null: none chosen, or it couldn't be loaded: the poster is drawn without it).
export async function posterPicture(documentId: string, name: string | null): Promise<ImageBitmap | null> {
  if (!name) return null;
  try {
    return await createImageBitmap((await loadImage(documentId, name)).blob);
  } catch {
    return null;
  }
}

export async function renderPoster(spec: PosterSpec, picture: ImageBitmap | null, size: { w: number; h: number }, type: "image/jpeg" | "image/png" = "image/jpeg"): Promise<Blob> {
  const faces = await loadPosterFonts();
  const canvas = document.createElement("canvas");
  canvas.width = size.w;
  canvas.height = size.h;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("This browser couldn't draw the cover.");
  drawPoster(g, size.w, size.h, spec, picture, faces);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("This browser couldn't draw the cover."))), type, 0.92));
}
