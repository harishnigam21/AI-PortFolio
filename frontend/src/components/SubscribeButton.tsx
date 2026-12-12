"use client";

import { useId, useState, type FormEvent } from "react";
import { HiOutlineEnvelope, HiOutlineXMark } from "react-icons/hi2";
import { backendHost } from "../services/api";

export default function SubscribeButton() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setStatus(undefined);
    try {
      const response = await fetch(`${backendHost.replace(/\/+$/, "")}/api/subscriptions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.detail || "Could not request a confirmation email. Please try again.");
      }
      setStatus({ text: "Request received. Check your inbox for a confirmation email. If you already subscribed, you’re all set." });
      setEmail("");
    } catch (error) {
      setStatus({ text: error instanceof Error && error.name !== "TimeoutError"
        ? error.message : "Could not request a confirmation email. Please try again.", error: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" className="header-utility subscribe-toggle" popoverTarget={id} aria-label="Subscribe by email" title="Subscribe by email">
        <HiOutlineEnvelope aria-hidden="true" /><span>Subscribe</span>
      </button>
      <section id={id} className="updates-panel subscribe-panel" popover="auto" aria-labelledby={`${id}-heading`}>
        <div className="updates-heading">
          <h2 id={`${id}-heading`}>Subscribe by email</h2>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close subscription form">
            <HiOutlineXMark aria-hidden="true" />
          </button>
        </div>
        <form className="subscribe-form" onSubmit={subscribe}>
          <p className="portfolio-muted">Get one email at 3:00 AM IST on days with new blog posts or GitHub updates.</p>
          <label>Email address
            <input type="email" autoComplete="email" required maxLength={254} value={email}
              onChange={(event) => setEmail(event.target.value)} disabled={pending} />
          </label>
          <button type="submit" className="portfolio-button primary-button" disabled={pending}>
            {pending ? "Sending…" : "Send confirmation"}
          </button>
          {status && <p className="subscribe-status" role={status.error ? "alert" : "status"}>{status.text}</p>}
        </form>
      </section>
    </>
  );
}
