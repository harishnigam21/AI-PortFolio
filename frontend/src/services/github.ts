export async function fetchReadme(owner: string, repo: string): Promise<string> {
  const query = new URLSearchParams({ owner, repo });
  const response = await fetch(`/api/readme?${query}`);
  if (!response.ok) throw new Error("Failed to fetch README");

  const { markdown } = await response.json();
  return markdown;
}
