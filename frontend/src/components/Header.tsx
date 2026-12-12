"use client";

import { portfolioImage } from "../services/portfolio-image";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HiOutlineBars3, HiOutlineDocumentText, HiOutlineXMark } from "react-icons/hi2";
import { list } from "../assets/myFunc/navlist";
import ThemeToggle from "./ThemeToggle";
import LoadingImage from "./LoadingImage";
import ProjectUpdates from "./ProjectUpdates";
import SubscribeButton from "./SubscribeButton";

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
  const navigation = useRef<HTMLDialogElement>(null);

  function closeNavigation() {
    navigation.current?.close();
  }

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
        <a className="brand" href="#home">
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
        <nav className="site-nav" aria-label="Primary">
          <a href="#projects">Projects</a>
          <a href="#about">About</a>
          <Link href="/blog">Blog</Link>
          <a href="#contact">Contact</a>
        </nav>
        <div className="header-actions">
          <SubscribeButton />
          <ProjectUpdates />
          <button
            className="header-utility menu-toggle"
            type="button"
            aria-expanded={open}
            aria-controls="portfolio-navigation"
            aria-haspopup="dialog"
            aria-label="Open navigation"
            title="Open navigation"
            onClick={() => {
              navigation.current?.showModal();
              setOpen(true);
            }}
          >
            <HiOutlineBars3 aria-hidden="true" />
          </button>
        </div>
      </div>
      <dialog
        ref={navigation}
        id="portfolio-navigation"
        className="header-drawer"
        aria-labelledby="portfolio-navigation-title"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.currentTarget === event.target) closeNavigation();
        }}
      >
        <div className="header-drawer-content">
          <div className="header-drawer-heading">
            <h2 id="portfolio-navigation-title">Menu</h2>
            <button className="header-utility menu-toggle" type="button" aria-label="Close navigation" onClick={closeNavigation}>
              <HiOutlineXMark aria-hidden="true" />
            </button>
          </div>
          <nav className="header-drawer-links" aria-label="Portfolio sections">
            {list.map(({ id, name, path }) => <a key={id} href={path} onClick={closeNavigation}>{name}</a>)}
            <Link href="/blog" onClick={closeNavigation}>Blog</Link>
          </nav>
          <div className="header-drawer-tools">
            <Link className="header-utility" href="/resume" onClick={closeNavigation}>
              <HiOutlineDocumentText aria-hidden="true" /> Resume
            </Link>
            <Link className="header-utility" href="/admin" onClick={closeNavigation}>Admin</Link>
            <ThemeToggle />
          </div>
        </div>
      </dialog>
    </header>
  );
}
