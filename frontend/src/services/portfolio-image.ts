export type ImageArea = "root" | "certificate" | "website";

export function portfolioImage(value: string, area: ImageArea = "root") {
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) return value;
  if (area === "certificate" && !value.includes("/")) return `/certificates/${value}`;
  if (area === "website" && !value.includes("/")) {
    return `/workedOn/${value}${/\.[a-z0-9]+$/i.test(value) ? "" : ".webp"}`;
  }
  return `/${value}`;
}
