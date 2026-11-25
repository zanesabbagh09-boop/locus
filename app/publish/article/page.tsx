import { redirect } from "next/navigation";

// The editor moved to /documents/[id]. "Write an article" now means: create a new document.
export default function OldEditorAddress() {
  redirect("/create");
}