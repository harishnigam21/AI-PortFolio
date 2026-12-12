import PDFDocument from "pdfkit";
import type { Resume } from "./resume-content.js";

// GitHub mark from Simple Icons.
const githubIcon = "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";
const externalIcon = "M13 3h8v8M21 3l-9 9M10 4H4v16h16v-6";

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
    const linksLine = (parts: { text: string; link?: string }[], italic = false) => {
      parts.forEach(({ text, link }, index) => {
        body().font(italic ? "Helvetica-Oblique" : "Helvetica").fillColor(link ? "#235779" : "#171717").text(text, {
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
    for (const { title, points, liveUrl, githubUrl } of resume.projects) {
      const icons = [
        ...(liveUrl ? [{ url: liveUrl, path: externalIcon, filled: false }] : []),
        ...(githubUrl ? [{ url: githubUrl, path: githubIcon, filled: true }] : []),
      ];
      const right = document.page.width - document.page.margins.right;
      const width = right - document.page.margins.left - icons.length * 19;
      document.moveDown(0.35).font("Helvetica-Bold").fontSize(11).fillColor("#171717");
      if (document.y + document.heightOfString(title, { width }) + 14 > document.page.height - document.page.margins.bottom) {
        document.addPage();
      }
      const y = document.y;
      document.text(title, { width });
      icons.forEach(({ url, path, filled }, index) => {
        const x = right - (icons.length - index) * 17;
        document.save().translate(x, y + 1).scale(0.5);
        if (filled) document.path(path).fill("#235779");
        else document.path(path).lineWidth(2).stroke("#235779");
        document.restore().link(x - 2, y, 16, 15, url);
      });
      if (points.length) bullets(points);
    }
    if (resume.moreProjects) {
      document.moveDown(0.45);
      linksLine([
        { text: "For project details and more work, visit " },
        { text: "my portfolio", link: resume.moreProjects.url },
        { text: "." },
      ], true);
    }
    heading("Skills");
    bullets(resume.skills.map(({ label, values }) => `${label}: ${values}`));
    document.end();
  });
}
