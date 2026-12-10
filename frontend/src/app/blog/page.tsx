import Link from "next/link";
import { connection } from "next/server";
import { backendUrl } from "../../services/portfolio";

type BlogSummary = { id: string; title: string; summary: string; publishedAt: string };
const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });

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
    <main className="site-shell blog-page">
      <h1 className="section-heading">Blog</h1>
      {!posts && <p role="status">Blog posts are temporarily unavailable.</p>}
      {posts?.length === 0 && <p className="portfolio-muted">No posts on this page.</p>}
      <ul className="blog-posts">
        {posts?.map((post) => (
          <li key={post.id}>
            <time dateTime={post.publishedAt}>{date.format(new Date(post.publishedAt))}</time>
            <h2><Link href={`/blog/${post.id}`}>{post.title}</Link></h2>
            <p>{post.summary}</p>
          </li>
        ))}
      </ul>
      {(page > 1 || hasNext) && (
        <nav className="header-actions" aria-label="Blog pages">
          {page > 1 && <Link href={page === 2 ? "/blog" : `/blog?page=${page - 1}`} className="portfolio-button secondary-button">Previous</Link>}
          {hasNext && <Link href={`/blog?page=${page + 1}`} className="portfolio-button secondary-button">Next</Link>}
        </nav>
      )}
    </main>
  );
}
