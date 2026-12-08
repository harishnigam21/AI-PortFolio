"use client";

import { useEffect, useState } from "react";
import type { Portfolio } from "../../../backend/src/portfolio-data";

interface AboutProps {
  info: Portfolio["about"];
}
export default function About({ info }: AboutProps) {
  const [more, setMore] = useState(false);
  const [greeting, setGreeting] = useState("");

  useEffect(() => {
    const hour = new Date().getHours();
    const greeting = hour >= 4 && hour < 12 ? "Good Morning"
      : hour >= 12 && hour < 16 ? "Good Afternoon"
      : hour >= 16 && hour < 22 ? "Good Evening"
      : "Welcome";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGreeting(greeting);
  }, []);

  const introduction = greeting ? `Hello! ${greeting}, ` : "Hello! ";
  return (
    <section
      id="about"
      className="portfolio-section about-section"
    >
      <div className="max-w-5xl mx-auto space-y-8">
        <h2 className="section-heading">
          About Me
        </h2>
        {info.summary && <p className="portfolio-muted leading-relaxed lg:text-xl">{info.summary}</p>}

        <div className="min-[480px]:hidden flex flex-col gap-8">
          {info.description.slice(0, 2).map((para, index) => (
            <p key={index} className="portfolio-muted leading-relaxed lg:text-xl">
              {index === 0 && introduction}{para}
            </p>
          ))}

          {more &&
            info.description.slice(2).map((para, index) => (
              <p
                key={index}
                className="portfolio-muted leading-relaxed lg:text-xl"
              >
                {para}
              </p>
            ))}

          {info.description.length > 2 && (
            <button type="button" className="text-action" aria-expanded={more} onClick={() => setMore(!more)}>
              Show {more ? "less" : "more"}
            </button>
          )}
        </div>
        <div className="hidden min-[480px]:flex flex-col gap-8">
          {info.description.map((para, index) => (
            <p key={index} className="portfolio-muted leading-relaxed lg:text-xl">
              {index === 0 && introduction}{para}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
