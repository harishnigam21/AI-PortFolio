import type { NextRequest } from "next/server";
import { backendUrl } from "../../../../services/portfolio";

const methods: Record<string, string[]> = {
  login: ["POST"],
  logout: ["POST"],
  portfolio: ["GET", "PUT"],
  upload: ["POST"],
  analytics: ["GET"],
  blog: ["GET", "POST", "PUT", "DELETE"],
  "blog-draft": ["POST"],
  "blog-analytics": ["GET"],
  "email-status": ["GET"],
  "email-release": ["POST"],
  notifications: ["GET", "PUT", "DELETE"],
};

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const url = new URL(origin);
    if (origin !== url.origin || (url.protocol !== "http:" && url.protocol !== "https:")) return false;

    // A reverse proxy can expose a different origin from the one Next.js sees.
    const publicOrigin = process.env.FRONTEND_HOST?.trim();
    if (publicOrigin) {
      const configured = new URL(publicOrigin);
      return (configured.protocol === "http:" || configured.protocol === "https:")
        && url.origin === configured.origin;
    }

    return url.host === request.headers.get("host") && url.protocol === request.nextUrl.protocol;
  } catch {
    return false;
  }
}

async function proxy(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (!Object.hasOwn(methods, action) || !methods[action].includes(request.method)) {
    return Response.json({ detail: "Not found." }, { status: 404 });
  }
  if (request.method !== "GET" && !sameOrigin(request)) {
    return Response.json({ detail: "Request origin is not allowed." }, { status: 403 });
  }

  const headers = new Headers();
  for (const name of ["cookie", "content-type"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const options: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    cache: "no-store",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(35_000)]),
  };
  if (request.body) {
    options.body = request.body;
    options.duplex = "half";
  }

  try {
    const destination = new URL(backendUrl(`/api/admin/${action}`));
    const folder = request.nextUrl.searchParams.get("folder");
    if (action === "upload" && folder) destination.searchParams.set("folder", folder);
    const page = request.nextUrl.searchParams.get("page");
    if ((action === "blog-analytics" || action === "blog") && page) destination.searchParams.set("page", page);
    const id = request.nextUrl.searchParams.get("id");
    if ((action === "blog" || action === "notifications") && id) destination.searchParams.set("id", id);
    const cursor = request.nextUrl.searchParams.get("cursor");
    if (action === "notifications" && cursor) destination.searchParams.set("cursor", cursor);
    const response = await fetch(destination, options);
    const forwarded = new Headers({ "Cache-Control": "no-store" });
    for (const name of ["content-type", "set-cookie", "retry-after"]) {
      const value = response.headers.get(name);
      if (value) forwarded.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers: forwarded });
  } catch {
    return Response.json({ detail: "The admin service is temporarily unavailable." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as DELETE };
