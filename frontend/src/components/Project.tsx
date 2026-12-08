"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Portfolio } from "../../../backend/src/portfolio-data";
import ProjectCard from "./ProjectCard";

export default function Project({ info }: { info: Portfolio["projects"] }) {
  const [selection, setSelection] = useState<Portfolio["projects"]["category"][number]>();
  const activeCategory = selection && info.category.includes(selection) ? selection : info.category[0];

  return (
    <section id="projects" className="portfolio-section project-section">
      <div className="site-shell">
        <div className="project-heading">
          <div>
            <h2 className="section-heading">Selected projects</h2>
            <p className="project-intro">{info.description}</p>
          </div>
          <div className="project-filters" role="group" aria-label="Filter projects by stack">
            {info.category.map((category) => (
              <button key={category} type="button" aria-pressed={activeCategory === category}
                onClick={() => setSelection(category)}>
                {category}
              </button>
            ))}
          </div>
        </div>
        {activeCategory && (
          <ProjectCollection key={activeCategory} projects={info[activeCategory]} />
        )}
      </div>
    </section>
  );
}

function ProjectCollection({ projects }: { projects: Portfolio["projects"]["MERN"] }) {
  const [showAll, setShowAll] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: true });
  const track = useRef<HTMLDivElement>(null);
  const trackId = useId();

  useEffect(() => {
    const element = track.current;
    if (!element || showAll) return;

    const updateEdges = () => {
      const start = element.scrollLeft <= 1;
      const end = element.scrollWidth - element.clientWidth - element.scrollLeft <= 1;
      setEdges((previous) => previous.start === start && previous.end === end ? previous : { start, end });
    };

    const observer = new ResizeObserver(updateEdges);
    observer.observe(element);
    element.addEventListener("scroll", updateEdges, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", updateEdges);
    };
  }, [showAll]);

  function move(direction: -1 | 1) {
    const element = track.current;
    if (!element) return;
    const [first, second] = element.querySelectorAll(":scope > .project-card");
    if (!first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const position = element.scrollLeft / step;
    const target = direction === 1 ? Math.floor(position + 0.01) + 1 : Math.ceil(position - 0.01) - 1;
    element.scrollTo({ left: target * step });
  }

  if (projects.length === 0) return <p className="portfolio-muted">No projects in this category yet.</p>;

  return (
    <>
      {projects.length > 1 && (
        <div className="project-toolbar">
          {!showAll && (
            <div className="project-arrows" role="group" aria-label="Project slider controls">
              <button type="button" aria-label="Previous project" aria-controls={trackId}
                disabled={edges.start} onClick={() => move(-1)}>←</button>
              <button type="button" aria-label="Next project" aria-controls={trackId}
                disabled={edges.end} onClick={() => move(1)}>→</button>
            </div>
          )}
          <button type="button" className="project-view-toggle" aria-controls={trackId}
            onClick={() => setShowAll(!showAll)}>
            {showAll ? "Back to slider" : "Show all projects"}
          </button>
        </div>
      )}
      <div id={trackId} ref={track} className={showAll ? "project-grid" : "project-slider"}
        role="region" aria-label={showAll ? "All projects in this category" : "Project slider"}
        tabIndex={showAll || projects.length < 2 ? undefined : 0}>
        {projects.map((project) => <ProjectCard key={project.title} proj={project} />)}
      </div>
    </>
  );
}
