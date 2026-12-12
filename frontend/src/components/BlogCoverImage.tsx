import type { CSSProperties } from "react";
import type { BlogCover } from "../types/blog";
import LoadingImage from "./LoadingImage";

export default function BlogCoverImage({ cover, wide = false }: { cover: BlogCover; wide?: boolean }) {
  const image = cover.url.replace("/image/upload/", `/image/upload/f_auto,q_auto,w_${wide ? 1500 : 900}/`);
  const style = { "--blog-cover-position": `${cover.x}% ${cover.y}%` } as CSSProperties;
  return (
    <span className={`blog-cover${wide ? " blog-cover-wide" : ""}`} style={style}>
      <LoadingImage src={image} alt={cover.alt} loading={wide ? "eager" : "lazy"} />
    </span>
  );
}
