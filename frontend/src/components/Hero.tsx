import { portfolioImage } from "../services/portfolio-image";
import type { Portfolio } from "../../../backend/src/portfolio-data";
import LoadingImage from "./LoadingImage";

export default function Hero({ info, img }: { info: Portfolio["about"]; img: string }) {
  const [role, ...specialties] = info.title.split(/\s+[—–-]\s+/);
  const name = info.name.trim();
  const lastSpace = name.lastIndexOf(" ");

  return (
    <section id="home" className="portfolio-hero">
      <div className="site-shell hero-grid">
        <div className="hero-copy">
          <p className="hero-role">{role}</p>
          <h1>
            {lastSpace === -1 ? name : <>{name.slice(0, lastSpace)} <em>{name.slice(lastSpace + 1)}</em></>}
          </h1>
          <p className="hero-tagline">{info.tagline}</p>
          <div className="hero-actions">
            <a className="portfolio-button primary-button" href="#projects">View projects <span aria-hidden="true">↘</span></a>
            <a className="portfolio-button secondary-button" href="#contact">Contact me <span aria-hidden="true">↗</span></a>
          </div>
          {specialties.length > 0 && <p className="hero-specialties">{specialties.join(" — ").split("|").map((item) => item.trim()).join(" · ")}</p>}
        </div>
        <figure className="hero-portrait">
          <LoadingImage className="portrait-image" src={portfolioImage(img)} alt={`Portrait of ${name}`} fetchPriority="high" />
        </figure>
      </div>
    </section>
  );
}
