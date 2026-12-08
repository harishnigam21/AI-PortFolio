import { portfolioData, seoTrafficAchievement, type Portfolio } from "./portfolio-data.js";

type Project = Portfolio["projects"]["MERN"][number];
type Certificate = Portfolio["achievements"]["certificate"][number];

interface LegacyResume {
  objective?: string;
  strengths?: string[];
  skills?: Portfolio["skills"];
  location?: string;
  portfolioUrl?: string;
  hackerRankUrl?: string;
  undergraduateDegree?: string;
  courses?: string[];
  projects?: { repository: string; points?: string[]; liveUrl?: string; githubUrl?: string }[];
}

export type StoredPortfolio = Omit<Portfolio, "about" | "skills"> & {
  about: Omit<Portfolio["about"], "summary" | "strengths"> & Partial<Pick<Portfolio["about"], "summary" | "strengths">>;
  skills?: Portfolio["skills"];
  resume?: LegacyResume;
};

function repositoryName(link?: string) {
  return link?.replace(/\/+$/, "").split("/").at(-1)?.toLowerCase();
}

function courseKey(name: string) {
  const key = name.trim().toLowerCase();
  if (key === "full stack development course") return "full stack web development";
  if (key === "ui/ux design: mastering wireframes and mockups") return "ux designing";
  return key;
}

function migrateCertificates(current: Certificate[], courses?: string[]) {
  const defaults = portfolioData.achievements.certificate;
  const legacy = courses?.map((course) => {
    const separator = course.lastIndexOf(" - ");
    return separator < 0
      ? { name: course, issuer: undefined }
      : { name: course.slice(0, separator), issuer: course.slice(separator + 3) };
  }) ?? defaults.filter(({ image }) => !image);
  const result = current.map((certificate) => {
    const match = defaults.find(({ name, image }) => courseKey(name) === courseKey(certificate.name) || Boolean(image && image === certificate.image));
    const legacyIssuer = legacy.find(({ name }) => courseKey(name) === courseKey(match?.name ?? certificate.name))?.issuer;
    return { ...certificate, issuer: certificate.issuer ?? legacyIssuer ?? match?.issuer };
  });
  let nextId = Math.max(0, ...result.map(({ id }) => id)) + 1;
  for (const { name, issuer } of legacy) {
    const image = defaults.find((certificate) => courseKey(certificate.name) === courseKey(name))?.image;
    if (result.some((certificate) => courseKey(certificate.name) === courseKey(name) || Boolean(image && certificate.image === image))) continue;
    result.push({ id: nextId++, name, issuer });
  }
  return result;
}

export function migratePortfolio({ resume, ...current }: StoredPortfolio): Portfolio {
  const featured = new Set(portfolioData.projects.MERN.filter((project) => project.featured).map(({ githubLink }) => repositoryName(githubLink)));
  const oldProjects = new Map(resume?.projects?.map((project) => [project.repository.toLowerCase(), project]));
  const migrateProject = (project: Project): Project => {
    const repository = repositoryName(project.githubLink);
    const previous = repository ? oldProjects.get(repository) : undefined;
    return {
      ...project,
      featured: project.featured ?? (resume?.projects ? Boolean(previous) : featured.has(repository)),
      long: project.long || previous?.points?.join("\n\n") || "",
      link: project.link && project.link !== "/" ? project.link : previous?.liveUrl ?? project.link,
      githubLink: project.githubLink ?? previous?.githubUrl,
    };
  };
  const links = [...current.contact.links];
  if (!links.some(({ icon }) => icon === "hackerrank")) {
    const defaultLink = portfolioData.contact.links.find(({ icon }) => icon === "hackerrank");
    if (defaultLink) links.push({ ...defaultLink, link: resume?.hackerRankUrl ?? defaultLink.link });
  }
  return {
    ...current,
    skills: current.skills ?? resume?.skills ?? portfolioData.skills,
    about: {
      ...current.about,
      summary: current.about.summary ?? resume?.objective ?? portfolioData.about.summary,
      strengths: current.about.strengths ?? resume?.strengths?.filter((point) => point !== seoTrafficAchievement) ?? portfolioData.about.strengths,
    },
    contact: {
      ...current.contact,
      location: current.contact.location ?? resume?.location ?? portfolioData.contact.location,
      portfolioUrl: current.contact.portfolioUrl ?? resume?.portfolioUrl ?? portfolioData.contact.portfolioUrl,
      links,
    },
    education: {
      ...current.education,
      details: current.education.details.map((entry) => entry.type === "Graduation"
        ? { ...entry, type: resume?.undergraduateDegree ?? portfolioData.education.details[0].type }
        : entry),
    },
    experience: current.experience.map((job) => !resume && /^creative squadz$/i.test(job.company) && !job.points.includes(seoTrafficAchievement)
      ? { ...job, points: [...job.points, seoTrafficAchievement] }
      : job),
    achievements: {
      ...current.achievements,
      certificate: migrateCertificates(current.achievements.certificate, resume?.courses),
    },
    projects: {
      ...current.projects,
      MERN: current.projects.MERN.map(migrateProject),
      PHP: current.projects.PHP.map(migrateProject),
      WordPress: current.projects.WordPress.map(migrateProject),
    },
  };
}
