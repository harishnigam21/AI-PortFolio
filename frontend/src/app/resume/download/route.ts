import { backendUrl } from "../../../services/portfolio";

export async function GET(request: Request) {
  try {
    const response = await fetch(backendUrl("/api/resume/download"), {
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
    });
    if (response.ok && response.headers.get("content-type")?.startsWith("application/pdf")) {
      return new Response(response.body, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="Harish-Nigam-Resume.pdf"',
          "Cache-Control": "no-store",
        },
      });
    }
  } catch {
    // The preview remains available for retry if the generator is temporarily unreachable.
  }
  return new Response("The resume could not be downloaded. Please try again.", { status: 503 });
}
