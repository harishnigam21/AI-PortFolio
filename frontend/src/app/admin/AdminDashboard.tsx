"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { HiArrowPath } from "react-icons/hi2";
import type { Portfolio } from "../../../../backend/src/portfolio-data";
import PortfolioEditor, { updateField } from "./PortfolioEditor";
import { sections } from "./editor-fields";
import ProjectUpdates from "../../components/ProjectUpdates";
import BlogCoverImage from "../../components/BlogCoverImage";
import type { BlogCover, BlogStats } from "../../types/blog";

export interface Snapshot {
  data: Portfolio;
  revision: number;
  cloudinaryConfigured: boolean;
}

interface Analytics {
  totalVisits: number;
  totalChats: number;
  visits: { _id: string; count: number }[];
  chats: { _id: string; count: number }[];
  recentChats: { _id: string; created_at: string; messages: { role: string; content: string }[]; ai_response: string }[];
}

interface BlogDraft {
  title: string;
  summary: string;
  content: string;
}

const emailMetrics = [
  ["verified", "Verified subscribers"], ["awaitingConfirmation", "Awaiting confirmation"],
  ["queuedConfirmations", "Confirmations queued"], ["queuedUpdates", "Updates queued"],
  ["queuedDigests", "Digests pending"], ["confirmationsAccepted", "Confirmations accepted"],
  ["digestsAccepted", "Digest emails accepted"], ["unsubscribed", "Unsubscribes"],
] as const;

interface EmailStatus {
  configured: boolean;
  dailyQuotaRetryAt: string | null;
  overdue: boolean;
  counts: Record<typeof emailMetrics[number][0], number>;
  recentFailures: { kind: "confirmation" | "digest"; at: string; reason: string }[];
}

type BlogMetrics = Omit<BlogStats, "reaction"> & { comments: number };
interface BlogAnalytics {
  totals: BlogMetrics & { posts: number };
  posts: (BlogMetrics & { id: string; title: string; publishedAt: string })[];
  hasNext: boolean;
}
const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const validImage = (file: File) => imageTypes.includes(file.type) && file.size <= 8 * 1024 * 1024;

