"use client";

import { useState } from "react";

interface EducationProps {
  info: {
    description: string;
    details: {
      from: string;
      type: string;
      institute: string;
      board: string;
      stream: string;
    }[];
  };
}
export default function Education({ info }: EducationProps) {
  const [more, setMore] = useState(false);
  return (
    <section
      id="education"
      className="portfolio-section education-section"
    >
      <div className="max-w-5xl mx-auto space-y-8">
        <h2 className="section-heading">
          Education
        </h2>
        <div className="min-[480px]:hidden">
          <span className="portfolio-muted text-center lg:text-xl">
            {info.description.slice(0, 50)}
          </span>

          {more && (
            <span className="portfolio-muted text-center lg:text-xl">
              {info.description.slice(50)}
            </span>
          )}

          {info.description.length > 2 && (
            <button type="button" className="text-action" aria-expanded={more} onClick={() => setMore(!more)}>
              {more ? "less" : "more"}...
            </button>
          )}
        </div>
        <div className="hidden min-[480px]:block">
          <span className="portfolio-muted text-center lg:text-xl">
            {info.description}
          </span>
        </div>

        {info.details.map((edu, idx) => (
          <div
            key={idx}
            className="portfolio-card p-6"
          >
            <p>
              <strong>{edu.type}</strong> ({edu.from})
            </p>
            <p>{edu.institute}</p>
            <p>
              {edu.board} — {edu.stream}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
