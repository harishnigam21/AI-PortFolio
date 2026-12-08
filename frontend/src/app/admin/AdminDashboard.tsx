"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { Portfolio } from "../../../../backend/src/portfolio-data";
import PortfolioEditor, { updateField } from "./PortfolioEditor";
import { sections } from "./editor-fields";

interface Snapshot {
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

export default function AdminDashboard() {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [draft, setDraft] = useState<Portfolio>();
  const [analytics, setAnalytics] = useState<Analytics>();
  const [sectionId, setSectionId] = useState("profile");
  const [view, setView] = useState<"editor" | "analytics">("editor");
  const [loading, setLoading] = useState(true);
  const [operation, setOperation] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [conflict, setConflict] = useState(false);
  const dirty = draft !== snapshot?.data;
  const section = sections.find(({ id }) => id === sectionId) ?? sections[0];

  function loadPortfolio(value: Snapshot) {
    setSnapshot(value);
    setDraft(value.data);
    setConflict(false);
  }

  useEffect(() => {
    const abort = new AbortController();
    request<Snapshot>("portfolio", { signal: abort.signal }).then((value) => {
      if (!abort.signal.aborted) loadPortfolio(value);
    }).catch((error: unknown) => {
      if (!abort.signal.aborted && !(error instanceof AdminError && error.status === 401)) {
        setNotice({ text: error instanceof Error ? error.message : "Could not load the dashboard.", error: true });
      }
    }).finally(() => {
      if (!abort.signal.aborted) setLoading(false);
    });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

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
      loadPortfolio(await request<Snapshot>("portfolio"));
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
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || file.size > 8 * 1024 * 1024) {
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
    if (dirty && !window.confirm("Discard unsaved edits and sign out?")) return;
    void perform("Signing out", async () => {
      await request("logout", { method: "POST" });
      setSnapshot(undefined);
      setDraft(undefined);
      setAnalytics(undefined);
      setView("editor");
      setConflict(false);
    });
  }

  function showAnalytics() {
    setView("analytics");
    void perform("Loading analytics", async () => setAnalytics(await request<Analytics>("analytics")));
  }

  if (loading || !snapshot || !draft) {
    return (
      <main className="admin-login">
        <div className="admin-login-panel">
          <Link href="/" className="admin-back">← Back to portfolio</Link>
          <h1>Portfolio admin</h1>
          {loading ? <p role="status" className="portfolio-muted">Checking session…</p> : (
            <form onSubmit={signIn}>
              <label htmlFor="admin-password">Password</label>
              <input id="admin-password" type="password" autoComplete="current-password" required
                value={password} onChange={(event) => setPassword(event.target.value)} />
              <button className="portfolio-button primary-button" type="submit" disabled={Boolean(operation)}>
                {operation || "Sign in"}
              </button>
            </form>
          )}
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
        <button type="button" className="portfolio-button secondary-button" onClick={signOut} disabled={Boolean(operation)}>Sign out</button>
      </header>

      <div className="admin-workspace md:max-h-screen md:overflow-hidden">
        <nav className="admin-main-tabs" aria-label="Dashboard">
          <button type="button" aria-pressed={view === "editor"} onClick={() => setView("editor")} disabled={Boolean(operation)}>Portfolio</button>
          <button type="button" aria-pressed={view === "analytics"} onClick={showAnalytics} disabled={Boolean(operation)}>Analytics and chats</button>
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
        ) : (
          <div className="admin-analytics-scroll" role="region" aria-label="Analytics and chats" tabIndex={0}>
            {message}
            {analytics && <AnalyticsPanel analytics={analytics} />}
          </div>
        )}
      </div>
    </main>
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
