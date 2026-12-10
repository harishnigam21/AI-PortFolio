"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { HiOutlineHandThumbDown, HiOutlineHandThumbUp } from "react-icons/hi2";
import { backendHost } from "../../../services/api";

type Reaction = "like" | "dislike";
type Activity = {
  views: number;
  likes: number;
  dislikes: number;
  reaction: Reaction | null;
  commentCount: number;
  comments: { id: string; author: string; message: string; createdAt: string }[];
};

const storageKey = "portfolio-blog-visitor";
const displayDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
let tabVisitor: string | undefined;

function getVisitor() {
  if (tabVisitor) return tabVisitor;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(stored)) return tabVisitor = stored;
    tabVisitor = crypto.randomUUID();
    localStorage.setItem(storageKey, tabVisitor);
    return tabVisitor;
  } catch {
    return tabVisitor ??= crypto.randomUUID();
  }
}

async function request(path: string, body?: object, signal?: AbortSignal) {
  const headers = new Headers({ "X-Blog-Visitor": getVisitor() });
  if (body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${backendHost.replace(/\/+$/, "")}/api/blog/${path}`, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    headers,
    cache: "no-store",
    signal: AbortSignal.any([AbortSignal.timeout(6_000), ...(signal ? [signal] : [])]),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.detail || "Blog activity is temporarily unavailable.");
  }
  return response;
}

export default function BlogActivity({ postId }: { postId: string }) {
  const [activity, setActivity] = useState<Activity>();
  const [busy, setBusy] = useState(false);
  const [author, setAuthor] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const commentId = useRef<string | undefined>(undefined);
  const mounted = useRef(false);
  const activityPath = `${postId}/activity`;

  useEffect(() => {
    const controller = new AbortController();
    mounted.current = true;
    async function load() {
      try {
        await request(activityPath, { type: "view" }, controller.signal);
        const response = await request(activityPath, undefined, controller.signal);
        const data: Activity = await response.json();
        if (!controller.signal.aborted) setActivity(data);
      } catch {
        if (!controller.signal.aborted) setError("Could not load blog activity. Reload the page to retry.");
      }
    }
    void load();
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [activityPath]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      const data: Activity = await (await request(activityPath)).json();
      if (mounted.current) setActivity(data);
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : "Could not save your activity.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  function react(reaction: Reaction) {
    void perform(async () => {
      await request(activityPath, { type: "reaction", reaction: activity?.reaction === reaction ? null : reaction });
    });
  }

  function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    commentId.current ??= crypto.randomUUID();
    void perform(async () => {
      await request(`${postId}/comments`, { id: commentId.current, author, message });
      if (mounted.current) {
        setMessage("");
        commentId.current = undefined;
      }
    });
  }

  return (
    <section className="blog-activity" aria-labelledby="blog-comments">
      {error && <p role="alert">{error}</p>}
      {!activity && !error && <p role="status">Loading views and comments…</p>}
      {activity && (
        <>
          <div className="blog-reactions">
            <p>{activity.views} {activity.views === 1 ? "view" : "views"}</p>
            <button className="header-utility" type="button" aria-pressed={activity.reaction === "like"} onClick={() => react("like")} disabled={busy}>
              <HiOutlineHandThumbUp aria-hidden="true" /> Like ({activity.likes})
            </button>
            <button className="header-utility" type="button" aria-pressed={activity.reaction === "dislike"} onClick={() => react("dislike")} disabled={busy}>
              <HiOutlineHandThumbDown aria-hidden="true" /> Dislike ({activity.dislikes})
            </button>
          </div>
          <h2 id="blog-comments">Comments ({activity.commentCount})</h2>
          <form className="blog-form" onSubmit={addComment}>
            <label>Name (optional)<input maxLength={50} autoComplete="nickname" value={author} disabled={busy} onChange={(event) => setAuthor(event.target.value)} /></label>
            <label>Comment<textarea rows={4} required maxLength={1_000} value={message} disabled={busy} onChange={(event) => setMessage(event.target.value)} /></label>
            <button className="portfolio-button primary-button" type="submit" disabled={busy || !message.trim()}>Post comment</button>
          </form>
          {activity.commentCount > activity.comments.length && <p className="portfolio-muted">Showing the latest {activity.comments.length} comments.</p>}
          <ul className="blog-comments">
            {activity.comments.map((comment) => (
              <li key={comment.id}>
                <strong>{comment.author}</strong>
                <time dateTime={comment.createdAt}>{displayDate.format(new Date(comment.createdAt))}</time>
                <p>{comment.message}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
