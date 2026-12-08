import { portfolioImage } from "../services/portfolio-image";
import { projectLink } from "../services/project-link";
import LoadingImage from "./LoadingImage";

interface WorkedOnProps {
  info: {
    id: number;
    image: string;
    link: string;
  }[];
}
export default function WorkedOn({ info }: WorkedOnProps) {
  return (
    <section className="portfolio-section workedon-section">
      <div className="max-w-6xl mx-auto">
        <h2 className="section-heading mb-10">
          Client websites
        </h2>
        <div className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-6">
          {info.map((item) => (
            <a
              key={item.id}
              href={projectLink(item.link)}
              target="_blank"
              rel="noreferrer"
              className="portfolio-card overflow-hidden"
            >
              <LoadingImage
                src={portfolioImage(item.image, "website")}
                className="aspect-5/3" alt={item.image} loading="lazy"
              />
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
