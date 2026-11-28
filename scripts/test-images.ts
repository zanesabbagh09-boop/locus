import { IMAGE_FILE, imageToLatex, newImageName, referencedImages, settingsFromFigure } from "../lib/images/figure";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `: ${detail}`}`);
};

const fig = imageToLatex("iabc123.jpg", { caption: "Gel #2: 50% loading & control", width: 0.65 });
check("figure LaTeX", fig === "\\begin{figure}[!htbp]\n  \\centering\n  \\includegraphics[width=0.65\\linewidth]{iabc123.jpg}\n  \\caption{Gel \\#2: 50\\% loading \\& control}\n  \\label{fig:iabc123}\n\\end{figure}", fig);
check("no caption line when empty", !imageToLatex("iabc123.png", { caption: " ", width: 1 }).includes("caption"));
check("width is kept between 0.2 and 1", imageToLatex("iabc123.png", { caption: "", width: 7 }).includes("width=1\\linewidth"));
const back = settingsFromFigure(fig);
check("caption and width read back", back.caption === "Gel #2: 50% loading & control" && back.width === 0.65, JSON.stringify(back));
check("new names match the pattern", Array.from({ length: 200 }, () => newImageName("jpg")).every((n) => IMAGE_FILE.test(n)));
const src = "\\includegraphics[width=0.5\\linewidth]{iabc123.jpg} \\includegraphics{other/photo.png} \\includegraphics{iabc123.jpg} \\includegraphics{izzz999.png}";
check("finds only our uploads, once each", referencedImages(src).join(",") === "iabc123.jpg,izzz999.png", referencedImages(src).join(","));
console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILED`);
