import PDFDocument from "pdfkit";
import type { Resume } from "./resume-content.js";

export function generateResumePdf(resume: Resume): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({
      size: "A4",
      margin: 25,
      info: { Title: `${resume.name} - Full Stack Developer Resume`, Author: resume.name },
    });
    const chunks: Buffer[] = [];
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);

    const body = () => document.font("Helvetica").fontSize(11).fillColor("#171717");
    const heading = (title: string) => {
      document.moveDown(0.58).font("Helvetica-Bold").fontSize(15.5).fillColor("#171717").text(title);
      document.moveDown(0.12);
    };
    const line = (value: string) => body().text(value, { lineGap: 0.5 });
    const bullets = (items: string[]) => body().list(items, { indent: 13, textIndent: 14, bulletRadius: 1.3, lineGap: 0.5 });
    const linksLine = (parts: { text: string; link?: string }[]) => {
      parts.forEach(({ text, link }, index) => {
        body().fillColor(link ? "#235779" : "#171717").text(text, {
          link: link ?? null,
          underline: Boolean(link),
          continued: index < parts.length - 1,
        });
      });
    };

    document.font("Helvetica-Bold").fontSize(19).text(resume.name);
    document.fontSize(12).text(resume.headline);
    document.moveDown(0.45);
    line(`Email: ${resume.email} | Mobile: ${resume.phones.join(", ")}`);
    if (resume.location) line(`Location: ${resume.location}`);
    for (const { label, href, text } of resume.profileLinks) {
      linksLine([{ text: `${label}: ` }, { text, link: href }]);
    }

    heading("Career Objective");
    line(resume.objective);
    heading("Summary of Strengths");
    bullets(resume.strengths);
    heading("Education");
    resume.education.forEach(line);
    heading("Experience");
    for (const { role, company, period, points } of resume.experience) {
      document.moveDown(0.25).font("Helvetica-Bold").fontSize(11.5).text(`${role} - ${company} (${period})`);
      bullets(points);
    }
    heading("Certifications / Courses");
    bullets(resume.courses);

    document.addPage();
    document.font("Helvetica-Bold").fontSize(15.5).text("Projects");
    for (const { title, points, liveUrl: live, githubUrl: github } of resume.projects) {
      document.moveDown(0.25).font("Helvetica-Bold").fontSize(11).fillColor("#171717").text(title);
      if (live || github) {
        linksLine([
          ...(live ? [{ text: "Live", link: live }] : []),
          ...(live && github ? [{ text: "  |  " }] : []),
          ...(github ? [{ text: "GitHub", link: github }] : []),
        ]);
      }
      bullets(points);
    }
    heading("Skills");
    bullets(resume.skills.map(({ label, values }) => `${label}: ${values}`));
    document.end();
  });
}
