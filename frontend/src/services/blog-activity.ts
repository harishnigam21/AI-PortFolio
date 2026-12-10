import { backendHost } from "./api";

const storageKey = "portfolio-blog-visitor";
let tabVisitor: string | undefined;

function getVisitor() {
  if (tabVisitor) return tabVisitor;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(stored)) return tabVisitor = stored;
    tabVisitor = crypto.randomUUID();
    localStorage.setItem(storageKey, tabVisitor);
    return tabVisitor;
  } catch {
    return tabVisitor ??= crypto.randomUUID();
  }
}

export async function blogRequest(path: string, body?: object, signal?: AbortSignal) {
  const headers = new Headers({ "X-Blog-Visitor": getVisitor() });
  if (body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${backendHost.replace(/\/+$/, "")}/api/blog${path}`, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    headers,
    cache: "no-store",
    signal: AbortSignal.any([AbortSignal.timeout(6_000), ...(signal ? [signal] : [])]),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.detail || "Blog activity is temporarily unavailable.");
  }
  return response;
}
