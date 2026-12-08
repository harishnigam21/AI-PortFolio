interface ExperienceProps {
  info: {
    role: string;
    company: string;
    period: string;
    points: string[];
  }[];
}
export default function Experience({ info }:ExperienceProps) {
  return (
    <section id="experience" className="portfolio-section experience-section">
      <div className="max-w-5xl mx-auto space-y-10">
        <h2 className="section-heading">Experience</h2>
        {info.map((exp, idx) => (
          <div
            key={idx}
            className="portfolio-card p-6"
          >
            <h3 className="text-xl font-semibold">
              {exp.role} — <span className="portfolio-accent">{exp.company}</span>
            </h3>
            <p className="text-sm portfolio-muted mb-3">{exp.period}</p>

            <ul className="list-disc list-inside portfolio-muted space-y-2">
              {exp.points.map((point, i) => (
                <li key={i}>{point}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
