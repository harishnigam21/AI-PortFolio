import { MdEmail } from "react-icons/md";
import { SiRefinedgithub } from "react-icons/si";
import { TfiLinkedin } from "react-icons/tfi";
import type { Portfolio } from "../../../backend/src/portfolio-data";

const contactIcons = {
  email: MdEmail,
  github: SiRefinedgithub,
  linkedin: TfiLinkedin,
};

interface ContactProps {
  info: Portfolio["contact"];
}
export default function Contact({ info }: ContactProps) {
  return (
    <section
      id="contact"
      className="portfolio-section contact-section"
    >
      <div className="max-w-4xl mx-auto text-center space-y-6">
        <h2 className="section-heading">Contact Me</h2>

        <p className="portfolio-muted lg:text-xl">{info.description}</p>
        <div className="flex gap-4 justify-center">
          {info.links.map((item) => {
            const Icon = contactIcons[item.icon];
            return (
              <a
                key={item.link}
                aria-label={item.name}
                className="contact-icon"
                href={item.link}
                target="_blank"
              >
                <Icon className="text-3xl" />
              </a>
            );
          })}
        </div>

        <div className="space-y-2">
          <p><a className="contact-email" href={`mailto:${info.email}`}>{info.email}</a></p>
          <div className="flex flex-wrap items-center gap-2 justify-center">
            Phone:{" "}
            {info.phone.map((item, index) => (
              <div key={`phone_number_${index}`} className="flex flex-nowrap gap-2">
                <span>{item}</span>
                {index != info.phone.length-1 && <span>,</span>}
              </div>
            ))}
          </div>
          <p>Address: {info.address}</p>
        </div>
      </div>
    </section>
  );
}
