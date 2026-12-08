import type { Portfolio } from "../../../backend/src/portfolio-data";

export function backendUrl(path: string) {
  const backendHost = process.env.BACKEND_HOST
    || process.env.NEXT_PUBLIC_BACKEND_HOST
    || "http://localhost:8000";
  return `${backendHost.replace(/\/+$/, "")}${path}`;
}

export async function fetchPortfolio(signal = AbortSignal.timeout(5_000)): Promise<Portfolio> {
  const response = await fetch(backendUrl("/api/portfolio"), {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error(`Portfolio API returned HTTP ${response.status}`);
  return response.json();
}
