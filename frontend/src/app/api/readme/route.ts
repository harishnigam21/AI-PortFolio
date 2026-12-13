import { fetchPortfolio } from "../../../services/portfolio";

import { githubRepository } from "../../../services/github";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const owner = searchParams.get("owner");
  const repo = searchParams.get("repo");

  if (!owner || !repo || !/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(repo) || repo === "." || repo === "..") {
    return Response.json({ error: "Invalid repository" }, { status: 400 });
  }

  try {
    const { projects } = await fetchPortfolio();
    const path = `${owner}/${repo}`.toLowerCase();
    const published = [...projects.MERN, ...projects.PHP, ...projects.WordPress]
      .some(({ githubLink }) => {
        const reference = githubRepository(githubLink);
        return reference && (reference.owner + "/" + reference.repo).toLowerCase() === path;
      });
    if (!published) return Response.json({ error: "Repository is not listed in the portfolio" }, { status: 404 });

    const token = process.env.GITHUB_TOKEN || process.env.VITE_PUBLIC_GITHUB_TOKEN;
    const privateReadmes = new Set(
      (process.env.GITHUB_PRIVATE_README_REPOS ?? "").toLowerCase().split(",").map((entry) => entry.trim()),
    );
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}`;
    const signal = AbortSignal.timeout(7_000);
    const headers = new Headers({ Accept: "application/vnd.github.raw+json" });
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
      const repository = await fetch(apiUrl, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal });
      if (!repository.ok) return Response.json({ error: "Repository could not be verified" }, { status: repository.status === 404 ? 404 : 502 });
      const metadata = await repository.json();
      const approvedPrivateReadme = metadata.private === true && privateReadmes.has(path)
        && typeof metadata.full_name === "string" && metadata.full_name.toLowerCase() === path;
      if (metadata.private !== false && !approvedPrivateReadme) {
        return Response.json({ error: "README preview is unavailable" }, { status: 404 });
      }
    }
    const response = await fetch(`${apiUrl}/readme`, { headers, cache: "no-store", signal });
    if (!response.ok) {
      return Response.json({ error: "Failed to fetch README" }, { status: response.status === 404 ? 404 : 502 });
    }
    return Response.json({ markdown: await response.text() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Failed to fetch README" }, { status: 502 });
  }
}
