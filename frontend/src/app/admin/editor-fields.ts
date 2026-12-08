import type { ImageArea } from "../../services/portfolio-image";

export type Field = { label: string } & (
  | { kind: "text"; multiline?: boolean }
  | { kind: "image"; area: ImageArea }
  | { kind: "choice"; options: string[] }
  | { kind: "checkbox" }
  | { kind: "id" }
  | { kind: "group"; fields: Record<string, Field> }
  | { kind: "list"; item: Field }
);

const text = (label: string, multiline = false): Field => ({ label, kind: "text", multiline });
const image = (label: string, area: ImageArea = "root"): Field => ({ label, kind: "image", area });
const choice = (label: string, options: string[]): Field => ({ label, kind: "choice", options });
const items = (label: string, item: Field): Field => ({ label, kind: "list", item });
const group = (label: string, fields: Record<string, Field>): Field => ({ label, kind: "group", fields });
const id: Field = { label: "ID", kind: "id" };

const project = group("Project", {
  title: text("Title"), short: text("Short description", true), long: text("Details", true),
  tech: text("Tech stack"), image: image("Screenshot"), link: text("Live URL"), githubLink: text("GitHub URL"),
  featured: { kind: "checkbox", label: "Featured in the resume" },
});

export const sections: { id: string; label: string; fields: Record<string, Field> }[] = [
  {
    id: "profile", label: "Profile", fields: {
      about: group("About", {
        name: text("Name"), title: text("Headline"), tagline: text("Tagline"),
        summary: text("Summary", true), strengths: items("Strengths", text("Strength", true)),
        description: items("Biography", text("Paragraph", true)),
      }),
      profileImg: image("Header photo"), profile_full: image("Hero portrait"), profile_bg: image("Profile background"),
    },
  },
  { id: "skills", label: "Skills", fields: {
    skills: items("Skill groups", group("Skill group", { label: text("Group name"), values: text("Skills") })),
  } },
  { id: "education", label: "Education", fields: {
    education: group("Education", {
      description: text("Introduction", true),
      details: items("Qualifications", group("Qualification", {
        type: text("Qualification"), from: text("Years"), institute: text("Institution"),
        board: text("Board or university"), stream: text("Field of study"),
      })),
    }),
  } },
  { id: "experience", label: "Experience", fields: {
    experience: items("Roles", group("Role", {
      role: text("Job title"), company: text("Company"), period: text("Dates"), points: items("Highlights", text("Highlight", true)),
    })),
  } },
  { id: "projects", label: "Projects", fields: {
    projects: group("Projects", {
      description: text("Introduction", true), category: items("Visible categories", choice("Category", ["MERN", "PHP", "WordPress"])),
      MERN: items("MERN projects", project), PHP: items("PHP projects", project), WordPress: items("WordPress projects", project),
    }),
    workedOn: items("Client websites", group("Website", {
      id, link: text("Website URL"), image: image("Website screenshot", "website"),
    })),
  } },
  { id: "achievements", label: "Certificates", fields: {
    achievements: group("Achievements", {
      description: text("Introduction", true),
      certificate: items("Certificates and courses", group("Certificate", {
        id, name: text("Name"), issuer: text("Issuer"), image: image("Certificate image", "certificate"),
      })),
    }),
  } },
  { id: "contact", label: "Contact", fields: {
    contact: group("Contact", {
      description: text("Introduction", true), email: text("Email"), phone: items("Phone numbers", text("Phone number")),
      website: text("Website"), portfolioUrl: text("Portfolio URL"), location: text("Resume location"), address: text("Address"),
      googlemapIframe: text("Google Maps URL"), links: items("Profile links", group("Link", {
        name: text("Label"), icon: choice("Icon", ["email", "github", "linkedin", "hackerrank"]), link: text("URL"),
      })),
    }),
  } },
];

export function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function newItem(field: Field, siblings: unknown[] = []): unknown {
  switch (field.kind) {
    case "group": return Object.fromEntries(Object.entries(field.fields).map(([key, item]) => [key, newItem(item, siblings)]));
    case "list": return [];
    case "checkbox": return false;
    case "choice": return field.options[0];
    case "id": return 1 + Math.max(0, ...siblings.map((item) => Number(objectValue(item).id) || 0));
    default: return "";
  }
}
