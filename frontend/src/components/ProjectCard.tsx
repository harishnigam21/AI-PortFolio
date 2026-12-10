import { portfolioImage } from "../services/portfolio-image";
import { useId, useState } from "react";
import { HiChevronDown } from "react-icons/hi2";
import type { Portfolio } from "../../../backend/src/portfolio-data";
import { projectLink } from "../services/project-link";
import { githubRepository } from "../services/github";
import ReadmeModal from "./ReadmeModal";
import LoadingImage from "./LoadingImage";

export default function ProjectCard({
  proj,
}: {
  proj: Portfolio["projects"]["MERN"][number];
}) {
  const [openReadme, setOpenReadme] = useState(false);
  const detailsId = useId();
  const hasReadme = Boolean(githubRepository(proj.githubLink));

  return (
    <>
      <article className="portfolio-card project-card">
        <LoadingImage
          className="project-image"
          src={portfolioImage(proj.image)}
          alt=""
          loading="lazy"
        />
        <div className="project-card-body">
          <h3 className="break-all line-clamp-1">{proj.title}</h3>
          <button
            className="project-details-toggle"
            type="button"
            popoverTarget={detailsId}
            aria-label={`Details for ${proj.title}`}
          >
            Details <HiChevronDown aria-hidden="true" />
          </button>
        </div>
      </article>
      <div
        id={detailsId}
        className="project-details"
        popover="auto"
        role="region"
        aria-label={`Details for ${proj.title}`}
      >
        <div
          className="project-details-scroll"
          tabIndex={0}
          role="region"
          aria-label="Description and tech stack"
        >
          {proj.title && <p className="text-xl font-bold">{proj.title}</p>}
          {proj.long && <p className="project-description">{proj.long}</p>}
          {proj.tech && (
            <p className="project-tech">
              <strong>Tech stack</strong> {proj.tech}
            </p>
          )}
        </div>
        <div className="project-links">
          <a href={projectLink(proj.link)} target="_blank" rel="noreferrer">
            Visit project <span aria-hidden="true">&#8599;</span>
          </a>
          {hasReadme && (
            <button
              type="button"
              onClick={(event) => {
                event.currentTarget
                  .closest<HTMLElement>("[popover]")
                  ?.hidePopover();
                setOpenReadme(true);
              }}
            >
              View README <span aria-hidden="true">&#8594;</span>
            </button>
          )}
        </div>
      </div>
      {hasReadme && (
        <ReadmeModal
          repo={proj.githubLink ?? null}
          isOpen={openReadme}
          onClose={() => setOpenReadme(false)}
        />
      )}
    </>
  );
}
