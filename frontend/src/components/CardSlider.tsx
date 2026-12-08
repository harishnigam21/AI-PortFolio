"use client";

import { Children, useEffect, useId, useRef, useState, type ReactNode } from "react";

interface CardSliderProps {
  children: ReactNode;
  itemName: string;
  className?: string;
}

export default function CardSlider({ children, itemName, className = "" }: CardSliderProps) {
  const count = Children.count(children);
  const [showAll, setShowAll] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: true });
  const track = useRef<HTMLDivElement>(null);
  const trackId = useId();

  useEffect(() => {
    const element = track.current;
    if (!element || showAll) return;

    const updateEdges = () => {
      const start = element.scrollLeft <= 1;
      const end = element.scrollWidth - element.clientWidth - element.scrollLeft <= 1;
      setEdges((previous) => previous.start === start && previous.end === end ? previous : { start, end });
    };

    const observer = new ResizeObserver(updateEdges);
    observer.observe(element);
    element.addEventListener("scroll", updateEdges, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", updateEdges);
    };
  }, [count, showAll]);

  function move(direction: -1 | 1) {
    const element = track.current;
    if (!element) return;
    const [first, second] = element.children;
    if (!first || !second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const position = element.scrollLeft / step;
    const target = direction === 1 ? Math.floor(position + 0.01) + 1 : Math.ceil(position - 0.01) - 1;
    element.scrollTo({ left: target * step });
  }

  if (count === 0) return null;

  return (
    <>
      {count > 1 && (
        <div className="card-slider-toolbar">
          {!showAll && (
            <div className="card-slider-arrows" role="group" aria-label={`${itemName} slider controls`}>
              <button type="button" aria-label={`Previous ${itemName}`} aria-controls={trackId}
                disabled={edges.start} onClick={() => move(-1)}>←</button>
              <button type="button" aria-label={`Next ${itemName}`} aria-controls={trackId}
                disabled={edges.end} onClick={() => move(1)}>→</button>
            </div>
          )}
          <button type="button" className="card-slider-view-toggle" aria-controls={trackId}
            onClick={() => setShowAll(!showAll)}>
            {showAll ? "Back to slider" : `Show all ${itemName}s`}
          </button>
        </div>
      )}
      <div id={trackId} ref={track} className={`${showAll ? "card-grid" : "card-slider"} ${className}`}
        role="region" aria-label={showAll ? `All ${itemName}s` : `${itemName} slider`}
        tabIndex={showAll || count < 2 ? undefined : 0}>
        {Children.map(children, (child) => <div className="card-slider-item">{child}</div>)}
      </div>
    </>
  );
}
