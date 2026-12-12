import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReadmeViewer from "../../../components/ReadmeViewer";
import BlogCoverImage from "../../../components/BlogCoverImage";
import BlogImageViewer, { BlogImageTrigger } from "../../../components/BlogImageViewer";
import type { BlogCover } from "../../../types/blog";
import { backendUrl } from "../../../services/portfolio";
import BlogActivity from "./BlogActivity";

type BlogPost = { id: string; title: string; summary: string; content: string; publishedAt: string; cover?: BlogCover };
type Props = { params: Promise<{ id: string }> };
const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });

async function getPost(id: string): Promise<BlogPost | null> {
  if (!/^[a-f0-9-]{36}$/i.test(id)) return null;
  const response = await fetch(backendUrl(`/api/blog/${id}`), {
    cache: "no-store", signal: AbortSignal.timeout(5_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load blog post");
  return response.json();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).id).catch(() => null);
  return post ? { title: post.title, description: post.summary } : {};
}

export default async function PostPage({ params }: Props) {
  const post = await getPost((await params).id).catch(() => undefined);
  if (post === null) notFound();
  if (!post) return <main className="site-shell blog-page"><p role="status">This post is temporarily unavailable.</p></main>;

  return (
    <main className="site-shell blog-page">
      <Link href="/blog" className="blog-back">← All posts</Link>
      <article>
        <header className="blog-article-heading">
          <time dateTime={post.publishedAt}>{date.format(new Date(post.publishedAt))}</time>
          <h1 className="section-heading">{post.title}</h1>
          <p>{post.summary}</p>
        </header>
        <BlogImageViewer>
          {post.cover && (
            <BlogImageTrigger src={post.cover.url} alt={post.cover.alt} className="blog-cover-trigger">
              <BlogCoverImage cover={post.cover} wide />
            </BlogImageTrigger>
          )}
          <ReadmeViewer content={post.content} viewImages />
        </BlogImageViewer>
      </article>
      <BlogActivity key={post.id} postId={post.id} />
    </main>
  );
}
