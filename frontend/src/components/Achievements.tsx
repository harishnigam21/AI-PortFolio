"use client";

import { useState } from "react";

interface Certificate {
  id: number;
  name: string;
  image: string;
}
interface AchievementsProps {
  info: {
    description: string;
    certificate: Certificate[];
  };
}
export default function Achievements({ info }: AchievementsProps) {
  const [more, setMore] = useState(false);
  return (
    <section
      id="achievements"
      className="portfolio-section achievements-section"
    >
      <div className="max-w-6xl mx-auto space-y-8">
        <h2 className="section-heading">
          Achievements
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

        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 gap-8">
          {info.certificate.map((cert) => (
            <div
              key={cert.id}
              className="portfolio-card p-4"
            >
              <img
                src={`/certificates/${cert.image}`}
                className="rounded-lg"
              />
              <p className="mt-3 text-center">{cert.name}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
