
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const latex = body.latex;

    if (typeof latex !== "string" || !latex.trim()) {
      return NextResponse.json(
        { error: "LaTeX source is required." },
        { status: 400 }
      );
    }

    if (latex.length > 30000) {
      return NextResponse.json(
        { error: "Document is too large for this prototype." },
        { status: 413 }
      );
    }

    const response = await fetch(
      "https://api.pressa.dev/api/v1/compile",
      {
        method: "POST",
        headers: {
  "Content-Type": "application/json",
  Authorization: `Bearer ${process.env.PRESSA_API_KEY}`,
},
        body: JSON.stringify({
          latex,
          compiler: "pdflatex",
        }),
        cache: "no-store",
      }
    );

    const result = await response.json();

    if (!response.ok) {
  console.log("PRESSA ERROR:", response.status, result);

  return NextResponse.json(
    {
      error: result.message || result.error || "Compilation failed.",
      log: result.log || "",
    },
    { status: response.status }
  );
}

    return NextResponse.json({
      pdfUrl: result.pdf_url,
      pages: result.pages,
    });
  } catch (error) {
  console.error("COMPILE ERROR:", error);

  return NextResponse.json(
    {
      error: "Unable to compile document.",
      details: error instanceof Error ? error.message : String(error),
    },
    { status: 500 }
  );
}
}
