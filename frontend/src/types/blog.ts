export type Reaction = "like" | "dislike";

export interface BlogCover {
  url: string;
  alt: string;
  x: number;
  y: number;
}

export interface BlogStats {
  views: number;
  likes: number;
  dislikes: number;
  shares: number;
  reaction: Reaction | null;
}

export interface BlogSummary extends BlogStats {
  id: string;
  title: string;
  summary: string;
  publishedAt: string;
  cover?: BlogCover;
}
