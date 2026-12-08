const portfolioRepositories = new Set([
  "harishnigam21/chatflow",
  "harishnigam21/unitube",
  "harishnigam21/taskflow",
  "harishnigam21/fileflux",
  "harishnigam21/spodemy",
  "harishnigam21/transaction-tracking",
  "harrysingh17022552/weather-app",
  "harishnigam21/adsexhibition",
  "harishnigam21/flipinindia",
  "harishnigam21/resume_builder",
]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const owner = searchParams.get("owner");
  const repo = searchParams.get("repo");

  if (!owner || !repo || !/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(repo) || repo === "." || repo === "..") {
    return Response.json({ error: "Invalid repository" }, { status: 400 });
  }
  if (!portfolioRepositories.has(`${owner}/${repo}`.toLowerCase())) {
    return Response.json({ error: "Repository is not listed in the portfolio" }, { status: 404 });
  }

  const token = process.env.GITHUB_TOKEN || process.env.VITE_PUBLIC_GITHUB_TOKEN;
  const headers = new Headers({ Accept: "application/vnd.github.raw+json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);

  try {
    const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
      headers,
      cache: "no-store",
    });
    if (!response.ok) {
      return Response.json({ error: "Failed to fetch README" }, { status: response.status === 404 ? 404 : 502 });
    }
    return Response.json({ markdown: await response.text() });
  } catch {
    return Response.json({ error: "Failed to fetch README" }, { status: 502 });
  }
}
