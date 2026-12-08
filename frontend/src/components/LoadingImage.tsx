"use client";

import { useCallback, useState, type ComponentPropsWithoutRef } from "react";

type Props = Pick<ComponentPropsWithoutRef<"img">, "loading" | "fetchPriority" | "width" | "height">
  & { src?: string; alt: string; className?: string };

type ImageState = "loading" | "ready" | "unavailable";

export default function LoadingImage(props: Props) {
  return <ImageFrame key={props.src} {...props} />;
}

function ImageFrame({ src, alt, className, ...imageProps }: Props) {
  const [state, setState] = useState<ImageState>(src ? "loading" : "unavailable");
  const checkCachedImage = useCallback((image: HTMLImageElement | null) => {
    if (!image?.complete) return;
    if (image.naturalWidth > 0) setState("ready");
    else if (image.currentSrc) setState("unavailable");
  }, []);

  return (
    <span className={`portfolio-image-frame ${className ?? ""}`} data-image-state={state}>
      {src && (
        <img
          {...imageProps}
          src={src}
          alt={alt}
          ref={checkCachedImage}
          onLoad={() => setState("ready")}
          onError={() => setState("unavailable")}
        />
      )}
      <span className="portfolio-image-placeholder" aria-hidden="true" />
      {state === "unavailable" && <span className="portfolio-image-unavailable">Image unavailable</span>}
    </span>
  );
}
