import type { Metadata } from "next";
import TemplatesPage from "./TemplatesPage";

export const metadata: Metadata = {
  title: "templates",
  description: "Start a paper from a template: a research article, problem set, lab report, lecture notes, essay, proof, formula sheet, CV and more. Each opens in the editor, ready to compile.",
};

export default function Page() {
  return <TemplatesPage />;
}