class AdminError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(action: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin/${action}`, { ...init, cache: "no-store" });
  if (response.status === 204) return undefined as T;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new AdminError(result.detail || "The request could not be completed.", response.status);
  return result as T;
}

const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

export default function AdminDashboard({ initialSnapshot, initialError }: {
  initialSnapshot?: Snapshot;
  initialError?: string;
}) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const signedIn = Boolean(snapshot);
  const [emailStatus, setEmailStatus] = useState<EmailStatus>();
  const [emailStatusError, setEmailStatusError] = useState(false);
  const [draft, setDraft] = useState(initialSnapshot?.data);
  const [analytics, setAnalytics] = useState<Analytics>();
  const [blogAnalytics, setBlogAnalytics] = useState<BlogAnalytics>();
  const [blogPage, setBlogPage] = useState(1);
  const [sectionId, setSectionId] = useState("profile");
  const [view, setView] = useState<"editor" | "analytics" | "blog" | "blog-analytics" | "email" | "notifications">("editor");
  const [operation, setOperation] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | undefined>(
    initialError ? { text: initialError, error: true } : undefined,
  );
  const [conflict, setConflict] = useState(false);
  const [strictUpdates, setStrictUpdates] = useState(true);
  const dirty = draft !== snapshot?.data;
  const section = sections.find(({ id }) => id === sectionId) ?? sections[0];

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    async function refreshEmailStatus() {
      try {
        const result = await request<EmailStatus>("email-status", { signal: controller.signal });
        if (!result.counts) throw new Error("Email analytics unavailable");
        if (!controller.signal.aborted) {
          setEmailStatus(result);
          setEmailStatusError(false);
        }
      } catch {
        if (!controller.signal.aborted) setEmailStatusError(true);
      }
    }
    void refreshEmailStatus();
    const timer = window.setInterval(refreshEmailStatus, 30_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [signedIn]);

  function loadPortfolio(value: Snapshot) {
    setSnapshot(value);
    setDraft(value.data);
    setConflict(false);
  }

  useEffect(() => {
    if (!dirty || !strictUpdates) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, strictUpdates]);

  function confirmChange(message: string) {
    return !strictUpdates || window.confirm(message);
  }

  function releaseQueuedEmails() {
    if (!confirmChange("Release queued portfolio updates for email delivery now?")) return;
    void perform("Releasing queued emails", async () => {
      const { detail } = await request<{ detail: string }>("email-release", { method: "POST" });
      setNotice({ text: detail });
      const refreshed = await request<EmailStatus>("email-status").catch(() => undefined);
      if (refreshed) setEmailStatus(refreshed);
    });
  }

  async function perform(label: string, task: () => Promise<void>) {
    setNotice(undefined);
    setOperation(label);
    try {
      await task();
    } catch (error) {
      if (error instanceof AdminError && error.status === 409) setConflict(true);
      if (error instanceof AdminError && error.status === 401 && snapshot) {
        setSnapshot(undefined);
        setDraft(undefined);
        setAnalytics(undefined);
        setBlogAnalytics(undefined);
      }
      setNotice({ text: error instanceof Error ? error.message : "The request failed.", error: true });
    } finally {
      setOperation("");
    }
  }

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void perform("Signing in", async () => {
      await request("login", json("POST", { password }));
      setPassword("");
      window.location.reload();
    });
  }

  function save() {
    if (!snapshot || !draft) return;
    void perform("Saving", async () => {
      const result = await request<Pick<Snapshot, "data" | "revision">>("portfolio",
        json("PUT", { data: draft, revision: snapshot.revision }));
      loadPortfolio({ ...snapshot, ...result });
      setNotice({ text: "Portfolio saved. The website and resume now use your changes." });
    });
  }

  function change(path: (string | number)[], value: unknown) {
    setDraft((current) => current && updateField(current, path, value) as Portfolio);
  }

  function upload(path: (string | number)[], file: File) {
    if (!validImage(file)) {
      setNotice({ text: "Choose a JPEG, PNG, WebP, or GIF image up to 8 MB.", error: true });
      return;
    }
    void perform("Uploading image", async () => {
      const folder = path[0] === "achievements" ? "certificates"
        : path[0] === "projects" ? "projects"
        : path[0] === "workedOn" ? "client-websites"
        : "pic";
      const { url } = await request<{ url: string }>(`upload?folder=${folder}`, { method: "POST", body: file });
      change(path, url);
      setNotice({ text: "Image uploaded. Save the portfolio to publish it." });
    });
  }

  function signOut() {
    if (dirty && !confirmChange("Discard unsaved edits and sign out?")) return;
    void perform("Signing out", async () => {
      await request("logout", { method: "POST" });
      setSnapshot(undefined);
      setDraft(undefined);
      setAnalytics(undefined);
      setBlogAnalytics(undefined);
      setView("editor");
      setConflict(false);
    });
  }

  function refreshAnalytics() {
    void perform("Loading analytics", async () => setAnalytics(await request<Analytics>("analytics")));
  }

  function showAnalytics() {
    setView("analytics");
    refreshAnalytics();
  }

  function loadBlogAnalytics(page: number) {
    setView("blog-analytics");
    void perform("Loading blog analytics", async () => {
      setBlogAnalytics(await request<BlogAnalytics>(`blog-analytics?page=${page}`));
      setBlogPage(page);
    });
  }

  if (!snapshot || !draft) {
    return (
      <main className="admin-login">
        <div className="admin-login-panel">
          <Link href="/" className="admin-back">← Back to portfolio</Link>
          <h1>Portfolio admin</h1>
          <form onSubmit={signIn}>
            <label htmlFor="admin-password">Password</label>
            <input id="admin-password" type="password" autoComplete="current-password" required
              value={password} onChange={(event) => setPassword(event.target.value)} />
            <button className="portfolio-button primary-button" type="submit" disabled={Boolean(operation)}>
              {operation || "Sign in"}
            </button>
          </form>
          {notice && <p className="admin-notice" role="alert">{notice.text}</p>}
        </div>
      </main>
    );
  }

  const message = (operation || notice) && (
    <p className="admin-notice" data-error={notice?.error} role={notice?.error ? "alert" : "status"}>{operation || notice?.text}</p>
  );

  return (
    <main className="admin-dashboard relative">
      <header className="admin-header">
        <div>
          <Link href="/" className="admin-back">← Back to portfolio</Link>
          <h1>Portfolio admin</h1>
        </div>
        <div className="header-actions">
          <button type="button" className="admin-small admin-strict-toggle" role="switch" aria-checked={strictUpdates}
            title="Ask before deleting items or discarding edits" onClick={() => setStrictUpdates((enabled) => !enabled)}>
            <span className="admin-strict-indicator" aria-hidden="true" />
            Strict updates
          </button>
          <ProjectUpdates />
          <button type="button" className="portfolio-button secondary-button" onClick={signOut} disabled={Boolean(operation)}>Sign out</button>
        </div>
      </header>

      {emailStatus && (!emailStatus.configured || emailStatus.dailyQuotaRetryAt
        || emailStatus.overdue || emailStatus.recentFailures.length > 0) && (
        <p className="admin-notice" data-error="true" role="status">
          {!emailStatus.configured ? "Email delivery is not configured."
            : emailStatus.dailyQuotaRetryAt
              ? `Resend’s daily limit was reached. Queued emails will retry after ${new Date(emailStatus.dailyQuotaRetryAt).toLocaleString()}.`
              : emailStatus.recentFailures[0]?.reason ?? "A daily digest is more than 15 minutes overdue."}
          {" "}<button type="button" className="underline" onClick={() => setView("email")}>View email analytics</button>
        </p>
      )}
      <div className="admin-workspace md:max-h-screen md:overflow-hidden">
        <nav className="admin-main-tabs" aria-label="Dashboard">
          <button type="button" aria-pressed={view === "editor"} onClick={() => setView("editor")} disabled={Boolean(operation)}>Portfolio</button>
          <button type="button" aria-pressed={view === "blog"} onClick={() => setView("blog")} disabled={Boolean(operation)}>Blog</button>
          <button type="button" aria-pressed={view === "blog-analytics"} onClick={() => loadBlogAnalytics(1)} disabled={Boolean(operation)}>Blog analytics</button>
          <button type="button" aria-pressed={view === "analytics"} onClick={showAnalytics} disabled={Boolean(operation)}>Analytics and chats</button>
          <button type="button" aria-pressed={view === "email"} onClick={() => setView("email")} disabled={Boolean(operation)}>Email analytics</button>
          <button type="button" aria-pressed={view === "notifications"} onClick={() => setView("notifications")} disabled={Boolean(operation)}>Notification analytics</button>
        </nav>

        {view === "editor" ? (
          <div className="admin-editor-layout">
            <nav className="admin-sections" aria-label="Portfolio sections">
              {sections.map(({ id, label }) => (
                <button type="button" key={id} aria-pressed={sectionId === id} onClick={() => setSectionId(id)}
                  disabled={Boolean(operation)}>{label}</button>
              ))}
            </nav>
            <section className="admin-panel admin-editor-panel">
              <div className="admin-editor-heading">
                <div className="admin-row">
                  <div>
                    <h2>{section.label}</h2>
                    {dirty && <p className="admin-dirty">Unsaved changes</p>}
                  </div>
                  <button type="button" className="portfolio-button primary-button" disabled={!dirty || Boolean(operation) || conflict} onClick={save}>Save portfolio</button>
                </div>
                {message}
                {conflict && (
                  <button type="button" className="admin-small" disabled={Boolean(operation)}
                    onClick={() => void perform("Reloading", async () => loadPortfolio(await request<Snapshot>("portfolio")))}>
                    Discard edits and reload
                  </button>
                )}
              </div>
              <div className="admin-editor-scroll" key={section.id} role="region" aria-label={`${section.label} form`} tabIndex={0}>
                {!snapshot.cloudinaryConfigured && <p className="portfolio-muted admin-upload-note">Cloudinary credentials are needed to upload images.</p>}
                <fieldset className="admin-editor-fields" disabled={Boolean(operation)}>
                  <PortfolioEditor fields={section.fields} value={draft} onChange={change} onUpload={upload} uploadsEnabled={snapshot.cloudinaryConfigured} />
                </fieldset>
              </div>
            </section>
          </div>
        ) : view === "analytics" && (
          <div className="admin-analytics-scroll" role="region" aria-label="Analytics and chats" tabIndex={0}>
            <div className="admin-row admin-analytics-heading">
              <h2>Analytics and chats</h2>
              <button type="button" className="admin-small admin-refresh" aria-label="Refresh analytics and chats"
                title="Refresh analytics and chats" onClick={refreshAnalytics} disabled={Boolean(operation)}>
                <HiArrowPath aria-hidden="true" />
              </button>
            </div>
            {message}
            {analytics && <AnalyticsPanel analytics={analytics} />}
          </div>
        )}
        <div className="admin-analytics-scroll" hidden={view !== "blog"}>
          {view === "blog" && operation !== "Generating draft" && message}
          <BlogEditor active={view === "blog"} perform={perform} operation={operation}
            uploadsEnabled={snapshot.cloudinaryConfigured} confirmChange={confirmChange} />
        </div>
        {view === "blog-analytics" && (
          <section className="admin-analytics-scroll" aria-label="Blog analytics">
            <div className="admin-row admin-analytics-heading">
              <h2>Blog analytics</h2>
              <button className="admin-small admin-refresh" type="button" aria-label="Refresh blog analytics"
                onClick={() => loadBlogAnalytics(blogPage)} disabled={Boolean(operation)}><HiArrowPath aria-hidden="true" /></button>
            </div>
            {message}
            {blogAnalytics && <BlogAnalyticsPanel analytics={blogAnalytics} page={blogPage} load={loadBlogAnalytics} busy={Boolean(operation)} />}
          </section>
        )}
        {view === "email" && (
          <section className="admin-analytics-scroll" aria-label="Email analytics">
            <div className="admin-row admin-analytics-heading">
              <h2>Email analytics</h2>
              <button type="button" className="admin-small" onClick={releaseQueuedEmails}
                disabled={Boolean(operation) || !emailStatus?.configured || Boolean(emailStatus.dailyQuotaRetryAt) || !emailStatus.counts.queuedUpdates}>
                Release queued emails
              </button>
            </div>
            {message}
            {emailStatusError && <p className="admin-notice" role="status">Could not refresh email analytics. The dashboard will retry automatically.</p>}
            {!emailStatus && !emailStatusError && <div className="loading-block blog-skeleton-body" role="status"><span className="sr-only">Loading email analytics</span></div>}
            {emailStatus && <EmailAnalyticsPanel status={emailStatus} />}
          </section>
        )}
        {view === "notifications" && <NotificationAnalytics confirmChange={confirmChange} />}
      </div>
    </main>
  );
}

interface NotificationPage {
  updates: { id: string; kind: "blog" | "commit"; notifiedAt: string; message: string }[];
  counts: { blogs: number; commits: number; removed: number };
  nextCursor: string | null;
}

function NotificationAnalytics({ confirmChange }: { confirmChange: (message: string) => boolean }) {
  const [page, setPage] = useState<NotificationPage>();
  const [cursors, setCursors] = useState<string[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<{ id: string; message: string }>();
  const cursor = cursors.at(-1);

  useEffect(() => {
    const controller = new AbortController();
    const path = cursor ? `notifications?cursor=${encodeURIComponent(cursor)}` : "notifications";
    void request<NotificationPage>(path, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setPage(result);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Could not load notifications.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [cursor, refresh]);

  function reload(next = cursors) {
    setEdit(undefined);
    setError("");
    setLoading(true);
    setCursors(next);
    setRefresh((value) => value + 1);
  }

  async function change(id: string, message?: string) {
    const removing = message === undefined;
    if (removing && !confirmChange("Remove this notification from the portfolio bell?")) return;
    setSaving(true);
    setError("");
    try {
      if (removing) await request(`notifications?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      else await request("notifications", json("PUT", { id, message }));
      reload(removing ? [] : cursors);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update notification.");
    } finally {
      setSaving(false);
    }
  }

  const disabled = loading || saving;
  return (
    <section className="admin-analytics-scroll" aria-label="Notification analytics">
      <div className="admin-row admin-analytics-heading">
        <h2>Notification analytics</h2>
        <button type="button" className="admin-small" onClick={() => reload([])} disabled={disabled}>Refresh</button>
      </div>
      {error && <p className="admin-notice" role="alert">{error}</p>}
      {loading && <p className="portfolio-muted" role="status">Loading notifications…</p>}
      {page && (
        <div className="admin-analytics">
          <dl className="email-metrics notification-metrics">
            {([["blogs", "Visible blog notifications"], ["commits", "Visible commit notifications"], ["removed", "Removed from the feed"]] as const).map(([key, label]) => (
              <div key={key} className="admin-panel"><dt>{label}</dt><dd>{page.counts[key].toLocaleString()}</dd></div>
            ))}
          </dl>
          <section className="admin-panel">
            <h2>Bell feed</h2>
            <p className="portfolio-muted">Changes apply to the bell feed. The original post and commit stay published.</p>
            {!page.updates.length && <p>No visible notifications.</p>}
            <hr className="mt-3 border-white/10"/>
            <ul className="admin-blog-posts">
              {page.updates.map((update) => (
                <li key={update.id} className="notification-admin-item">
                  <p className="portfolio-muted">{update.kind === "blog" ? "Blog post" : "GitHub commit"} · <time dateTime={update.notifiedAt}>{new Date(update.notifiedAt).toLocaleString()}</time></p>
                  {edit?.id === update.id ? (
                    <form className="blog-form" onSubmit={(event) => {
                      event.preventDefault();
                      void change(update.id, edit.message);
                    }}>
                      <label>Notification message<textarea maxLength={300} required rows={2} value={edit.message} disabled={disabled}
                        onChange={(event) => setEdit({ ...edit, message: event.target.value })} /></label>
                      <div className="header-actions">
                        <button className="admin-small" type="submit" disabled={disabled || !edit.message.trim()}>Save</button>
                        <button className="admin-small" type="button" disabled={disabled} onClick={() => setEdit(undefined)}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <div className="admin-row">
                      <p>{update.message}</p>
                      <div className="header-actions">
                        <button type="button" className="admin-small" disabled={disabled} onClick={() => setEdit({ id: update.id, message: update.message })}>Edit</button>
                        <button type="button" className="admin-small admin-remove" disabled={disabled} onClick={() => void change(update.id)}>Remove</button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {(cursors.length > 0 || page.nextCursor) && <nav className="header-actions mt-4" aria-label="Notification pages">
              <button type="button" className="admin-small" disabled={disabled || !cursors.length} onClick={() => reload(cursors.slice(0, -1))}>Previous</button>
              <span>Page {cursors.length + 1}</span>
              <button type="button" className="admin-small" disabled={disabled || !page.nextCursor} onClick={() => {
                if (page.nextCursor) reload([...cursors, page.nextCursor]);
              }}>Next</button>
            </nav>}
          </section>
        </div>
      )}
    </section>
  );
}

function EmailAnalyticsPanel({ status }: { status: EmailStatus }) {
  return (
    <div className="admin-analytics">
      <dl className="email-metrics">
        {emailMetrics.map(([metric, label]) => (
          <div key={metric} className="admin-panel">
            <dt>{label}</dt><dd>{status.counts[metric].toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <section className="admin-panel">
        <h2>Delivery issues</h2>
        {!status.configured && <p>Set RESEND_API_KEY, SUBSCRIPTION_EMAIL_FROM and SUBSCRIPTION_API_ORIGIN to enable email delivery.</p>}
        {status.overdue && <p>One or more daily digests are more than 15 minutes overdue.</p>}
        {status.recentFailures.length === 0 ? <p className="portfolio-muted">No unresolved send failures recorded in the last 24 hours.</p> : (
          <ul className="admin-blog-posts">
            {status.recentFailures.map(({ at, kind, reason }, index) => (
              <li key={`${at}-${index}`}>
                <strong>{kind === "confirmation" ? "Confirmation" : "Digest"}</strong>{" "}
                <time dateTime={at}>{new Date(at).toLocaleString()}</time>
                <p>{reason}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="portfolio-muted">Send and unsubscribe totals count events recorded since email analytics was enabled. Resend acceptance confirms that the provider queued an email for delivery.</p>
      </section>
    </div>
  );
}

function BlogEditor({ active, perform, operation, uploadsEnabled, confirmChange }: {
  active: boolean;
  perform: (label: string, task: () => Promise<void>) => Promise<void>;
  operation: string;
  uploadsEnabled: boolean;
  confirmChange: (message: string) => boolean;
}) {
  const [notes, setNotes] = useState("");
  const [targetWords, setTargetWords] = useState("500");
  const [draft, setDraft] = useState<BlogDraft>({ title: "", summary: "", content: "" });
  const [publishId, setPublishId] = useState<string>();
  const [published, setPublished] = useState<string>();
  const [editing, setEditing] = useState<string>();
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [posts, setPosts] = useState<{ posts: { id: string; title: string }[]; hasNext: boolean }>();
  const [listError, setListError] = useState(false);
  const [cover, setCover] = useState<BlogCover>();
  const [placement, setPlacement] = useState("cover");
  const [alignment, setAlignment] = useState("full");
  const [alt, setAlt] = useState("");
  const article = useRef<HTMLTextAreaElement>(null);
  const busy = Boolean(operation);
  const generating = operation === "Generating draft";
  const wordTarget = Number(targetWords);
  const validTarget = Number.isInteger(wordTarget) && wordTarget >= 100 && wordTarget <= 1_200;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void request<NonNullable<typeof posts>>(`blog?page=${page}`, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) { setPosts(result); setListError(false); }
      }).catch(() => {
        if (!controller.signal.aborted) setListError(true);
      });
    return () => controller.abort();
  }, [active, page, refresh]);

  function resetDraft() {
    setEditing(undefined);
    setPublishId(undefined);
    setDraft({ title: "", summary: "", content: "" });
    setNotes("");
    setCover(undefined);
    setAlt("");
  }

  function editPost(id: string) {
    if (draft.content && !confirmChange("Replace the current editor contents?")) return;
    void perform("Loading post", async () => {
      const { title, summary, content, cover: savedCover } =
        await request<BlogDraft & { cover?: BlogCover }>(`blog?id=${id}`);
      resetDraft();
      setDraft({ title, summary, content });
      setCover(savedCover);
      setEditing(id);
      setPublished(undefined);
    });
  }

  function deletePost(id: string, title: string) {
    if (!confirmChange(`Delete “${title}” and its comments and reactions?`)) return;
    void perform("Deleting post", async () => {
      await request(`blog?id=${id}`, { method: "DELETE" });
      if (editing === id) resetDraft();
      if (published === id) setPublished(undefined);
      if (page > 1 && posts?.posts.length === 1) setPage(page - 1);
      else setRefresh((current) => current + 1);
    });
  }

  function generate() {
    if (!validTarget) return;
    if (draft.content && !confirmChange("Replace the current draft with a new AI draft?")) return;
    void perform("Generating draft", async () => {
      const generated = await request<BlogDraft>("blog-draft", json("POST", { notes, targetWords: wordTarget }));
      setDraft(generated);
      setPublished(undefined);
    });
  }

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = editing ?? publishId ?? crypto.randomUUID();
    setPublishId(id);
    void perform(editing ? "Saving post" : "Publishing post", async () => {
      const post = await request<{ id: string }>("blog", json(editing ? "PUT" : "POST", { ...draft, id, cover }));
      resetDraft();
      setPublished(post.id);
      setRefresh((current) => current + 1);
    });
  }

  function uploadImage(file: File) {
    const position = article.current?.selectionStart ?? draft.content.length;
    void perform("Uploading blog image", async () => {
      if (!validImage(file)) throw new Error("Choose a JPEG, PNG, WebP, or GIF image up to 8 MB.");
      const { url } = await request<{ url: string }>("upload?folder=blog", { method: "POST", body: file });
      if (placement === "cover") {
        setCover({ url, alt: alt.trim(), x: 50, y: 50 });
      } else {
        const escapedAlt = alt.trim().replace(/[\\[\]]/g, "\\$&");
        const imageUrl = url.replace("/image/upload/", "/image/upload/f_auto,q_auto,w_1400/");
        const image = `![${escapedAlt}](${imageUrl} "align-${alignment}")`;
        setDraft((current) => ({
          ...current,
          content: [current.content.slice(0, position).trimEnd(), image, current.content.slice(position).trimStart()].filter(Boolean).join("\n\n"),
        }));
      }
      setAlt("");
    });
  }

  return (
    <section className="admin-panel">
      <h2>Published posts</h2>
      {listError && <p role="alert">Could not load posts. <button type="button" className="admin-small" onClick={() => setRefresh((current) => current + 1)}>Retry</button></p>}
      {!posts && !listError && <div className="loading-block blog-skeleton-line" role="status"><span className="sr-only">Loading posts</span></div>}
      {posts?.posts.length === 0 && <p className="portfolio-muted">No published posts on this page.</p>}
      <ul className="admin-blog-posts">
        {posts?.posts.map(({ id, title }) => (
          <li className="admin-row" key={id}>
            <Link href={`/blog/${id}`}>{title}</Link>
            <div className="header-actions">
              <button className="admin-small" type="button" disabled={busy} onClick={() => editPost(id)}>Edit</button>
              <button className="admin-small admin-remove" type="button" disabled={busy} onClick={() => deletePost(id, title)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
      {(page > 1 || posts?.hasNext) && <nav className="header-actions" aria-label="Published post pages">
        <button className="admin-small" type="button" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page}</span>
        <button className="admin-small" type="button" disabled={busy || !posts?.hasNext} onClick={() => setPage(page + 1)}>Next</button>
      </nav>}
      <div className="admin-row admin-blog-editor-heading">
        <h2>{editing ? "Edit blog post" : "New blog post"}</h2>
        {editing && <button type="button" className="admin-small" disabled={busy} onClick={() => {
          if (confirmChange("Discard editor changes?")) resetDraft();
        }}>Cancel editing</button>}
      </div>
      <fieldset className="blog-form" disabled={busy}>
        <label>
          Rough notes for an AI draft
          <textarea rows={4} maxLength={6_000} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        <label>
          Target article length (words)
          <input type="number" min={100} max={1_200} step={1} value={targetWords}
            aria-invalid={!validTarget} aria-describedby="blog-draft-word-limit"
            onChange={(event) => setTargetWords(event.target.value)} />
        </label>
        <p id="blog-draft-word-limit" className="portfolio-muted">Choose 100–1,200 words. The generated length is approximate.</p>
        <button className="portfolio-button secondary-button" type="button" onClick={generate} disabled={!notes.trim() || !validTarget}>
          {generating ? "Generating draft…" : "Generate editable draft"}
        </button>
      </fieldset>
      {generating && (
        <div className="blog-draft-loading" role="status">
          <span className="blog-draft-spinner" aria-hidden="true" />
          <div><strong>Generating your draft</strong><p>Title, summary and article will appear below for review.</p></div>
        </div>
      )}
      <form className="blog-form" onSubmit={publish} aria-busy={generating}>
        <fieldset className="blog-form" disabled={busy}>
          <label>
            Title
            <input required maxLength={140} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          </label>
          <label>
            Summary
            <textarea required rows={2} maxLength={350} value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} />
          </label>
          <label>
            Article (Markdown)
            <textarea ref={article} required rows={12} maxLength={30_000} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })} />
          </label>
          <fieldset className="blog-form blog-media-controls" disabled={!uploadsEnabled}>
            <legend>Images</legend>
            {!uploadsEnabled && <p className="portfolio-muted">Configure Cloudinary to upload blog images.</p>}
            <div className="admin-field-grid">
              <label>Placement<select value={placement} onChange={(event) => setPlacement(event.target.value)}>
                <option value="cover">Cover image</option>
                <option value="inline">At the article cursor</option>
              </select></label>
              {placement === "inline" && (
                <label>Alignment<select value={alignment} onChange={(event) => setAlignment(event.target.value)}>
                  <option value="full">Full width</option>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select></label>
              )}
            </div>
            <label>Image description (alt text)<input maxLength={160} value={alt} onChange={(event) => setAlt(event.target.value)} /></label>
            <label>Upload image<input type="file" accept={imageTypes.join(",")} onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) uploadImage(file);
            }} /></label>
            {cover && (
              <div className="blog-form blog-cover-editor">
                <BlogCoverImage cover={cover} />
                <label>Cover alt text<input value={cover.alt} maxLength={160} onChange={(event) => setCover({ ...cover, alt: event.target.value })} /></label>
                <div className="admin-field-grid">
                  <label>Horizontal position<input type="range" min={0} max={100} value={cover.x} onChange={(event) => setCover({ ...cover, x: Number(event.target.value) })} /></label>
                  <label>Vertical position<input type="range" min={0} max={100} value={cover.y} onChange={(event) => setCover({ ...cover, y: Number(event.target.value) })} /></label>
                </div>
                <button className="admin-small" type="button" onClick={() => setCover(undefined)}>Remove cover</button>
              </div>
            )}
          </fieldset>
          <button className="portfolio-button primary-button" type="submit">{editing ? "Save changes" : "Publish post"}</button>
        </fieldset>
      </form>
      {published && <p role="status">Post saved. <Link href={`/blog/${published}`} className="underline">View post</Link></p>}
    </section>
  );
}

const blogMetrics = [
  ["views", "Views"], ["likes", "Likes"], ["dislikes", "Dislikes"], ["comments", "Comments"], ["shares", "Shares"],
] as const;

function BlogAnalyticsPanel({ analytics, page, load, busy }: {
  analytics: BlogAnalytics;
  page: number;
  load: (page: number) => void;
  busy: boolean;
}) {
  return (
    <div className="admin-analytics">
      <div className="blog-analytics-metrics">
        <div className="admin-panel"><p>Published posts</p><strong>{analytics.totals.posts.toLocaleString()}</strong></div>
        {blogMetrics.map(([metric, label]) => (
          <div key={metric} className="admin-panel"><p>{label}</p><strong>{analytics.totals[metric].toLocaleString()}</strong></div>
        ))}
      </div>
      <section className="admin-panel">
        <h2>Engagement by post</h2>
        {analytics.posts.length === 0 ? <p className="portfolio-muted">No published posts on this page.</p> : (
          <div className="blog-analytics-table" tabIndex={0} role="region" aria-label="Engagement by post">
            <table>
              <thead><tr><th scope="col">Post</th>{blogMetrics.map(([metric, label]) => <th key={metric} scope="col">{label}</th>)}</tr></thead>
              <tbody>
                {analytics.posts.map((post) => (
                  <tr key={post.id}>
                    <th scope="row"><Link href={`/blog/${post.id}`}>{post.title}</Link></th>
                    {blogMetrics.map(([metric]) => <td key={metric}>{post[metric].toLocaleString()}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(page > 1 || analytics.hasNext) && (
          <nav className="header-actions" aria-label="Blog analytics pages">
            <button className="admin-small" type="button" disabled={busy || page === 1} onClick={() => load(page - 1)}>Previous</button>
            <span>Page {page}</span>
            <button className="admin-small" type="button" disabled={busy || !analytics.hasNext} onClick={() => load(page + 1)}>Next</button>
          </nav>
        )}
      </section>
    </div>
  );
}

function AnalyticsPanel({ analytics }: { analytics: Analytics }) {
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="admin-analytics">
      <div className="admin-metrics">
        <div className="admin-panel"><p>Recorded visits</p><strong>{analytics.totalVisits.toLocaleString()}</strong></div>
        <div className="admin-panel"><p>Chat interactions</p><strong>{analytics.totalChats.toLocaleString()}</strong></div>
      </div>
      <div className="admin-metrics">
        <DailyCounts heading="Visits · last 30 days (UTC)" data={analytics.visits} />
        <DailyCounts heading="Chats · last 30 days (UTC)" data={analytics.chats} />
      </div>
      <section className="admin-panel">
        <h2>Recent chat logs</h2>
        {analytics.recentChats.length === 0 && <p className="portfolio-muted">No conversations recorded.</p>}
        {analytics.recentChats.map((chat) => {
          const latest = chat.messages?.findLast(({ role }) => role === "user");
          const created = new Date(chat.created_at);
          return (
            <details className="admin-item" key={chat._id}>
              <summary>{latest?.content.slice(0, 100) || "Chat"}{Number.isFinite(created.getTime()) && ` · ${date.format(created)}`}</summary>
              <div className="admin-item-body admin-chat-log">
                {chat.messages?.map(({ role, content }, index) => <p key={index}><strong>{role}</strong> {content}</p>)}
                {chat.ai_response && <p><strong>Reply</strong> {chat.ai_response}</p>}
              </div>
            </details>
          );
        })}
      </section>
    </div>
  );
}

function DailyCounts({ heading, data }: { heading: string; data: Analytics["visits"] }) {
  const max = Math.max(1, ...data.map(({ count }) => count));
  return (
    <section className="admin-panel">
      <h2>{heading}</h2>
      {data.length === 0 && <p className="portfolio-muted">No activity in this period.</p>}
      <ul className="admin-chart">
        {data.map(({ _id, count }) => (
          <li key={_id}>
            <time dateTime={_id}>{_id}</time>
            <span className="admin-chart-track" aria-hidden="true"><span style={{ width: `${count / max * 100}%` }} /></span>
            <strong>{count}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
