// Uploaded figures live in the private "figures" bucket at <user id>/<paper id>/<name>.
// The database only lets each user read, add and delete inside their own folder.
import { createClient } from "@/lib/supabase/client";
import { IMAGE_FILE, MAX_IMAGE_BYTES, MAX_IMAGES, MAX_SIDE, newImageName } from "./figure";

const BUCKET = "figures";
export type StoredImage = { name: string; size: number };

// <user id>/<paper id>, checked so nothing odd can end up in a storage path.
async function folder(docId: string) {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(docId)) throw new Error("Unknown paper");
  const { data } = await createClient().auth.getUser();
  if (!data.user) throw new Error("Sign in to use images.");
  return `${data.user.id}/${docId}`;
}
function checkName(name: string) {
  if (!IMAGE_FILE.test(name)) throw new Error("Unknown image");
}

// Redraw the picture on a canvas: shrinks it, drops hidden metadata (like GPS location) and applies the
// phone's rotation (which pdfLaTeX would ignore). Transparent kinds stay PNG; everything else becomes JPEG.
export async function prepareImage(file: File): Promise<{ blob: Blob; ext: "png" | "jpg" }> {
  if (!file.type.startsWith("image/")) throw new Error("That isn't an image.");
  if (file.size > 40 * 1024 * 1024) throw new Error("That image is over 40 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This browser can't read that image. Use PNG or JPEG (iPhone photos: export as JPEG).");
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't convert the image.");
    const encode = (type: string, quality?: number) =>
      new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't convert the image."))), type, quality));

    if (["image/png", "image/gif", "image/webp"].includes(file.type)) {
      ctx.drawImage(bitmap, 0, 0, w, h);
      const png = await encode("image/png");
      if (png.size <= MAX_IMAGE_BYTES) return { blob: png, ext: "png" };
    }
    ctx.fillStyle = "#FFFFFF"; // JPEG has no transparency: white underneath
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    for (const quality of [0.88, 0.75, 0.6]) {
      const jpg = await encode("image/jpeg", quality);
      if (jpg.size <= MAX_IMAGE_BYTES) return { blob: jpg, ext: "jpg" };
    }
    throw new Error("Even compressed, that image is over 5 MB.");
  } finally {
    bitmap.close();
  }
}

export async function listImages(docId: string): Promise<StoredImage[]> {
  const { data, error } = await createClient().storage.from(BUCKET).list(await folder(docId), { limit: 100, sortBy: { column: "created_at", order: "asc" } });
  if (error) throw new Error(error.message);
  return (data ?? []).filter((f) => IMAGE_FILE.test(f.name)).map((f) => ({ name: f.name, size: Number(f.metadata?.size ?? 0) }));
}

// Downloaded images, kept for this visit: bytes for the compiler, a blob for thumbnails.
type Loaded = { blob: Blob; bytes: Uint8Array; url: string };
const cache = new Map<string, Promise<Loaded>>();
const remember = async (blob: Blob): Promise<Loaded> => ({ blob, bytes: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) });

export function loadImage(docId: string, name: string): Promise<Loaded> {
  const key = `${docId}/${name}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = (async () => {
      checkName(name);
      const { data, error } = await createClient().storage.from(BUCKET).download(`${await folder(docId)}/${name}`);
      if (error || !data) throw new Error(`Couldn't load ${name}`);
      return remember(data);
    })();
    hit.catch(() => cache.delete(key)); // failed: try again next time
    cache.set(key, hit);
  }
  return hit;
}

export async function uploadImage(docId: string, file: File): Promise<StoredImage> {
  if ((await listImages(docId)).length >= MAX_IMAGES) throw new Error(`A paper can have up to ${MAX_IMAGES} images.`);
  const { blob, ext } = await prepareImage(file);
  const name = newImageName(ext);
  const { error } = await createClient()
    .storage.from(BUCKET)
    .upload(`${await folder(docId)}/${name}`, blob, { contentType: ext === "png" ? "image/png" : "image/jpeg", upsert: false });
  if (error) throw new Error(error.message);
  cache.set(`${docId}/${name}`, remember(blob)); // no need to download what we just uploaded
  return { name, size: blob.size };
}

export async function deleteImage(docId: string, name: string) {
  checkName(name);
  const { error } = await createClient().storage.from(BUCKET).remove([`${await folder(docId)}/${name}`]);
  if (error) throw new Error(error.message);
  const key = `${docId}/${name}`;
  cache.get(key)?.then((l) => URL.revokeObjectURL(l.url)).catch(() => {});
  cache.delete(key);
}

// Delete every image of a paper (when the paper itself is deleted).
export async function deleteAllImages(docId: string) {
  const list = await listImages(docId);
  if (list.length === 0) return;
  const dir = await folder(docId);
  const { error } = await createClient().storage.from(BUCKET).remove(list.map((i) => `${dir}/${i.name}`));
  if (error) throw new Error(error.message);
}

// A picture the app drew itself (a poster cover's page), stored as it is. `replacing`: it takes the place of one
// the paper already counts (the caller deletes that one once this one is in use), so the limit isn't checked.
export async function addDrawnImage(docId: string, blob: Blob, ext: "png" | "jpg", replacing: boolean): Promise<StoredImage> {
  if (blob.size > MAX_IMAGE_BYTES) throw new Error("That picture is over 5 MB.");
  const dir = await folder(docId);
  if (!replacing && (await listImages(docId)).length >= MAX_IMAGES) throw new Error(`A paper can have up to ${MAX_IMAGES} images.`);
  const name = newImageName(ext);
  const { error } = await createClient()
    .storage.from(BUCKET)
    .upload(`${dir}/${name}`, blob, { contentType: ext === "png" ? "image/png" : "image/jpeg", upsert: false });
  if (error) throw new Error(error.message);
  cache.set(`${docId}/${name}`, remember(blob));
  return { name, size: blob.size };
}
