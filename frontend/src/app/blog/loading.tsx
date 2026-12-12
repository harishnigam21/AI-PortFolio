export default function Loading() {
  return (
    <main className="site-shell blog-page blog-skeleton blog-index" role="status">
      <span className="sr-only">Loading blog posts</span>
      <div className="loading-block blog-skeleton-heading" />
      <ul className="blog-posts" aria-hidden="true">
        {[1, 2, 3].map((card) => (
          <li key={card} className="blog-card blog-card-content blog-skeleton">
            <div className="loading-block blog-skeleton-line w-1/3" />
            <div className="loading-block blog-skeleton-line w-4/5" />
            <div className="loading-block blog-skeleton-line" />
          </li>
        ))}
      </ul>
    </main>
  );
}
