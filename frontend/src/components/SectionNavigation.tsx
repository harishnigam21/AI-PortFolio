"use client";

import { useEffect } from "react";

const scrollKeys = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

export default function SectionNavigation() {
  useEffect(() => {
    const site = document.querySelector<HTMLElement>(".portfolio-site");
    if (!site) return;

    let frame = 0;
    const cancel = () => cancelAnimationFrame(frame);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function glide(target: HTMLElement, hash: string) {
      cancel();
      const from = window.scrollY;
      const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      const pageBottom = document.documentElement.scrollHeight - window.innerHeight;
      const to = hash === "#home"
        ? 0
        : Math.max(0, Math.min(pageBottom, from + target.getBoundingClientRect().top - margin));
      const distance = to - from;
      const duration = reducedMotion.matches
        ? Math.min(720, Math.max(320, Math.abs(distance) * 0.18))
        : Math.min(2_600, Math.max(700, 460 + Math.abs(distance) * 0.4));
      const started = performance.now();

      const step = (now: number) => {
        const progress = Math.max(0, Math.min(1, (now - started) / duration));
        const eased = progress * progress * (3 - 2 * progress);
        window.scrollTo({ top: from + distance * eased, behavior: "instant" });
        if (progress < 1 && Math.abs(distance) > 1) {
          frame = requestAnimationFrame(step);
          return;
        }

        if (window.location.hash !== hash) window.history.pushState(null, "", hash);
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      };

      frame = requestAnimationFrame(step);
    }

    function navigate(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0
        || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        || !(event.target instanceof Element)) return;

      const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
      if (!link || link.target || link.hasAttribute("download")) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;

      event.preventDefault();
      glide(target, link.hash);
    }

    const initialFrame = requestAnimationFrame(() => {
      const root = document.documentElement;
      const hash = root.dataset.initialSection;
      if (!hash) return;
      delete root.dataset.initialSection;
      window.history.replaceState(null, "", hash);
      const target = document.getElementById(hash.slice(1));
      if (target) glide(target, hash);
    });

    const cancelOnKey = (event: KeyboardEvent) => {
      if (scrollKeys.has(event.key)) cancel();
    };
    site.addEventListener("click", navigate);
    window.addEventListener("wheel", cancel, { passive: true });
    window.addEventListener("touchstart", cancel, { passive: true });
    window.addEventListener("keydown", cancelOnKey);
    window.addEventListener("popstate", cancel);
    reducedMotion.addEventListener("change", cancel);
    return () => {
      cancel();
      cancelAnimationFrame(initialFrame);
      site.removeEventListener("click", navigate);
      window.removeEventListener("wheel", cancel);
      window.removeEventListener("touchstart", cancel);
      window.removeEventListener("keydown", cancelOnKey);
      window.removeEventListener("popstate", cancel);
      reducedMotion.removeEventListener("change", cancel);
    };
  }, []);

  return null;
}
