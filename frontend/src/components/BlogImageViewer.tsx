"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { HiOutlineMagnifyingGlassPlus, HiOutlineXMark } from "react-icons/hi2";

type Preview = { src: string; alt: string };
const ImagePreview = createContext<(image: Preview) => void>(() => {});

export default function BlogImageViewer({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [image, setImage] = useState<Preview>();

  return (
    <ImagePreview.Provider value={(preview) => {
      setImage(preview);
      dialog.current?.showModal();
    }}>
      {children}
      <dialog className="blog-image-dialog" ref={dialog} aria-label="Full-size image"
        onClose={() => setImage(undefined)} onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}>
        <div className="blog-image-dialog-content">
          <button type="button" className="header-utility" aria-label="Close image"
            onClick={() => dialog.current?.close()}>
            <HiOutlineXMark aria-hidden="true" />
          </button>
          {image && <img src={image.src} alt={image.alt} />}
          {image?.alt && <p>{image.alt}</p>}
        </div>
      </dialog>
    </ImagePreview.Provider>
  );
}

export function BlogImageTrigger({ src, alt, children, className = "" }: Preview & {
  children: ReactNode;
  className?: string;
}) {
  const show = useContext(ImagePreview);
  return (
    <button type="button" className={`blog-image-trigger ${className}`}
      aria-label={alt ? `View full-size image: ${alt}` : "View full-size image"}
      onClick={() => show({ src, alt })}>
      {children}
      <span className="blog-image-hint" aria-hidden="true"><HiOutlineMagnifyingGlassPlus /><span>View image</span></span>
    </button>
  );
}
