export function githubRepository(link?: string | null) {
  if (!link) return null;
  try {
    const { hostname, pathname } = new URL(link);
    const match = pathname.match(/^\/([\w-]+)\/([\w.-]+)\/?$/);
    if ((hostname === "github.com" || hostname === "www.github.com") && match) {
      return { owner: match[1], repo: match[2].replace(/\.git$/i, "") };
    }
  } catch {
    // Only public GitHub project URLs have a README preview.
  }
  return null;
}

export async function fetchReadme(owner: string, repo: string): Promise<string> {
  const query = new URLSearchParams({ owner, repo });
  const response = await fetch(`/api/readme?${query}`);
  if (!response.ok) throw new Error("Failed to fetch README");

  const { markdown } = await response.json();
  return markdown;
}
