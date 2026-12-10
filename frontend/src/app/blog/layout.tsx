import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import ProjectUpdates from "../../components/ProjectUpdates";
import ThemeToggle from "../../components/ThemeToggle";

export const metadata: Metadata = {
  title: { default: "Blog | Harish Nigam", template: "%s | Harish Nigam" },
  description: "Project notes and articles by Harish Nigam.",
};

export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="site-header">
        <div className="site-shell header-inner">
          <Link href="/" className="brand">Harish Nigam</Link>
          <nav className="header-actions" aria-label="Blog">
            <Link href="/blog" className="header-utility">Blog</Link>
            <ProjectUpdates />
            <ThemeToggle />
          </nav>
        </div>
      </header>
      {children}
    </>
  );
}
