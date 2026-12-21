"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/monitoring/sentry";

// The last resort: something broke while drawing the page itself. Says so plainly, reports it (when error
// reporting is on), and offers to try again. It replaces the whole page, so it brings its own <html>.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#000", color: "#fff", fontFamily: "ui-monospace, Menlo, monospace" }}>
        <main style={{ maxWidth: 480, padding: 24, fontSize: 14, lineHeight: 1.6 }}>
          <p style={{ color: "#999", margin: 0 }}>% something broke while drawing this page.</p>
          <p style={{ margin: "8px 0 24px" }}>It&apos;s been noted. Your drafts are safe: they&apos;re kept in your browser, or in your account when you&apos;re signed in.</p>
          <button onClick={() => retry()} style={{ font: "inherit", color: "#000", background: "#fff", border: 0, padding: "8px 14px", cursor: "pointer" }}>
            \retry
          </button>
          {error.digest && <p style={{ color: "#666", fontSize: 11, marginTop: 24 }}>ref {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
