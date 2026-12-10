import type { Portfolio } from "./portfolio-data.js";
import { formatProjectDetails } from "./openrouter.js";

type Project = Portfolio["projects"]["MERN"][number];
type ProjectDetails = Partial<Pick<Project, "long" | "tech">>;
type CachedDetails = { source?: string; formatted?: ProjectDetails; details: ProjectDetails };

const repositoryCache = new Map<string, { expiresAt: number; result: Promise<CachedDetails> }>();
const cacheLifetime = 5 * 60_000;

function repositoryPath(link?: string) {
  if (!link) return;
  try {
    const { protocol, hostname, pathname } = new URL(link);
    if (protocol !== "https:" && protocol !== "http:") return;
    if (hostname !== "github.com" && hostname !== "www.github.com") return;
    const match = pathname.match(/^\/([\w-]+)\/([\w.-]+)\/?$/);
    if (!match) return;
    const repo = match[2].replace(/\.git$/i, "");
    if (!/[\w-]/.test(repo)) return;
    return `${match[1]}/${repo}`.toLowerCase();
  } catch {
    return;
  }
}

function readmeSection(text: string, headings: RegExpMatchArray[], titlePattern: RegExp) {
  const index = headings.findIndex(([, , title]) =>
    titlePattern.test(title.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "")),
  );
  if (index === -1) return;

  const heading = headings[index];
  const end = headings.slice(index + 1).find(([, level]) => level.length <= heading[1].length);
  return text.slice((heading.index ?? 0) + heading[0].length, end?.index)
    .replace(/!?\[([^\]]*)\]\([^\n)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/^\s*(?:[-*+] |\d+[.)] |#+ )/gm, "\n· ")
    .replace(/\s+/g, " ")
    .replace(/^\s*·\s*/, "")
    .trim() || undefined;
}

function readmeProjectDetails(markdown: string): ProjectDetails {
  const text = markdown.replace(/\r\n/g, "\n").replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, "");
  const headings = [...text.matchAll(/^ {0,3}(#{1,6})[ \t]+(.+)$/gm)];
  return {
    long: readmeSection(text, headings, /^(?:project )?description$/i),
    tech: readmeSection(text, headings, /^(?:tech(?:nology|nologies)? stack|technologies(?: used)?|tools and technologies)$/i),
  };
}

async function fetchProjectDetails(path: string, previous?: CachedDetails): Promise<CachedDetails> {
  const url = `https://api.github.com/repos/${path}`;
  const token = process.env.GITHUB_TOKEN;
  const headers = new Headers({ Accept: "application/vnd.github+json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const signal = AbortSignal.timeout(5_000);
  const options = { headers, signal };

  try {
    const response = await fetch(url, options);
    if (!response.ok) return { details: {} };

    const repository = await response.json();
    if (repository?.private !== false) return { details: {} };

    const readmeHeaders = new Headers(headers);
    readmeHeaders.set("Accept", "application/vnd.github.raw+json");
    const readme = await fetch(`${url}/readme`, { ...options, headers: readmeHeaders });
    if (!readme.ok) return { details: {} };
    const sections = readmeProjectDetails(await readme.text());
    const details = {
      long: sections.long,
      tech: sections.tech?.replace(/\s+·\s+/g, ", "),
    };
    if (!details.long && !details.tech) return { details };

    const input = { long: details.long?.slice(0, 4_000), tech: details.tech?.slice(0, 2_000) };
    const source = JSON.stringify(input);
    let formatted = previous?.source === source ? previous.formatted : undefined;
    if (!formatted && process.env.OPENROUTER_API_KEY) {
      formatted = await formatProjectDetails(input).catch(() => undefined);
    }
    return {
      source,
      formatted,
      details: {
        long: details.long ? formatted?.long ?? details.long : undefined,
        tech: details.tech ? formatted?.tech ?? details.tech : undefined,
      },
    };
  } catch {
    return { details: {} };
  }
}

export async function withGitHubProjectDetails(projects: Portfolio["projects"]): Promise<Portfolio["projects"]> {
  async function enrich(project: Project): Promise<Project> {
    const path = repositoryPath(project.githubLink);
    if (!path) return project;

    const previous = repositoryCache.get(path);
    let entry = previous;
    if (!entry || entry.expiresAt <= Date.now()) {
      const result = Promise.resolve(previous?.result).then((cached) => fetchProjectDetails(path, cached));
      entry = { expiresAt: Date.now() + cacheLifetime, result };
      repositoryCache.delete(path);
      repositoryCache.set(path, entry);
      if (repositoryCache.size > 512) {
        const oldest = repositoryCache.keys().next().value;
        if (oldest) repositoryCache.delete(oldest);
      }
    }
    const { details: { long, tech } } = await entry.result;
    return { ...project, long: long ?? project.long, tech: tech ?? project.tech };
  }

  const [MERN, PHP, WordPress] = await Promise.all([
    Promise.all(projects.MERN.map(enrich)),
    Promise.all(projects.PHP.map(enrich)),
    Promise.all(projects.WordPress.map(enrich)),
  ]);
  return { ...projects, MERN, PHP, WordPress };
}
