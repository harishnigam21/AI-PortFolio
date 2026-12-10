"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { HiOutlineHandThumbDown, HiOutlineHandThumbUp } from "react-icons/hi2";
import { blogRequest } from "../../../services/blog-activity";
import type { BlogStats, Reaction } from "../../../types/blog";

type Activity = BlogStats & {
  commentCount: number;
  comments: { id: string; author: string; message: string; createdAt: string }[];
};

const displayDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export default function BlogActivity({ postId }: { postId: string }) {
  const [activity, setActivity] = useState<Activity>();
  const [busy, setBusy] = useState(false);
  const [author, setAuthor] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const commentId = useRef<string | undefined>(undefined);
  const mounted = useRef(false);
  const activityPath = `/${postId}/activity`;

  useEffect(() => {
    const controller = new AbortController();
    mounted.current = true;
    async function load() {
      try {
        await blogRequest(activityPath, { type: "view" }, controller.signal);
        const response = await blogRequest(activityPath, undefined, controller.signal);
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
      const data: Activity = await (await blogRequest(activityPath)).json();
      if (mounted.current) setActivity(data);
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : "Could not save your activity.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  function react(reaction: Reaction) {
    void perform(async () => {
      await blogRequest(activityPath, { type: "reaction", reaction: activity?.reaction === reaction ? null : reaction });
    });
  }

  function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    commentId.current ??= crypto.randomUUID();
    void perform(async () => {
      await blogRequest(`/${postId}/comments`, { id: commentId.current, author, message });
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
