"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  HiOutlineBell,
  HiOutlineSpeakerWave,
  HiOutlineSpeakerXMark,
} from "react-icons/hi2";
import { backendHost } from "../services/api";

interface UpdateDetails {
  id: string;
  message: string;
  url: string;
  committedAt: string;
  notifiedAt?: string;
}

type BlogUpdate = UpdateDetails & { kind: "blog" };
const blogHref = (id: string) => `/blog/${id.replace(/^blog:/, "")}`;
type ProjectUpdate =
  | BlogUpdate
  | (UpdateDetails & { kind?: "commit"; repository: string; branch: string });
type UpdatePage = { updates: ProjectUpdate[]; nextCursor: string | null };
type HistoryPage = { data: UpdatePage; cursors: string[] };

const seenKey = "portfolio-last-seen-update";
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "full" });
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const updatesUrl = `${backendHost.replace(/\/+$/, "")}/api/updates`;

async function fetchPage(
  signal: AbortSignal,
  cursor?: string,
): Promise<UpdatePage> {
  const query = new URLSearchParams({ paginated: "1" });
  if (cursor) query.set("cursor", cursor);
  const response = await fetch(`${updatesUrl}?${query}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)]),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not load updates");
  const result: UpdatePage | ProjectUpdate[] = await response.json();
  return Array.isArray(result)
    ? { updates: result.slice(0, 10), nextCursor: null }
    : result;
}

function seenUpdate() {
  try {
    return localStorage.getItem(seenKey);
  } catch {
    return null;
  }
}

function markSeen(id: string) {
  try {
    localStorage.setItem(seenKey, id);
  } catch {
    // The current tab still clears its badge.
  }
}

function playUpdateChime(audio: AudioContext) {
  if (audio.state !== "running") return;
  const start = audio.currentTime;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.setValueAtTime(660, start);
  tone.frequency.setValueAtTime(880, start + 0.1);
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(0.08, start + 0.02);
  volume.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
  tone.connect(volume);
  volume.connect(audio.destination);
  tone.addEventListener(
    "ended",
    () => {
      tone.disconnect();
      volume.disconnect();
    },
    { once: true },
  );
  tone.start(start);
  tone.stop(start + 0.28);
}

export default function ProjectUpdates() {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const historyRequest = useRef<AbortController | null>(null);
  const readingLatest = useRef(true);
  const [latestPage, setLatestPage] = useState<UpdatePage>();
  const [history, setHistory] = useState<HistoryPage>();
  const [pagePending, setPagePending] = useState(false);
  const [pageError, setPageError] = useState(false);
  const [unread, setUnread] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundUnavailable, setSoundUnavailable] = useState(false);
  const [blogNotice, setBlogNotice] = useState<BlogUpdate>();
  const page = history?.data ?? latestPage;
  const pageNumber = (history?.cursors.length ?? 0) + 1;
  const groups = new Map<string, ProjectUpdate[]>();
  for (const update of page?.updates ?? []) {
    const date = dateFormat.format(
      new Date(update.notifiedAt ?? update.committedAt),
    );
    const group = groups.get(date);
    if (group) group.push(update);
    else groups.set(date, [update]);
  }

  function showLatest() {
    historyRequest.current?.abort();
    historyRequest.current = null;
    readingLatest.current = true;
    setHistory(undefined);
    setPagePending(false);
    setPageError(false);
    const latest = latestPage?.updates[0]?.id;
    if (latest) markSeen(latest);
    setUnread(false);
  }

  async function showPage(cursors: string[]) {
    const cursor = cursors.at(-1);
    if (!cursor) {
      showLatest();
      panel.current?.scrollTo(0, 0);
      return;
    }

    historyRequest.current?.abort();
    const controller = new AbortController();
    historyRequest.current = controller;
    setPagePending(true);
    setPageError(false);
    try {
      const data = await fetchPage(controller.signal, cursor);
      if (controller.signal.aborted) return;
      readingLatest.current = false;
      setHistory({ data, cursors });
      panel.current?.scrollTo(0, 0);
    } catch {
      if (!controller.signal.aborted) setPageError(true);
    } finally {
      if (!controller.signal.aborted) {
        historyRequest.current = null;
        setPagePending(false);
      }
    }
  }

  useEffect(() => {
    if (!blogNotice) return;
    const timeout = window.setTimeout(() => setBlogNotice(undefined), 10_000);
    return () => window.clearTimeout(timeout);
  }, [blogNotice]);

  const unlockSound = useCallback(async () => {
    if (audio.current?.state === "running") return;
    let context = audio.current;
    try {
      context ??= new AudioContext();
      audio.current = context;
      await context.resume();
      if (audio.current === context) setSoundUnavailable(false);
    } catch {
      if (!context || audio.current === context) {
        audio.current = null;
        setSoundUnavailable(true);
      }
      if (context && context.state !== "closed")
        void context.close().catch(() => {});
    }
  }, []);

  function toggleSound() {
    setSoundUnavailable(false);
    setSoundEnabled(!soundEnabled);
    if (!soundEnabled) {
      void unlockSound();
      return;
    }

    const context = audio.current;
    audio.current = null;
    if (context) void context.close().catch(() => {});
  }

  useEffect(() => {
    if (!soundEnabled) return;
    window.addEventListener("click", unlockSound, true);
    window.addEventListener("keydown", unlockSound, true);
    return () => {
      window.removeEventListener("click", unlockSound, true);
      window.removeEventListener("keydown", unlockSound, true);
    };
  }, [soundEnabled, unlockSound]);

  useEffect(() => {
    let pending: AbortController | undefined;
    let previousUpdate: string | null | undefined;
    let previousIds: Set<string> | undefined;
    let announcedBlogId: string | undefined;

    function announce(post: BlogUpdate) {
      if (announcedBlogId === post.id) return;
      announcedBlogId = post.id;
      setBlogNotice(post);
    }

    async function refresh(silent = false) {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const data = await fetchPage(controller.signal);
        if (controller.signal.aborted) return;
        const records = data.updates;
        const latest = records[0]?.id ?? null;
        if (silent && previousUpdate && seenUpdate() === previousUpdate && latest) markSeen(latest);
        if (
          !silent &&
          previousUpdate !== undefined &&
          latest &&
          latest !== previousUpdate &&
          !previousIds?.has(latest) &&
          audio.current
        ) {
          playUpdateChime(audio.current);
        }
        previousUpdate = latest;
        if (!silent && previousIds) {
          const knownIds = previousIds;
          const newPost = records.find(
            (record): record is BlogUpdate =>
              record.kind === "blog" && !knownIds.has(record.id),
          );
          if (newPost) announce(newPost);
        }
        previousIds = new Set(records.map((record) => record.id));
        const open =
          readingLatest.current && panel.current?.matches(":popover-open");
        if (open && latest) markSeen(latest);
        setLatestPage(data);
        setUnread(Boolean(!open && latest && latest !== seenUpdate()));
        setUnavailable(false);
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      }
    }

    const events = new EventSource(`${updatesUrl}/events`);
    events.addEventListener("open", () => void refresh());
    events.addEventListener("feed-change", (event: MessageEvent<string>) => {
      try {
        const { removedId } = JSON.parse(event.data);
        if (typeof removedId === "string") {
          setLatestPage((page) => page && { ...page, updates: page.updates.filter(({ id }) => id !== removedId) });
          setBlogNotice((notice) => notice?.id === removedId ? undefined : notice);
        }
      } catch {
        // A feed refresh also handles changes from older servers.
      }
      historyRequest.current?.abort();
      historyRequest.current = null;
      readingLatest.current = true;
      setHistory(undefined);
      setPagePending(false);
      setPageError(false);
      void refresh(true);
    });
    events.addEventListener("update", (event: MessageEvent<string>) => {
      try {
        const update = JSON.parse(event.data);
        if (
          update?.kind === "blog" &&
          typeof update.id === "string" &&
          typeof update.message === "string" &&
          /^blog:[a-f0-9-]{36}$/i.test(update.id)
        ) {
          announce(update);
        }
      } catch {
        // An invalid event payload can still trigger a feed refresh.
      }
      void refresh();
    });
    const poll = window.setInterval(() => void refresh(), 60_000);
    void refresh();

    return () => {
      events.close();
      window.clearInterval(poll);
      pending?.abort();
      historyRequest.current?.abort();
      const context = audio.current;
      audio.current = null;
      if (context) void context.close().catch(() => {});
    };
  }, []);

  return (
    <>
      <button
        className="header-utility updates-toggle"
        type="button"
        popoverTarget={id}
        aria-label={unread ? "Updates, unread" : "Updates"}
        title="Updates"
      >
        <HiOutlineBell aria-hidden="true" />
        {unread && <span className="updates-unread" aria-hidden="true" />}
      </button>
      <div
        id={id}
        ref={panel}
        className="updates-panel"
        popover="auto"
        role="region"
        aria-labelledby={`${id}-title`}
        onToggle={(event) => {
          if (event.currentTarget.matches(":popover-open")) {
            showLatest();
            event.currentTarget.scrollTo(0, 0);
          }
        }}
      >
        <div className="updates-heading">
          <h2 id={`${id}-title`}>Updates</h2>
          <div className="updates-heading-actions">
            <button
              type="button"
              aria-label="Notification sound"
              aria-pressed={soundEnabled}
              title={
                soundEnabled
                  ? "Mute notification sound"
                  : "Enable notification sound"
              }
              onClick={toggleSound}
            >
              {soundEnabled ? (
                <HiOutlineSpeakerWave aria-hidden="true" />
              ) : (
                <HiOutlineSpeakerXMark aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              popoverTarget={id}
              popoverTargetAction="hide"
              aria-label="Close project updates"
            >
              ×
            </button>
          </div>
        </div>
        <div className="updates-feed overflow-x-hidden" aria-live="polite">
          {soundUnavailable && (
            <p>Notification sound is unavailable in this browser.</p>
          )}
          {((unavailable && !history) || pageError) && (
            <p>Could not load updates. Try again in a moment.</p>
          )}
          {!unavailable && !page && <p>Loading updates…</p>}
          {page?.updates.length === 0 && <p>No updates on this page.</p>}
          {[...groups].map(([date, records]) => (
            <div key={date}>
              <h3 className="updates-date">{date}</h3>
              <ul>
                {records.map((update) => {
                  const timestamp = update.notifiedAt ?? update.committedAt;
                  return (
                    <li key={update.id}>
                      {update.kind === "blog" ? (
                        <div className="break-all line-clamp-1">
                          <span className="blognotify">
                            Blog -{" "}
                          </span>
                          <Link href={blogHref(update.id)}>{update.message}</Link>
                        </div>
                      ) : (
                        <>
                          <a
                            href={update.url}
                            target="_blank"
                            rel="noreferrer"
                            className="break-all line-clamp-1"
                          >
                            {update.message}
                          </a>
                          <p className="break-all line-clamp-1">
                            {update.repository} · {update.branch}
                          </p>
                        </>
                      )}
                      <time dateTime={timestamp}>
                        {timeFormat.format(new Date(timestamp))}
                      </time>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        {(history || page?.nextCursor) && (
          <nav
            className="updates-pagination"
            aria-label="Notification pages"
            aria-busy={pagePending}
          >
            <button
              type="button"
              disabled={!history || pagePending}
              onClick={() => void showPage(history?.cursors.slice(0, -1) ?? [])}
            >
              Previous
            </button>
            <span aria-live="polite">
              {pagePending ? "Loading…" : `Page ${pageNumber}`}
            </span>
            <button
              type="button"
              disabled={!page?.nextCursor || pagePending}
              onClick={() => {
                if (page?.nextCursor)
                  void showPage([...(history?.cursors ?? []), page.nextCursor]);
              }}
            >
              Next
            </button>
          </nav>
        )}
      </div>
      {blogNotice &&
        createPortal(
          <aside className="blog-notice" aria-label="Blog notification">
            <div role="status">
              <p>New blog post</p>
              <Link
                href={blogHref(blogNotice.id)}
                onClick={() => setBlogNotice(undefined)}
              >
                {blogNotice.message}
              </Link>
            </div>
            <button
              type="button"
              aria-label="Dismiss blog notification"
              onClick={() => setBlogNotice(undefined)}
            >
              ×
            </button>
          </aside>,
          document.body,
        )}
    </>
  );
}
