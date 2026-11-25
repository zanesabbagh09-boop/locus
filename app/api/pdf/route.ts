export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const url = searchParams.get("url");

    if (!url) {
      return new Response("PDF URL is required.", { status: 400 });
    }

    const pdfUrl = new URL(url);

    if (
      pdfUrl.protocol !== "https:" ||
      pdfUrl.hostname !== "api.pressa.dev" ||
      !pdfUrl.pathname.startsWith("/api/v1/pdfs/")
    ) {
      return new Response("Invalid PDF URL.", { status: 400 });
    }

    const response = await fetch(pdfUrl.toString(), {
      cache: "no-store",
      redirect: "error",
    });

    if (!response.ok || !response.body) {
      return new Response("Could not retrieve PDF.", {
        status: response.status || 502,
      });
    }

    return new Response(response.body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("PDF PROXY ERROR:", error);

    return new Response("Unable to load PDF.", { status: 500 });
  }
}