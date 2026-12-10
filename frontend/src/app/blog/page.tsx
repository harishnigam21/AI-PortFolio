import Link from "next/link";
import { connection } from "next/server";
import { backendUrl } from "../../services/portfolio";
import type { BlogSummary } from "../../types/blog";
import BlogCards from "./BlogCards";

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await connection();
  const requested = Number((await searchParams).page ?? 1);
  const page = Number.isSafeInteger(requested) && requested >= 1 && requested <= 10_000 ? requested : 1;
  let posts: BlogSummary[] | undefined;
  let hasNext = false;
  try {
    const response = await fetch(backendUrl(`/api/blog?page=${page}`), {
      cache: "no-store", signal: AbortSignal.timeout(5_000),
    });
    if (response.ok) ({ posts, hasNext } = await response.json());
  } catch {
    // A later request can retry the feed.
  }

  return (
    <main className="site-shell blog-page blog-index">
      <h1 className="section-heading">Blog</h1>
      {!posts && <p role="status">Blog posts are temporarily unavailable.</p>}
      {posts?.length === 0 && <p className="portfolio-muted">No posts on this page.</p>}
      {posts && <BlogCards key={page} page={page} posts={posts} />}
      {(page > 1 || hasNext) && (
        <nav className="header-actions" aria-label="Blog pages">
          {page > 1 && <Link href={page === 2 ? "/blog" : `/blog?page=${page - 1}`} className="portfolio-button secondary-button">Previous</Link>}
          {hasNext && <Link href={`/blog?page=${page + 1}`} className="portfolio-button secondary-button">Next</Link>}
        </nav>
      )}
    </main>
  );
}
