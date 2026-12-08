import type { Metadata } from "next";
import BookPage from "./BookPage";

export const metadata: Metadata = {
  title: "the book",
  description: "The Book: the theorems published on locus that readers have endorsed, a chapter for each field. A result that others build on earns its author's name.",
};

export default function Page() {
  return <BookPage />;
}
