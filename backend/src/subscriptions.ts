import { createHash, randomBytes } from "node:crypto";
import { Router, type Response } from "express";
import { MongoServerError, type Db } from "mongodb";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { digestEmail, nextDigestAt } from "./digest-email.js";

type EmailUpdate = { message: string; url: string };
interface Subscription {
  _id: string;
  verifyHash?: string;
  pendingVerification?: string;
  sendAfter?: Date;
  expiresAt?: Date;
  requestedAt?: Date;
  verifiedAt?: Date;
  unsubscribeToken?: string;
}
interface QueuedUpdate {
  _id: string;
  subject: string;
  updates: EmailUpdate[];
  createdAt: Date;
  scheduledFor?: Date;
  done?: boolean;
}
interface Delivery {
  _id: string;
  updates: EmailUpdate[];
  sourceIds: string[];
  scheduledFor: Date;
  availableAt: Date;
  after?: string;
  done?: boolean;
}
interface MailActivity {
  _id: string;
  kind: "confirmation" | "digest" | "unsubscribe";
  state: "accepted" | "failed" | "quota" | "unsubscribed";
  at: Date;
  reason?: string;
}

const token = () => randomBytes(32).toString("hex");
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);

class DailyQuotaError extends Error {
  constructor(readonly retryAt: Date) {
    super("Resend daily email quota reached");
  }
}

