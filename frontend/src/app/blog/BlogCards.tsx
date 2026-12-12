"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  HiOutlineEye,
  HiOutlineHandThumbUp,
  HiOutlineShare,
} from "react-icons/hi2";
import BlogCoverImage from "../../components/BlogCoverImage";
import { blogRequest } from "../../services/blog-activity";
import type { BlogStats, BlogSummary } from "../../types/blog";

const date = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "long",
  timeZone: "Asia/Kolkata",
});

export default function BlogCards({
  posts,
  page,
}: {
  posts: BlogSummary[];
  page: number;
}) {
  const [personalized, setPersonalized] = useState<Map<string, BlogStats>>();
  useEffect(() => {
    if (!posts.length) return;
    const controller = new AbortController();
    void blogRequest(`?page=${page}`, undefined, controller.signal)
      .then(async (response) => {
        const { posts: fresh }: { posts: BlogSummary[] } =
          await response.json();
        if (!controller.signal.aborted)
          setPersonalized(new Map(fresh.map((post) => [post.id, post])));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [page, posts.length]);

  return (
    <ul className="blog-posts">
      {posts.map((post) => (
        <BlogCard
          key={post.id}
          post={post}
          personalized={personalized?.get(post.id)}
        />
      ))}
    </ul>
  );
}

function BlogCard({
  post,
  personalized,
}: {
  post: BlogSummary;
  personalized?: BlogStats;
}) {
  const [saved, setSaved] = useState<BlogStats>();
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const stats = saved ?? personalized ?? post;
  const href = `/blog/${post.id}`;
  const activity = `/${post.id}/activity`;

  async function like() {
    setPending(true);
    setStatus("");
    try {
      const selected =
        saved ??
        personalized ??
        ((await (await blogRequest(activity)).json()) as BlogStats);
      const response = await blogRequest(`${activity}?stats=1`, {
        type: "reaction",
        reaction: selected.reaction === "like" ? null : "like",
      });
      setSaved(await response.json());
    } catch {
      setStatus("Could not update your like.");
    } finally {
      setPending(false);
    }
  }

  async function share() {
    setPending(true);
    setStatus("");
    setManualUrl("");
    const url = new URL(href, window.location.origin).href;
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title: post.title, url });
          setStatus("Share opened.");
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError")
            return;
          await navigator.clipboard.writeText(url);
          setStatus("Link copied.");
        }
      } else {
        await navigator.clipboard.writeText(url);
        setStatus("Link copied.");
      }
      try {
        const response = await blogRequest(`${activity}?stats=1`, {
          type: "share",
        });
        setSaved(await response.json());
      } catch {
        // Sharing has already succeeded.
      }
    } catch {
      setManualUrl(url);
      setStatus("Copy the link below.");
    } finally {
      setPending(false);
    }
  }

  return (
    <li className="blog-card">
      <div className="blog-card-content">
        <time dateTime={post.publishedAt}>
          {date.format(new Date(post.publishedAt))}
        </time>
        <h2 title={post.title} className="line-clamp-2">
          <Link href={href}>{post.title}</Link>
        </h2>
        <div className="blog-card-excerpt">
          <p>{post.summary}</p>
          {post.cover && (
            <Link
              className="blog-card-thumbnail"
              href={href}
              tabIndex={-1}
              aria-hidden="true"
            >
              <BlogCoverImage cover={{ ...post.cover, alt: "" }} />
            </Link>
          )}
        </div>
        <div className="blog-card-actions">
          <span>
            <HiOutlineEye aria-hidden="true" /> {stats.views ?? 0}{" "}
            {stats.views === 1 ? "view" : "views"}
          </span>
          <button
            type="button"
            aria-pressed={stats.reaction === "like"}
            disabled={pending}
            onClick={like}
          >
            <HiOutlineHandThumbUp aria-hidden="true" /> {stats.likes ?? 0}{" "}
            {stats.likes === 1 ? "like" : "likes"}
          </button>
          <button type="button" disabled={pending} onClick={share}>
            <HiOutlineShare aria-hidden="true" /> Share
          </button>
        </div>
        {status && (
          <p className="blog-card-status" role="status">
            {status}
          </p>
        )}
        {manualUrl && (
          <input
            className="blog-share-url"
            aria-label="Post link"
            readOnly
            value={manualUrl}
            onFocus={(event) => event.currentTarget.select()}
          />
        )}
      </div>
    </li>
  );
}
