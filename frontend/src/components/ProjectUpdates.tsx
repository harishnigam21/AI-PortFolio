"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { HiOutlineBell, HiOutlineSpeakerWave, HiOutlineSpeakerXMark } from "react-icons/hi2";
import { backendHost } from "../services/api";

interface UpdateDetails {
  id: string;
  message: string;
  url: string;
  committedAt: string;
}

type BlogUpdate = UpdateDetails & { kind: "blog" };
type ProjectUpdate = BlogUpdate | (UpdateDetails & { kind?: "commit"; repository: string; branch: string });

const seenKey = "portfolio-last-seen-update";
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const updatesUrl = `${backendHost.replace(/\/+$/, "")}/api/updates`;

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
  tone.addEventListener("ended", () => {
    tone.disconnect();
    volume.disconnect();
  }, { once: true });
  tone.start(start);
  tone.stop(start + 0.28);
}

export default function ProjectUpdates() {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const [updates, setUpdates] = useState<ProjectUpdate[]>();
  const [unread, setUnread] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundUnavailable, setSoundUnavailable] = useState(false);
  const [blogNotice, setBlogNotice] = useState<BlogUpdate>();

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
      if (context && context.state !== "closed") void context.close().catch(() => {});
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

    async function refresh() {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await fetch(updatesUrl, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]),
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Could not load project updates");
        const records: ProjectUpdate[] = await response.json();
        if (controller.signal.aborted) return;
        const latest = records[0]?.id ?? null;
        if (previousUpdate !== undefined && latest && latest !== previousUpdate && audio.current) {
          playUpdateChime(audio.current);
        }
        previousUpdate = latest;
        if (previousIds) {
          const knownIds = previousIds;
          const newPost = records.find((record): record is BlogUpdate => record.kind === "blog" && !knownIds.has(record.id));
          if (newPost) announce(newPost);
        }
        previousIds = new Set(records.map((record) => record.id));
        const open = panel.current?.matches(":popover-open");
        if (open && latest) markSeen(latest);
        setUpdates(records);
        setUnread(Boolean(!open && latest && latest !== seenUpdate()));
        setUnavailable(false);
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      }
    }

    const events = new EventSource(`${updatesUrl}/events`);
    events.addEventListener("open", refresh);
    events.addEventListener("update", (event: MessageEvent<string>) => {
      try {
        const update = JSON.parse(event.data);
        if (update?.kind === "blog" && typeof update.id === "string" && typeof update.message === "string"
          && typeof update.url === "string" && /^\/blog\/[a-f0-9-]{36}$/i.test(update.url)) {
          announce(update);
        }
      } catch {
        // An invalid event payload can still trigger a feed refresh.
      }
      void refresh();
    });
    const poll = window.setInterval(refresh, 60_000);
    void refresh();

    return () => {
      events.close();
      window.clearInterval(poll);
      pending?.abort();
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
          const latest = updates?.[0]?.id;
          if (latest && event.currentTarget.matches(":popover-open")) {
            markSeen(latest);
            setUnread(false);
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
              title={soundEnabled ? "Mute notification sound" : "Enable notification sound"}
              onClick={toggleSound}
            >
              {soundEnabled ? <HiOutlineSpeakerWave aria-hidden="true" /> : <HiOutlineSpeakerXMark aria-hidden="true" />}
            </button>
            <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close project updates">×</button>
          </div>
        </div>
        <div className="updates-feed" aria-live="polite">
          {soundUnavailable && <p>Notification sound is unavailable in this browser.</p>}
          {unavailable && <p>Updates are temporarily unavailable.</p>}
          {!unavailable && !updates && <p>Loading updates…</p>}
          {!unavailable && updates?.length === 0 && <p>No updates yet.</p>}
          {Boolean(updates?.length) && (
            <ul>
              {updates?.map((update) => (
                <li key={update.id}>
                  {update.kind === "blog" ? (
                    <><Link href={update.url}>{update.message}</Link><p>Blog post</p></>
                  ) : (
                    <><a href={update.url} target="_blank" rel="noreferrer">{update.message}</a><p>{update.repository} · {update.branch}</p></>
                  )}
                  <time dateTime={update.committedAt}>{dateFormat.format(new Date(update.committedAt))}</time>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {blogNotice && createPortal(
        <aside className="blog-notice" aria-label="Blog notification">
          <div role="status">
            <p>New blog post</p>
            <Link href={blogNotice.url} onClick={() => setBlogNotice(undefined)}>{blogNotice.message}</Link>
          </div>
          <button type="button" aria-label="Dismiss blog notification" onClick={() => setBlogNotice(undefined)}>×</button>
        </aside>,
        document.body,
      )}
    </>
  );
}
