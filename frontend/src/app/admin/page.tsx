import type { Metadata } from "next";
import { cookies } from "next/headers";
import { backendUrl } from "../../services/portfolio";
import AdminDashboard, { type Snapshot } from "./AdminDashboard";
import "./admin.css";

export const metadata: Metadata = {
  title: "Admin | Harish Nigam",
  robots: { index: false },
};

export default async function AdminPage() {
  const token = (await cookies()).get("portfolio_admin")?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return <AdminDashboard />;

  let snapshot: Snapshot | undefined;
  let error: string | undefined;
  try {
    const response = await fetch(backendUrl("/api/admin/portfolio"), {
      headers: { Cookie: `portfolio_admin=${token}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
    });
    if (response.ok) {
      snapshot = await response.json();
    } else if (response.status !== 401) {
      error = "Could not load the admin portfolio. Refresh the page to try again.";
    }
  } catch {
    error = "Could not load the admin portfolio. Refresh the page to try again.";
  }

  return <AdminDashboard initialSnapshot={snapshot} initialError={error} />;
}
