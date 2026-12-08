"use client";

import { useState } from "react";
import type { Portfolio } from "../../../backend/src/portfolio-data";
import CardSlider from "./CardSlider";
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
          info[activeCategory].length > 0 ? (
            <CardSlider key={activeCategory} itemName="project">
              {info[activeCategory].map((project) => <ProjectCard key={project.title} proj={project} />)}
            </CardSlider>
          ) : <p className="portfolio-muted">No projects in this category yet.</p>
        )}
      </div>
    </section>
  );
}
