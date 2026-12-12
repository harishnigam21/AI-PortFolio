"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { HiOutlineHandThumbDown, HiOutlineHandThumbUp } from "react-icons/hi2";
import { blogRequest } from "../../../services/blog-activity";
import type { BlogStats, Reaction } from "../../../types/blog";

type Comment = { id: string; author: string; message: string; createdAt: string; parentId?: string; parentAuthor?: string };
type Activity = BlogStats & {
  commentCount: number;
  comments: Comment[];
};

const displayDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export default function BlogActivity({ postId }: { postId: string }) {
  const [activity, setActivity] = useState<Activity>();
  const [busy, setBusy] = useState(false);
  const [author, setAuthor] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState<Comment>();
  const commentInput = useRef<HTMLTextAreaElement>(null);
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
      await blogRequest(`/${postId}/comments`, { id: commentId.current, author, message, parentId: replyTo?.id });
      if (mounted.current) {
        setMessage("");
        setReplyTo(undefined);
        commentId.current = undefined;
      }
    });
  }

  const comments = activity?.comments ?? [];
  const ids = new Set(comments.map(({ id }) => id));
  const replies = new Map<string, Comment[]>();
  for (const comment of [...comments].reverse()) {
    if (!comment.parentId || !ids.has(comment.parentId)) continue;
    const children = replies.get(comment.parentId) ?? [];
    children.push(comment);
    replies.set(comment.parentId, children);
  }

  function renderComment(comment: Comment) {
    const children = replies.get(comment.id);
    return (
      <li key={comment.id}>
        <strong>{comment.author}</strong>
        <time dateTime={comment.createdAt}>{displayDate.format(new Date(comment.createdAt))}</time>
        {comment.parentAuthor && <p className="portfolio-muted">Reply to {comment.parentAuthor}</p>}
        <p>{comment.message}</p>
        <button className="header-utility" type="button" disabled={busy} onClick={() => {
          commentId.current = undefined;
          setReplyTo(comment);
          commentInput.current?.focus();
        }}>Reply<span className="sr-only"> to {comment.author}</span></button>
        {children && <ul>{children.map(renderComment)}</ul>}
      </li>
    );
  }

  return (
    <section className="blog-activity" aria-label="Blog activity">
      {error && <p role="alert">{error}</p>}
      {!activity && !error && <div className="blog-skeleton" role="status"><span className="sr-only">Loading views and comments</span><div className="loading-block blog-skeleton-line" /><div className="loading-block blog-skeleton-body" /></div>}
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
            {replyTo && <p>Replying to <strong>{replyTo.author}</strong>{" "}
              <button type="button" className="header-utility" disabled={busy} onClick={() => {
                commentId.current = undefined;
                setReplyTo(undefined);
              }}>Cancel reply</button>
            </p>}
            <label>Name (optional)<input maxLength={50} autoComplete="nickname" value={author} disabled={busy} onChange={(event) => setAuthor(event.target.value)} /></label>
            <label>{replyTo ? "Reply" : "Comment"}<textarea ref={commentInput} rows={4} required maxLength={1_000} value={message} disabled={busy} onChange={(event) => setMessage(event.target.value)} /></label>
            <button className="portfolio-button primary-button" type="submit" disabled={busy || !message.trim()}>{replyTo ? "Post reply" : "Post comment"}</button>
          </form>
          {activity.commentCount > activity.comments.length && <p className="portfolio-muted">Showing the latest {activity.comments.length} comments.</p>}
          <ul className="blog-comments">
            {comments.filter(({ parentId }) => !parentId || !ids.has(parentId)).map(renderComment)}
          </ul>
        </>
      )}
    </section>
  );
}
