import { z } from "zod";
import type { Portfolio } from "./portfolio-data.js";

const text = z.string().max(20_000);
const list = <T extends z.ZodType>(item: T) => z.array(item).max(150);
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const webUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
};
const link = z.string().max(2_048).refine((value) => value === "" || value === "/" || webUrl(value), "Use an HTTP or HTTPS URL");
const asset = z.string().max(2_048).refine((value) =>
  value === "" || webUrl(value) || (/^\/?[\w /.-]+$/.test(value) && !value.startsWith("//") && !value.split("/").includes("..")),
  "Use an image URL or a local image path");
const optional = <T extends z.ZodType>(field: T) => field.nullish().transform((value) => value ?? undefined);
const project = z.object({
  title: text.min(1), short: text, long: text, tech: text, image: asset, link, githubLink: optional(link), featured: optional(z.boolean()),
});

export const portfolioSchema = z.object({
  profileImg: asset, profile_bg: asset, profile_full: asset,
  about: z.object({ name: text.min(1), title: text.min(1), summary: text, strengths: list(text), description: list(text), tagline: text }),
  skills: list(z.object({ label: text.min(1), values: text })),
  education: z.object({
    description: text,
    details: list(z.object({ from: text, type: text, institute: text, board: text, stream: text })),
  }),
  experience: list(z.object({ role: text, company: text, period: text, points: list(text) })),
  projects: z.object({
    description: text, category: list(z.enum(["MERN", "PHP", "WordPress"])),
    MERN: list(project), PHP: list(project), WordPress: list(project),
  }),
  workedOn: list(z.object({ id, image: asset, link })),
  achievements: z.object({
    description: text,
    certificate: list(z.object({ id, name: text.min(1), issuer: optional(text), image: optional(asset) })),
  }),
  contact: z.object({
    description: text, phone: list(text), email: z.email(), website: link, portfolioUrl: optional(link),
    location: optional(text), address: text, googlemapIframe: link,
    links: list(z.object({
      name: text, icon: z.enum(["email", "github", "linkedin", "hackerrank"]),
      link: z.string().max(2_048).refine((value) => webUrl(value) || /^mailto:[^\s]+@[^\s]+$/.test(value), "Use a web URL or mailto link"),
    })),
  }),
}).superRefine((data, ctx) => {
  if (new Set(data.projects.category).size !== data.projects.category.length) {
    ctx.addIssue({ code: "custom", path: ["projects", "category"], message: "Project categories must be unique" });
  }
  for (const [path, records] of [
    [["workedOn"], data.workedOn],
    [["achievements", "certificate"], data.achievements.certificate],
  ] as const) {
    if (new Set(records.map(({ id }) => id)).size !== records.length) {
      ctx.addIssue({ code: "custom", path: [...path], message: "Item IDs must be unique" });
    }
  }
}) satisfies z.ZodType<Portfolio>;
