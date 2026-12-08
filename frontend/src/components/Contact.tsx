import { MdEmail } from "react-icons/md";
import { FaWhatsapp } from "react-icons/fa";
import { HiOutlinePhone } from "react-icons/hi2";
import { SiHackerrank, SiRefinedgithub } from "react-icons/si";
import { TfiLinkedin } from "react-icons/tfi";
import type { Portfolio } from "../../../backend/src/portfolio-data";

const contactIcons = {
  email: MdEmail,
  github: SiRefinedgithub,
  linkedin: TfiLinkedin,
  hackerrank: SiHackerrank,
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
          <ul className="contact-phones" aria-label="Phone numbers">
            {info.phone.map((number) => {
              const digits = number.replace(/\D/g, "");
              const callingNumber = number.trim().startsWith("+") ? `+${digits}` : digits;
              return (
                <li key={number} className="contact-phone">
                  <a href={`tel:${callingNumber}`} aria-label={`Call ${number}`}>
                    <HiOutlinePhone aria-hidden="true" /> {number}
                  </a>
                  <a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer"
                    aria-label={`Chat on WhatsApp at ${number}`}>
                    <FaWhatsapp aria-hidden="true" /> WhatsApp
                  </a>
                </li>
              );
            })}
          </ul>
          <p>Address: {info.address}</p>
        </div>
      </div>
    </section>
  );
}
