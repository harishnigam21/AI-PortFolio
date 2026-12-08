import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Project unavailable | Harish Nigam",
  robots: { index: false },
};

export default function ProjectUnavailable() {
  return (
    <main className="min-h-dvh flex items-center py-16">
      <div className="site-shell">
        <h1 className="section-heading">Sorry, this project is unavailable.</h1>
        <p className="portfolio-muted mt-5 max-w-xl">
          The project site may be down, or its link may have changed. You can browse my other projects or contact me about this one.
        </p>
        <div className="hero-actions">
          <a className="portfolio-button primary-button" href="/#projects">Browse projects</a>
          <a className="portfolio-button secondary-button" href="/#contact">Contact me</a>
        </div>
      </div>
    </main>
  );
}
