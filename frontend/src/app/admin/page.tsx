import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Admin | Harish Nigam",
  robots: { index: false },
};

export default function AdminPage() {
  return (
    <main className="min-h-dvh flex items-center py-16">
      <div className="site-shell">
        <h1 className="section-heading">Admin</h1>
        <p className="portfolio-muted mt-5">The admin dashboard is coming soon.</p>
        <div className="hero-actions">
          <Link className="portfolio-button secondary-button" href="/">Back to portfolio</Link>
        </div>
      </div>
    </main>
  );
}
