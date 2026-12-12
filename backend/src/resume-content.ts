import type { Portfolio } from "./portfolio-data.js";

const sentences = new Intl.Segmenter("en", { granularity: "sentence" });
function concise(value: string, limit: number) {
  if (value.length <= limit) return value;
  return `${value.slice(0, limit - 3).replace(/\s+\S*$/, "").trimEnd()}...`;
}

function projectPoints(project: Project) {
  const split = (value: string) => Array.from(
    sentences.segment(value.trim().replace(/\s+/g, " ")), ({ segment }) => segment.trim(),
  ).filter(Boolean);
  const [main, ...details] = [...new Set([...split(project.short), ...split(project.long)])];
  const tech = project.tech.trim().replace(/\s+/g, " ");
  return [
    main && concise(main, 200),
    details[0] && concise(details[0], 160),
    tech && concise(`Stack: ${tech}`, 160),
  ].filter((point): point is string => Boolean(point));
}

type Project = Portfolio["projects"]["MERN"][number];

export function buildResume(portfolio: Portfolio, downloadProjects?: Project[]) {
  const projects = [...portfolio.projects.MERN, ...portfolio.projects.PHP, ...portfolio.projects.WordPress];
  const selected = downloadProjects ?? projects.filter(({ featured }) => featured);
  const moreProjects = selected.length
    ? { url: projectsLink(portfolio.contact) }
    : undefined;
  const profileLinks = [
    { label: "Portfolio", url: portfolio.contact.portfolioUrl ?? portfolio.contact.website },
    ...portfolio.contact.links.filter(({ icon }) => icon !== "email").map(({ name, link }) => ({ label: name, url: link })),
  ].flatMap(({ label, url }) => {
    const href = publicResumeUrl(url);
    return href ? [{ label, href, text: href.replace(/^https?:\/\//i, "").replace(/\/$/, "") }] : [];
  });

  return {
    name: portfolio.about.name,
    headline: portfolio.about.title,
    objective: portfolio.about.summary,
    strengths: portfolio.about.strengths,
    email: portfolio.contact.email,
    phones: portfolio.contact.phone,
    location: portfolio.contact.location,
    profileLinks,
    education: portfolio.education.details.map(({ from, type, institute, board, stream }) =>
      [`${from} - ${type}`, institute, board, stream].join(" | ")
    ),
    experience: portfolio.experience,
    courses: portfolio.achievements.certificate.map(({ name, issuer }) => issuer ? `${name} - ${issuer}` : name),
    skills: portfolio.skills,
    moreProjects,
    projects: selected.map((project) => {
      return {
        title: project.title,
        points: projectPoints(project),
        liveUrl: publicResumeUrl(project.link),
        githubUrl: publicResumeUrl(project.githubLink),
      };
    }),
  };
}

function projectsLink(contact: Portfolio["contact"]) {
  const site = publicResumeUrl(contact.portfolioUrl) ?? publicResumeUrl(contact.website);
  if (!site) return undefined;
  const url = new URL(site);
  url.hash = "projects";
  return url.href;
}

function publicResumeUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
  } catch {
    // Leave links without a public URL out of the resume.
  }
  return undefined;
}

export type Resume = ReturnType<typeof buildResume>;
