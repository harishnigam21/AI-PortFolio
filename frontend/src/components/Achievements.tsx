"use client";

import { portfolioImage } from "../services/portfolio-image";
import { useEffect, useId, useRef, useState } from "react";
import { HiArrowsPointingOut, HiOutlineAcademicCap, HiXMark } from "react-icons/hi2";
import type { Portfolio } from "../../../backend/src/portfolio-data";
import CardSlider from "./CardSlider";
import LoadingImage from "./LoadingImage";

type Certificate = Portfolio["achievements"]["certificate"][number];
interface AchievementsProps {
  info: Portfolio["achievements"];
}
export default function Achievements({ info }: AchievementsProps) {
  const [more, setMore] = useState(false);
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogTitle = useId();

  useEffect(() => {
    if (certificate && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [certificate]);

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

          {info.description.length > 50 && (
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

        <CardSlider itemName="certificate" className="certificate-slider">
          {info.certificate.map((cert) => cert.image ? (
            <button
              key={cert.id}
              type="button"
              className="portfolio-card certificate-preview"
              aria-label={`Expand certificate for ${cert.name}`}
              aria-haspopup="dialog"
              onClick={() => setCertificate(cert)}
            >
              <LoadingImage
                src={portfolioImage(cert.image, "certificate")}
                className="rounded-lg"
                alt=""
                loading="lazy"
              />
              <span className="certificate-caption">
                {cert.name} <HiArrowsPointingOut aria-hidden="true" />
              </span>
            </button>
          ) : (
            <article key={cert.id} className="portfolio-card certificate-preview">
              <div className="certificate-course rounded-lg">
                <HiOutlineAcademicCap aria-hidden="true" />
              </div>
              <span className="certificate-caption">{cert.name}</span>
              {cert.issuer && <p className="portfolio-muted text-sm px-1">{cert.issuer}</p>}
            </article>
          ))}
        </CardSlider>
      </div>
      <dialog ref={dialog} className="certificate-dialog" aria-labelledby={dialogTitle}
        onClose={() => setCertificate(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
        <div className="certificate-dialog-panel">
          <div className="certificate-dialog-bar">
            <h3 id={dialogTitle}>{certificate?.name}</h3>
            <button type="button" aria-label="Close certificate" onClick={() => dialog.current?.close()}>
              <HiXMark aria-hidden="true" />
            </button>
          </div>
          {certificate?.image && (
            <>
              <LoadingImage className="certificate-dialog-image" src={portfolioImage(certificate.image, "certificate")} alt={`${certificate.name} certificate`} />
              <a className="text-action certificate-original" href={portfolioImage(certificate.image, "certificate")}
                target="_blank" rel="noreferrer">Open original &#8599;</a>
            </>
          )}
        </div>
      </dialog>
    </section>
  );
}