function renderPage(response: Response, title: string, description: string, button?: string) {
  return response.set({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'; style-src 'unsafe-inline'",
  }).type("html").send(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{font:1rem/1.6 system-ui;background:#f8f5ee;color:#25221e;margin:0;padding:3rem 1rem}
main{max-width:32rem;margin:auto}button{font:inherit;padding:.5rem .9rem;cursor:pointer}</style>
<main><h1>${title}</h1><p>${description}</p>${button ? `<form method="post"><button>${button}</button></form>` : ""}</main></html>`);
}

export function createSubscriptions(db: Db, frontendOrigin: string) {
  const router = Router();
  const subscribers = db.collection<Subscription>("email_subscriptions");
  const updates = db.collection<QueuedUpdate>("email_update_deliveries");
  const deliveries = db.collection<Delivery>("email_daily_digests");
  const status = db.collection<{ _id: string; retryAt: Date }>("email_delivery_status");
  const activity = db.collection<MailActivity>("email_activity");
  const statusId = "resend-daily-quota";
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.SUBSCRIPTION_EMAIL_FROM?.trim();
  const apiOrigin = process.env.SUBSCRIPTION_API_ORIGIN?.trim();
  const siteOrigin = process.env.SUBSCRIPTION_SITE_ORIGIN?.trim() || frontendOrigin;
  const configured = Boolean(apiKey && from && apiOrigin && /^https?:\/\//.test(apiOrigin) && URL.canParse(apiOrigin));
  let indexes: Promise<string[]> | undefined;
  const ensureIndexes = () => indexes ??= Promise.all([
    subscribers.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    subscribers.createIndex({ verifyHash: 1 }, { sparse: true, unique: true }),
    subscribers.createIndex({ unsubscribeToken: 1 }, { sparse: true, unique: true }),
    subscribers.createIndex({ sendAfter: 1 }),
    updates.createIndex({ done: 1, scheduledFor: 1 }),
    deliveries.createIndex({ done: 1, availableAt: 1 }),
    activity.createIndex({ state: 1, kind: 1, at: -1 }),
  ]).catch((error: unknown) => {
    indexes = undefined;
    throw error;
  });

  const link = (action: "confirm" | "unsubscribe", value: string) =>
    new URL(`/api/subscriptions/${action}?token=${value}`, apiOrigin).href;

  async function sendEmail(email: string, subject: string, text: string, key: string, html?: string) {
    const kind = key.startsWith("verify-") ? "confirmation" : "digest";
    const record = (state: MailActivity["state"], reason?: string) => activity.updateOne({ _id: key }, {
      $set: { kind, state, at: new Date(), ...(reason ? { reason } : {}) },
      ...(!reason ? { $unset: { reason: "" } } : {}),
    }, { upsert: true });
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ from, to: [email], subject: subject.replace(/[\r\n]+/g, " "), text, html }),
      signal: AbortSignal.timeout(8_000),
    }).catch(async (error: unknown) => {
      await record("failed", "Could not reach the email provider.");
      throw error;
    });
    if (response.ok) {
      await record("accepted");
      return;
    }
    const failure = response.status === 429 ? await response.json().catch(() => null) : null;
    if (failure?.name === "daily_quota_exceeded" || failure?.code === "daily_quota_exceeded") {
      const retryAt = new Date();
      retryAt.setUTCHours(24, 0, 5, 0);
      await status.updateOne({ _id: statusId }, { $max: { retryAt } }, { upsert: true });
      await record("quota", "Resend daily quota reached.");
      throw new DailyQuotaError(retryAt);
    }
    const reason = response.status === 401 || response.status === 403
      ? `Resend refused authorization or the sender (HTTP ${response.status}). Check the API key and verified sending domain.`
      : response.status === 429 ? "Resend rate limit reached. Delivery will retry."
        : `Resend did not accept the email (HTTP ${response.status}). Delivery will retry.`;
    await record("failed", reason);
    throw new Error(`Email provider returned HTTP ${response.status}`);
  }

  router.post("/", rateLimit({
    windowMs: 15 * 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false,
    message: { detail: "Too many requests. Try again later." },
  }), async (request, response) => {
    response.set("Cache-Control", "no-store");
    const origin = request.get("origin");
    if (origin && origin !== frontendOrigin) return response.sendStatus(403);
    if (!configured) return response.status(503).json({ detail: "Email subscriptions are currently unavailable." });
    const input = z.string().trim().toLowerCase().max(254).pipe(z.email()).safeParse(request.body?.email);
    if (!input.success) return response.status(422).json({ detail: "Enter a valid email address." });
    await ensureIndexes();

    const email = input.data;
    const verification = token();
    const verifyHash = hash(verification);
    const now = new Date();
    try {
      await subscribers.updateOne({
        _id: email,
        verifiedAt: { $exists: false },
        requestedAt: { $not: { $gt: new Date(now.getTime() - 5 * 60_000) } },
      }, {
        $set: {
          verifyHash, pendingVerification: verification, requestedAt: now, sendAfter: now,
          expiresAt: new Date(now.getTime() + 72 * 60 * 60_000),
        },
      }, { upsert: true });
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) return response.sendStatus(202);
      throw error;
    }
    processDeliveries();
    return response.sendStatus(202);
  });

  router.get("/confirm", (_request, response) =>
    renderPage(response, "Confirm subscription", "Confirm to receive portfolio updates by email.", "Confirm email"));
  router.post("/confirm", async (request, response) => {
    const verified = tokenSchema.safeParse(request.query.token);
    const now = new Date();
    const result = verified.success && await subscribers.updateOne({
      verifyHash: hash(verified.data), expiresAt: { $gt: now }, verifiedAt: { $exists: false },
    }, {
      $set: { verifiedAt: now, unsubscribeToken: token() },
      $unset: { verifyHash: "", expiresAt: "", requestedAt: "", pendingVerification: "", sendAfter: "" },
    });
    if (!result || !result.modifiedCount) {
      return renderPage(response.status(400), "Confirmation unavailable", "This link is expired or already used. You can request a new link from the portfolio.");
    }
    return renderPage(response, "Subscription confirmed", "You’re subscribed to a daily digest of new blog posts and project updates.");
  });

  router.get("/unsubscribe", (_request, response) =>
    renderPage(response, "Unsubscribe from updates", "Confirm that you want to stop receiving portfolio updates by email.", "Unsubscribe"));
  router.post("/unsubscribe", async (request, response) => {
    const parsed = tokenSchema.safeParse(request.query.token);
    if (!parsed.success) return renderPage(response.status(400), "Invalid link", "Open the unsubscribe link from your update email.");
    const removed = await subscribers.deleteOne({ unsubscribeToken: parsed.data, verifiedAt: { $exists: true } });
    if (removed.deletedCount) {
      await activity.updateOne({ _id: `unsubscribe-${hash(parsed.data)}` }, {
        $setOnInsert: { kind: "unsubscribe", state: "unsubscribed", at: new Date() },
      }, { upsert: true });
    }
    return renderPage(response, "Unsubscribed", "This subscription will no longer receive portfolio updates.");
  });

  let active: Promise<void> | undefined;
  let migratedLegacyQueue = false;
  let stopped = false;
  function processDeliveries() {
    if (stopped || active || !configured) return;
    active = deliverBatch().catch((error: unknown) => {
      console.error("Portfolio update email delivery failed:", error instanceof Error ? error.message : "Unknown error");
    }).finally(() => { active = undefined; });
  }

  async function prepareDigest(now: Date) {
    if (!migratedLegacyQueue) {
      // Old unsent notifications join the next digest instead of going out individually.
      await updates.updateMany({ done: false, scheduledFor: { $exists: false } },
        { $set: { scheduledFor: nextDigestAt(now) } });
      migratedLegacyQueue = true;
    }
    const first = await updates.findOne(
      { done: false, scheduledFor: { $lte: now } },
      { sort: { scheduledFor: 1 } },
    );
    if (!first?.scheduledFor) return;

    const scheduledFor = first.scheduledFor;
    const candidates = await updates.find({ done: false, scheduledFor }).sort({ createdAt: 1, _id: 1 }).toArray();
    if (!candidates.length) return;
    const items = candidates.flatMap((record) => record.updates);
    if (!items.length) {
      await updates.updateMany({ _id: { $in: candidates.map(({ _id }) => _id) }, scheduledFor, "updates.0": { $exists: false } },
        { $set: { done: true } });
      return;
    }
    const digest = await deliveries.findOneAndUpdate({ _id: scheduledFor.toISOString() }, {
      $setOnInsert: {
        updates: items,
        sourceIds: candidates.map(({ _id }) => _id),
        scheduledFor, availableAt: scheduledFor, done: false,
      },
    }, { upsert: true, returnDocument: "after" });
    if (!digest) return;
    await updates.updateMany({ _id: { $in: digest.sourceIds }, scheduledFor }, { $set: { done: true } });
    // A source that committed concurrently after the digest snapshot joins the following digest.
    await updates.updateMany({ done: false, scheduledFor, _id: { $nin: digest.sourceIds } },
      { $set: { scheduledFor: nextDigestAt(now) } });
  }

  async function deliverBatch() {
    await ensureIndexes();
    if (await quotaStatus()) return;
    const now = new Date();
    const lease = new Date(now.getTime() + 60_000);
    const confirmation = await subscribers.findOneAndUpdate(
      { sendAfter: { $lte: now }, expiresAt: { $gt: now }, pendingVerification: { $exists: true } },
      { $set: { sendAfter: lease } },
      { sort: { sendAfter: 1 }, returnDocument: "after" },
    );
    if (confirmation?.pendingVerification) {
      const filter = { _id: confirmation._id, verifyHash: confirmation.verifyHash, sendAfter: lease };
      try {
        await sendEmail(confirmation._id, "Confirm your portfolio subscription",
          `Confirm your email to receive new blog posts and project updates from Harish Nigam. This link expires in 24 hours.\n\n${link("confirm", confirmation.pendingVerification)}`,
          `verify-${confirmation.verifyHash}`);
        await subscribers.updateOne(filter, {
          $set: { expiresAt: new Date(Date.now() + 24 * 60 * 60_000) },
          $unset: { pendingVerification: "", sendAfter: "" },
        });
      } catch (error) {
        await subscribers.updateOne(filter, { $set: {
          sendAfter: error instanceof DailyQuotaError ? error.retryAt : new Date(Date.now() + 120_000),
        } });
        throw error;
      }
    }
    await prepareDigest(now);
    const deliveryLease = new Date(Date.now() + 60_000);
    const job = await deliveries.findOneAndUpdate(
      { done: false, availableAt: { $lte: new Date() } },
      { $set: { availableAt: deliveryLease } },
      { sort: { availableAt: 1 }, returnDocument: "after" },
    );
    if (!job) return;
    let after = job.after;
    const jobFilter = { _id: job._id, availableAt: deliveryLease };
    try {
      for (let index = 0; index < 5 && !stopped; index++) {
        const subscriber = await subscribers.findOne({
          verifiedAt: { $lte: job.scheduledFor },
          unsubscribeToken: { $exists: true },
          ...(after ? { _id: { $gt: after } } : {}),
        }, { sort: { _id: 1 } });
        if (!subscriber?.unsubscribeToken) {
          await deliveries.updateOne(jobFilter, { $set: { done: true } });
          return;
        }
        const email = digestEmail(job.updates, job.scheduledFor, siteOrigin, link("unsubscribe", subscriber.unsubscribeToken));
        await sendEmail(subscriber._id, email.subject, email.text,
          `digest-${hash(`${job._id}:${subscriber._id}`)}`, email.html);
        after = subscriber._id;
        await deliveries.updateOne(jobFilter, { $set: { after } });
      }
      await deliveries.updateOne(jobFilter, { $set: { availableAt: new Date() } });
    } catch (error) {
      await deliveries.updateOne(jobFilter, { $set: {
        availableAt: error instanceof DailyQuotaError ? error.retryAt : new Date(Date.now() + 120_000),
      } });
      throw error;
    }
  }

  async function quotaStatus() {
    if (!configured) return null;
    const pause = await status.findOne({ _id: statusId, retryAt: { $gt: new Date() } });
    return pause?.retryAt ?? null;
  }

  async function emailStatus() {
    await ensureIndexes();
    const now = new Date();
    const recent = new Date(now.getTime() - 86_400_000);
    const late = new Date(now.getTime() - 15 * 60_000);
    const [dailyQuotaRetryAt, verified, awaitingConfirmation, queuedConfirmations, queuedUpdates, queuedDigests,
      overdueUpdates, overdueDigests, confirmationsAccepted, digestsAccepted, unsubscribed, recentFailures] = await Promise.all([
      quotaStatus(),
      subscribers.countDocuments({ verifiedAt: { $exists: true } }),
      subscribers.countDocuments({ verifiedAt: { $exists: false }, expiresAt: { $gt: now } }),
      subscribers.countDocuments({ pendingVerification: { $exists: true }, expiresAt: { $gt: now } }),
      updates.countDocuments({ done: false, "updates.0": { $exists: true } }),
      deliveries.countDocuments({ done: false }),
      updates.countDocuments({ done: false, scheduledFor: { $lte: late } }),
      deliveries.countDocuments({ done: false, scheduledFor: { $lte: late } }),
      activity.countDocuments({ state: "accepted", kind: "confirmation" }),
      activity.countDocuments({ state: "accepted", kind: "digest" }),
      activity.countDocuments({ state: "unsubscribed", kind: "unsubscribe" }),
      activity.find({ state: "failed", at: { $gte: recent } }).sort({ at: -1 }).limit(10).toArray(),
    ]);
    return {
      configured, dailyQuotaRetryAt, overdue: overdueUpdates + overdueDigests > 0,
      counts: { verified, awaitingConfirmation, queuedConfirmations, queuedUpdates, queuedDigests, confirmationsAccepted, digestsAccepted, unsubscribed },
      recentFailures: recentFailures.map(({ kind, at, reason }) => ({ kind, at, reason })),
    };
  }

  const timer = configured ? setInterval(processDeliveries, 5_000) : undefined;
  timer?.unref();
  return {
    router,
    enabled: configured,
    emailStatus,
    async releaseQueued() {
      if (!configured) return { status: 503, detail: "Email delivery is not configured." };
      if (await quotaStatus()) return { status: 409, detail: "Resend’s daily limit is active. Queued emails will retry after the reset." };
      const now = new Date();
      const write = await updates.updateMany({
        done: false, "updates.0": { $exists: true },
        $or: [{ scheduledFor: { $gt: now } }, { scheduledFor: { $exists: false } }],
      }, { $set: { scheduledFor: now } });
      processDeliveries();
      return { status: 202, detail: write.modifiedCount
        ? "Queued updates were released for delivery." : "No updates were waiting for their scheduled send." };
    },
    async enqueue(id: string, subject: string, items: EmailUpdate[], createdAt: Date) {
      if (!configured || !items.length) return;
      await updates.updateOne({ _id: id }, {
        $setOnInsert: { subject, updates: items, createdAt, scheduledFor: nextDigestAt(new Date()), done: false },
      }, { upsert: true });
    },
    async close() {
      stopped = true;
      clearInterval(timer);
      await active;
    },
  };
}
