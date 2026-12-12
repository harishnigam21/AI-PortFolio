import type { Metadata } from "next";
import Link from "next/link";
import { HiOutlineArrowDownTray, HiOutlineArrowTopRightOnSquare } from "react-icons/hi2";
import { SiGithub } from "react-icons/si";
import type { Resume } from "../../../../backend/src/resume-content";
import { backendUrl } from "../../services/portfolio";
import ProjectUpdates from "../../components/ProjectUpdates";
import "./resume.css";

export const metadata: Metadata = {
  title: "Resume | Harish Nigam",
  description: "View and download Harish Nigam’s full stack developer resume.",
};

export default async function ResumePage() {
  const response = await fetch(backendUrl("/api/resume"), { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Resume API returned HTTP ${response.status}`);
  const resume: Resume = await response.json();

  return (
    <main className="resume-page">
      <div className="resume-toolbar">
        <Link className="portfolio-button secondary-button" href="/">&#8592; Back to portfolio</Link>
        <ProjectUpdates />
        <a className="portfolio-button primary-button" href="/resume/download" download="Harish-Nigam-Resume.pdf">
          <HiOutlineArrowDownTray aria-hidden="true" /> Download PDF
        </a>
      </div>

      <article className="resume-document">
        <h1>{resume.name}</h1>
        <p className="resume-role">{resume.headline}</p>
        <address>
          <p>Email: <a href={`mailto:${resume.email}`}>{resume.email}</a> | Mobile: {resume.phones.join(", ")}</p>
          {resume.location && <p>Location: {resume.location}</p>}
          {resume.profileLinks.map(({ label, href, text }) => <p key={label}>{label}: <a href={href}>{text}</a></p>)}
        </address>

        <section>
          <h2>Career Objective</h2>
          <p>{resume.objective}</p>
        </section>
        <section>
          <h2>Summary of Strengths</h2>
          <ul>{resume.strengths.map((strength) => <li key={strength}>{strength}</li>)}</ul>
        </section>
        <section>
          <h2>Education</h2>
          {resume.education.map((entry) => <p key={entry}>{entry}</p>)}
        </section>
        <section>
          <h2>Experience</h2>
          {resume.experience.map(({ role, company, period, points }) => (
            <div className="resume-entry" key={`${company}-${period}`}>
              <h3>{role} - {company} ({period})</h3>
              <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>
            </div>
          ))}
        </section>
        <section>
          <h2>Certifications / Courses</h2>
          <ul>{resume.courses.map((course) => <li key={course}>{course}</li>)}</ul>
        </section>
      </article>

      <article className="resume-document">
        <h2>Projects</h2>
        {resume.projects.map(({ title, liveUrl, githubUrl, points }) => (
          <div className="resume-entry" key={githubUrl ?? liveUrl ?? title}>
            <div className="resume-project-heading">
              <h3>{title}</h3>
              {(liveUrl || githubUrl) && <div className="resume-project-links">
                {liveUrl && <a href={liveUrl} aria-label={`Live site for ${title}`} title="Live site"><HiOutlineArrowTopRightOnSquare aria-hidden="true" /></a>}
                {githubUrl && <a href={githubUrl} aria-label={`GitHub repository for ${title}`} title="GitHub"><SiGithub aria-hidden="true" /></a>}
              </div>}
            </div>
            {points.length > 0 && <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>}
          </div>
        ))}
        {resume.projects.length > 0 && <p className="resume-project-note"><em>For project details and more work, visit <a href={resume.moreProjects?.url ?? "/#projects"}>my portfolio</a>.</em></p>}
        <section>
          <h2>Skills</h2>
          <ul>{resume.skills.map(({ label, values }) => <li key={label}><strong>{label}:</strong> {values}</li>)}</ul>
        </section>
      </article>
    </main>
  );
}
