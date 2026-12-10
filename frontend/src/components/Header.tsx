"use client";

import { portfolioImage } from "../services/portfolio-image";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HiOutlineDocumentText } from "react-icons/hi2";
import { list } from "../assets/myFunc/navlist";
import ThemeToggle from "./ThemeToggle";
import LoadingImage from "./LoadingImage";
import ProjectUpdates from "./ProjectUpdates";

export default function Header({
  name,
  image,
}: {
  name: string;
  image: string;
}) {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const header = useRef<HTMLElement>(null);
  const links = list.filter(
    ({ path }) => path !== "#home" && path !== "#contact",
  );

  useEffect(() => {
    let lastY = Math.max(0, window.scrollY);

    function handleScroll() {
      const y = Math.max(0, window.scrollY);
      if (y <= (header.current?.offsetHeight ?? 0)) {
        setHidden(false);
      } else if (Math.abs(y - lastY) < 4) {
        return;
      } else {
        setHidden(y > lastY);
      }
      lastY = y;
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header ref={header} className="site-header" data-hidden={hidden && !open}>
      <div className="site-shell header-inner">
        <a className="brand" href="#home" onClick={() => setOpen(false)}>
          <LoadingImage
            className="brand-image"
            src={portfolioImage(image)}
            alt=""
            width={36}
            height={36}
          />
          <span className="brand-name" title={name}>
            {name}
          </span>
        </a>
        <nav
          id="portfolio-navigation"
          className="site-nav"
          aria-label="Portfolio"
          data-open={open}
        >
          {links.map(({ id, name, path }) => (
            <a key={id} href={path} onClick={() => setOpen(false)}>
              {name}
            </a>
          ))}
          <Link href="/blog" onClick={() => setOpen(false)}>Blog</Link>
          <a
            className="nav-contact"
            href="#contact"
            onClick={() => setOpen(false)}
          >
            Contact <span aria-hidden="true">↗</span>
          </a>
          <Link
            className="mobile-admin-link"
            href="/admin"
            onClick={() => setOpen(false)}
          >
            Admin <span aria-hidden="true">↗</span>
          </Link>
        </nav>
        <div className="header-actions">
          <Link className="header-utility desktop-admin-link" href="/admin">
            Admin <span aria-hidden="true">↗</span>
          </Link>
          <Link
            className="header-utility header-resume-link"
            href="/resume"
            aria-label="View resume"
            title="View resume"
          >
            <HiOutlineDocumentText aria-hidden="true" />
            <span>Resume</span>
          </Link>
          <ProjectUpdates />
          <ThemeToggle />
          <button
            className="menu-toggle"
            type="button"
            aria-expanded={open}
            aria-controls="portfolio-navigation"
            onClick={() => setOpen(!open)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
    </header>
  );
}
