// \share: a 1080×1920 picture of someone's plant with their level and name under it (and locus.pub), handed to the
// phone's share sheet, or saved where there isn't one.
export function sharePicture(shot: HTMLCanvasElement, words: { level: string; name: string; file: string; title: string }): Promise<void> {
  return new Promise((done) => {
    const out = document.createElement("canvas");
    [out.width, out.height] = [1080, 1920];
    const pen = out.getContext("2d");
    if (!pen) return done();
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, 1080, 1920);
    pen.drawImage(shot, 0, 0, 1080, 1920);
    const root = getComputedStyle(document.body);
    const mono = "ui-monospace, SFMono-Regular, Menlo, monospace";
    pen.textAlign = "center";
    pen.fillStyle = "#fff";
    pen.font = `500 92px ${mono}`;
    pen.fillText(words.level, 540, 1600);
    pen.font = `64px ${root.fontFamily}`;
    pen.fillStyle = "rgba(255,255,255,0.86)";
    pen.fillText(words.name, 540, 1700);
    pen.font = `40px ${mono}`;
    pen.fillStyle = "rgba(255,255,255,0.6)";
    pen.fillText("locus.pub", 540, 1840);
    out.toBlob((blob) => {
      done();
      if (!blob) return;
      const file = new File([blob], words.file, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: words.title }).catch(() => {});
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    }, "image/png");
  });
}
