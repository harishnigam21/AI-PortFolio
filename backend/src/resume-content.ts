import type { Portfolio } from "./portfolio-data.js";

const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

export function buildResume(portfolio: Portfolio) {
  const projects = [...portfolio.projects.MERN, ...portfolio.projects.PHP, ...portfolio.projects.WordPress]
    .filter(({ featured }) => featured);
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
    projects: projects.map((project) => {
      const details = Array.from(sentences.segment(project.long.replace(/\s+/g, " ").trim()), ({ segment }) => segment.trim())
        .slice(0, 2).join(" ");
      return {
        title: project.title,
        points: [...new Set([project.short.trim(), details, project.tech && `Technologies: ${project.tech}`].filter(Boolean))],
        liveUrl: publicResumeUrl(project.link),
        githubUrl: publicResumeUrl(project.githubLink),
      };
    }),
  };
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
