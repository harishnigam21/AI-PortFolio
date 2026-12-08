"use client";

import { useEffect, useRef, useState } from "react";
import { list } from "../assets/myFunc/navlist";
import ThemeToggle from "./ThemeToggle";

export default function Header({ name, image }: { name: string; image: string }) {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const header = useRef<HTMLElement>(null);
  const links = list.filter(({ path }) => path !== "#home" && path !== "#contact");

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
          <img src={`/${image}`} alt="" width={36} height={36} />
          {name}
        </a>
        <nav id="portfolio-navigation" className="site-nav" aria-label="Portfolio" data-open={open}>
          {links.map(({ id, name, path }) => (
            <a key={id} href={path} onClick={() => setOpen(false)}>{name}</a>
          ))}
          <a className="nav-contact" href="#contact" onClick={() => setOpen(false)}>Contact <span aria-hidden="true">↗</span></a>
        </nav>
        <div className="header-actions">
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
