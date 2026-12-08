import { Suspense } from "react";
import { connection } from "next/server";

// For a page whose title comes from its address (whose page it is, which paper, which week): the page
// itself is the same for every address and arrives at once, and only the title has to wait for the
// request. Next asks a page like that to say so, with something that waits for the request too.
// It draws nothing.
async function Waits() {
  await connection();
  return null;
}

export default function DynamicMarker() {
  return (
    <Suspense fallback={null}>
      <Waits />
    </Suspense>
  );
}
