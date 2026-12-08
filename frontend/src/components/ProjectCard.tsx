import { useId, useState } from "react";
import { HiChevronDown } from "react-icons/hi2";
import type { Portfolio } from "../../../backend/src/portfolio-data";
import { projectLink } from "../services/project-link";
import ReadmeModal from "./ReadmeModal";

export default function ProjectCard({ proj }: { proj: Portfolio["projects"]["MERN"][number] }) {
  const [openReadme, setOpenReadme] = useState(false);
  const detailsId = useId();

  return (
    <>
      <article className="portfolio-card project-card">
        <div className="project-image">
          <img src={`/${proj.image}`} alt="" loading="lazy" />
        </div>
        <div className="project-card-body">
          <h3>{proj.title}</h3>
          <button className="project-details-toggle" type="button" popoverTarget={detailsId}
            aria-label={`Details for ${proj.title}`}>
            Details <HiChevronDown aria-hidden="true" />
          </button>
        </div>
      </article>
      <div id={detailsId} className="project-details" popover="auto" role="region"
        aria-label={`Details for ${proj.title}`}>
        <div className="project-details-scroll" tabIndex={0} role="region" aria-label="Description and tech stack">
          <p>{proj.short}</p>
          {proj.long && <p className="project-description">{proj.long}</p>}
          {proj.tech && <p className="project-tech"><strong>Tech stack</strong> {proj.tech}</p>}
        </div>
        <div className="project-links">
          <a href={projectLink(proj.link)} target="_blank" rel="noreferrer">Visit project <span aria-hidden="true">&#8599;</span></a>
          {proj.githubLink && (
            <button type="button" onClick={(event) => {
              event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
              setOpenReadme(true);
            }}>
              View README <span aria-hidden="true">&#8594;</span>
            </button>
          )}
        </div>
      </div>
      {proj.githubLink && (
        <ReadmeModal repo={proj.githubLink} isOpen={openReadme} onClose={() => setOpenReadme(false)} />
      )}
    </>
  );
}
