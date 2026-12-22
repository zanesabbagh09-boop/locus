// A still picture of a world: for \share, and for /about's sample. The same scene the live one is (lib/locus/scene.ts),
// all of it in the frame, with its names; drawn on a canvas that is never shown and is given back straight after.
import type { Arrangement, World } from "@/lib/locus/map/world";
import { sceneOf, type Look } from "@/lib/locus/scene";
import { homeOf } from "@/lib/locus/view";
import { stageOn } from "@/lib/locus/worldGl";
import { namer, tagger, type Naming } from "@/components/locus/tags";

export type PictureOptions = {
  width: number; // in pixels
  height: number;
  name: string; // whose it is, at its core
  px?: number; // how tall the names' letters are, in pixels
  arrangement?: Arrangement;
  budget?: number; // points
  heading?: { title: string; line: string }; // written over it
};

export async function drawWorldPicture(canvas: HTMLCanvasElement, world: World, { width, height, name, px = Math.max(10, Math.round(Math.min(width, height) * 0.0135)), arrangement = "constellation", budget = 900_000, heading }: PictureOptions): Promise<boolean> {
  const hidden = document.createElement("canvas");
  const stage = stageOn(hidden);
  const pen = canvas.getContext("2d");
  if (!stage || !pen) return false;
  const scene = sceneOf(stage, world);
  const css = getComputedStyle(document.documentElement);
  const face = css.getPropertyValue("--font-plex").trim() || "ui-monospace";
  try {
    const dpr = Math.max(1, px / 10.5); // (its points are as big to its letters as they are in the live one)
    const eye = homeOf(world, arrangement, width / height, { edges: { left: 0.05, right: 0.05, top: heading ? 0.13 : 0.05, bottom: 0.05 } });
    const look = (w: number, h: number): Look => ({ eye, w, h, dpr, time: 0, from: arrangement, to: arrangement, go: 1, flat: 0, links: 1, pulses: 0, still: true, budget, lit: -1, hot: -1 });
    // (a first look, to find how many points each wants; then they're made, a frame's worth at a time)
    scene.draw(look(width, height));
    while (scene.work(12)) await new Promise((next) => setTimeout(next));
    scene.draw(look(width, height));
    while (scene.work(12)) await new Promise((next) => setTimeout(next));
    const picture = stage.still(width, height, (w, h) => scene.draw(look(w, h)));
    if (!picture) return false;
    await document.fonts?.ready;
    canvas.width = picture.width;
    canvas.height = picture.height;
    pen.drawImage(picture, 0, 0);
    const how: Naming = { w: picture.width / dpr, h: picture.height / dpr, dpr, px: px / dpr, to: arrangement, go: 1 };
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    const naming = namer(scene, name, face);
    naming.wall(pen, how);
    tagger(face).draw(pen, naming.tags(how), { w: how.w, h: how.h, px: how.px, dt: Infinity, rounds: naming.rounds(how) });
    pen.setTransform(1, 0, 0, 1, 0, 0);
    if (heading) {
      const ui = css.getPropertyValue("--font-fira").trim() || "system-ui";
      const pad = Math.round(width * 0.055);
      pen.textBaseline = "alphabetic";
      // (each on black, so no dust runs through it)
      const line = (text: string, font: string, ink: string, y: number, tall: number) => {
        pen.font = font;
        pen.fillStyle = "rgba(0,0,0,0.82)";
        pen.fillRect(pad - tall * 0.3, y - tall, pen.measureText(text).width + tall * 0.6, tall * 1.35);
        pen.fillStyle = ink;
        pen.fillText(text, pad, y);
      };
      const big = Math.round(width * 0.042);
      line(heading.title, `500 ${big}px ${ui}, system-ui, sans-serif`, "#fff", Math.round(pad + width * 0.03), big);
      line(heading.line, `${Math.round(px * 1.05)}px ${face}, ui-monospace, monospace`, "rgba(255,255,255,0.72)", Math.round(pad + width * 0.03 + px * 2.2), px * 1.05);
    }
    return true;
  } finally {
    scene.dispose();
    stage.dispose();
    stage.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

// \share: the picture, offered to the share sheet on a phone (where saving a file is awkward), else saved as a file.
export async function sharePicture(canvas: HTMLCanvasElement, file: string, title: string): Promise<void> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) return;
  const asFile = new File([blob], file, { type: "image/png" });
  try {
    if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [asFile] })) return void (await navigator.share({ files: [asFile], title }));
  } catch {
    // (shut, or not allowed: save it instead)
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
