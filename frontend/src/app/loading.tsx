export default function Loading() {
  return (
    <main className="min-h-screen">
      <p className="sr-only" role="status">Loading portfolio</p>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="loading-header">
          <div className="site-shell header-inner">
            <div className="h-10 w-10 rounded-full loading-block" />
            <div className="h-4 w-1/3 rounded-full loading-block" />
          </div>
        </div>
        <div className="site-shell hero-grid">
          <div className="space-y-6">
            <div className="h-12 w-3/4 rounded-lg loading-block" />
            <div className="h-5 w-1/2 rounded-full loading-block" />
            <div className="space-y-3">
              <div className="h-4 w-full rounded-full loading-block" />
              <div className="h-4 w-2/3 rounded-full loading-block" />
            </div>
            <div className="flex gap-4">
              <div className="h-12 w-32 rounded-lg loading-block" />
              <div className="h-12 w-32 rounded-lg loading-block" />
            </div>
          </div>
          <div className="hero-portrait">
            <div className="portrait-image loading-block" />
          </div>
        </div>
      </div>
    </main>
  );
}
