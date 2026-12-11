import { dayInk } from "@/lib/locus/dayColor";
// \print: the map as a poster, like a star chart of the site: the view as it stands, drawn large, with a
// title, the day, a legend and a ruled border.

export type PosterInfo = {
  title: string;
  line: string; // under the title: the day, where it was seen from
  fields: { name: string; color: string; count: number }[];
  kinds: { label: string; color: string; count: number }[];
  foot: string; // bottom right: how much is on it
};

export function composePoster(shot: HTMLCanvasElement, info: PosterInfo): HTMLCanvasElement {
  const W = shot.width;
  const u = W / 100; // one hundredth of the picture's width: everything is sized by it
  const [pad, top, bottom] = [Math.round(5 * u), Math.round(17 * u), Math.round(25 * u)];
  const out = document.createElement("canvas");
  out.width = W + 2 * pad;
  out.height = shot.height + top + bottom;
  const g = out.getContext("2d");
  if (!g) return shot;
  const css = getComputedStyle(document.documentElement);
  const serif = css.getPropertyValue("--font-fira").trim() || "Georgia, serif";
  const mono = css.getPropertyValue("--font-plex").trim() || "ui-monospace, monospace";
  // The sheet is the theme's own background, and its words the theme's own colors (black at night, white by day).
  // At night the picture of the map is light on black, laid on by adding its light to the sheet; by day it's ink,
  // laid over the white.
  const day = document.documentElement.dataset.theme === "white";
  const tok = (name: string, night: string) => css.getPropertyValue(name).trim() || night;
  const [RULE, SOFT, MUTED, FAINT, TITLE] = [tok("--color-rule", "#262626"), tok("--color-soft", "#bdbdbd"), tok("--color-muted", "#9e9e9e"), tok("--color-faint", "#616161"), tok("--color-paper", "#ffffff")];
  g.fillStyle = tok("--color-ink", "#000");
  g.fillRect(0, 0, out.width, out.height);
  g.globalCompositeOperation = day ? "source-over" : "lighter";
  g.drawImage(shot, pad, top);
  g.globalCompositeOperation = "source-over";

  // the border: a rule, with a tick every twentieth of the way round (a chart's graticule)
  const [x0, y0, x1, y1] = [pad * 0.5, pad * 0.5, out.width - pad * 0.5, out.height - pad * 0.5];
  g.strokeStyle = RULE;
  g.lineWidth = Math.max(1, u * 0.12);
  g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  g.beginPath();
  for (let i = 1; i < 20; i++) {
    const [x, y, long] = [x0 + ((x1 - x0) * i) / 20, y0 + ((y1 - y0) * i) / 20, i % 5 === 0 ? u * 1.2 : u * 0.6];
    g.moveTo(x, y0);
    g.lineTo(x, y0 + long);
    g.moveTo(x, y1);
    g.lineTo(x, y1 - long);
    g.moveTo(x0, y);
    g.lineTo(x0 + long, y);
    g.moveTo(x1, y);
    g.lineTo(x1 - long, y);
  }
  g.stroke();

  // the title block
  g.textBaseline = "alphabetic";
  g.fillStyle = SOFT;
  g.font = `${2 * u}px ${mono}`;
  g.fillText("\\locus", pad * 1.4, pad * 0.5 + 4.6 * u);
  g.fillStyle = TITLE;
  g.font = `${6.4 * u}px ${serif}`;
  g.fillText(info.title, pad * 1.4, pad * 0.5 + 11.4 * u);
  g.fillStyle = MUTED;
  g.font = `${1.9 * u}px ${mono}`;
  g.fillText(info.line, pad * 1.4, pad * 0.5 + 14.6 * u);

  // the legend: fields on the left, kinds of thing on the right
  const base = top + shot.height + 3.6 * u;
  const row = 2.7 * u;
  g.font = `${1.55 * u}px ${mono}`;
  g.fillStyle = FAINT;
  g.fillText("F I E L D S   A N D   P A P E R S", pad * 1.4, base);
  g.fillText("O N   I T", pad * 1.4 + 52 * u, base);
  g.font = `${1.9 * u}px ${mono}`;
  const entry = (x: number, y: number, color: string, label: string, count: number, wide: number) => {
    g.fillStyle = day ? dayInk(color) : color;
    g.beginPath();
    g.arc(x + 0.6 * u, y - 0.62 * u, 0.55 * u, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = SOFT;
    g.textAlign = "left";
    g.fillText(label, x + 2 * u, y);
    g.fillStyle = FAINT;
    g.textAlign = "right";
    g.fillText(count.toLocaleString(), x + wide, y);
    g.textAlign = "left";
  };
  info.fields.forEach((f, i) => entry(pad * 1.4 + (i % 2) * 25 * u, base + row * (1 + Math.floor(i / 2)), f.color, f.name, f.count, 22 * u));
  info.kinds.forEach((k, i) => entry(pad * 1.4 + 52 * u + (i % 2) * 23 * u, base + row * (1 + Math.floor(i / 2)), k.color, k.label, k.count, 21 * u));
  g.fillStyle = FAINT;
  g.font = `${1.7 * u}px ${mono}`;
  g.textAlign = "right";
  g.fillText(info.foot, out.width - pad * 1.4, out.height - pad * 0.5 - 1.8 * u);
  g.textAlign = "left";
  g.fillText("locus.pub/locus", pad * 1.4, out.height - pad * 0.5 - 1.8 * u);
  return out;
}

// Save a canvas as a PNG file.
export function saveCanvas(canvas: HTMLCanvasElement, name: string): Promise<boolean> {
  return new Promise((resolve) =>
    canvas.toBlob((blob) => {
      if (!blob) return resolve(false);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      resolve(true);
    }, "image/png"),
  );
}
