export default function Loading() {
  return (
    <main className="site-shell blog-page blog-skeleton" role="status">
      <span className="sr-only">Loading blog post</span>
      <div className="loading-block blog-skeleton-heading" />
      <div className="loading-block blog-skeleton-line w-1/3" />
      <div className="loading-block blog-skeleton-body" />
      <div className="loading-block blog-skeleton-line w-2/3" />
    </main>
  );
}
