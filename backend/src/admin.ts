import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import express, { Router, type Request, type Response } from "express";
import { MongoServerError, type Db } from "mongodb";
import { z } from "zod";
import { cloudinaryConfigured, isSupportedImage, maximumImageSize, portfolioFolders, uploadPortfolioImage } from "./cloudinary-media.js";
import { getPortfolioSnapshot, savePortfolio } from "./portfolio-store.js";
import { portfolioSchema } from "./portfolio-validation.js";
import { createBlogAdminRouter, type BlogNotification } from "./blog.js";
import type { createSubscriptions } from "./subscriptions.js";

const sessionCookie = "portfolio_admin";
const sessionDuration = 8 * 60 * 60 * 1000;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const readToken = (request: Request) => request.headers.cookie
  ?.match(/(?:^|;\s*)portfolio_admin=([a-f0-9]{64})(?=;|$)/)?.[1];
const cookieFlags = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
const saveRequest = z.object({ revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1), data: portfolioSchema });

async function dailyCounts(db: Db, collection: string, field: string, since: Date) {
  return db.collection(collection).aggregate<{ _id: string; count: number }>([
    { $match: { [field]: { $gte: since } } },
    { $group: { _id: { $dateToString: { date: `$${field}`, format: "%Y-%m-%d", timezone: "UTC" } }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]).toArray();
}

export function createAdminRouter(
  db: Db,
  frontendOrigin: string,
  notify: (update: BlogNotification, isNew: boolean) => void | Promise<void>,
  emailStatus?: ReturnType<typeof createSubscriptions>["emailStatus"],
  notificationAdmin?: Router,
  releaseEmail?: ReturnType<typeof createSubscriptions>["releaseQueued"],
) {
  const router = Router();
  const sessions = db.collection<{ _id: string; expiresAt: Date }>("admin_sessions");
  const attempts = db.collection<{ _id: string; count: number; expiresAt: Date }>("admin_login_attempts");
  const password = process.env.ADMIN_PASSWORD;
  let sessionIndex: Promise<string> | undefined;
  let attemptIndex: Promise<string> | undefined;
  router.use((request, response, next) => {
    response.set("Cache-Control", "no-store");
    if (!password || password.length < 12) {
      response.status(503).json({ detail: "Admin login is not configured." });
      return;
    }
    const origin = request.get("origin");
    if (request.method !== "GET" && origin && origin !== frontendOrigin) {
      response.status(403).json({ detail: "Request origin is not allowed." });
      return;
    }
    next();
  });

  router.post("/login", async (request, response) => {
    const windowMs = 15 * 60_000;
    const now = Date.now();
    const bucket = String(Math.floor(now / windowMs));
    const expiresAt = new Date((Number(bucket) + 1) * windowMs);
    attemptIndex ??= attempts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch((error) => {
      attemptIndex = undefined;
      throw error;
    });
    await attemptIndex;
    try {
      await attempts.updateOne({ _id: bucket, count: { $lt: 10 } },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } }, { upsert: true });
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
      response.set("Retry-After", String(Math.max(1, Math.ceil((expiresAt.getTime() - Date.now()) / 1000))))
        .status(429).json({ detail: "Too many failed sign-in attempts. Try again after the lockout window." });
      return;
    }
    const supplied: unknown = request.body?.password;
    if (typeof supplied !== "string" || supplied.length > 1_024
      || !timingSafeEqual(Buffer.from(digest(supplied)), Buffer.from(digest(password!)))) {
      response.status(401).json({ detail: "Incorrect password." });
      return;
    }

    sessionIndex ??= sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch((error) => {
      sessionIndex = undefined;
      throw error;
    });
    await sessionIndex;
    const token = randomBytes(32).toString("hex");
    await sessions.insertOne({ _id: digest(token), expiresAt: new Date(Date.now() + sessionDuration) });
    await attempts.deleteOne({ _id: bucket });
    response.cookie(sessionCookie, token, { ...cookieFlags, maxAge: sessionDuration }).sendStatus(204);
  });

  router.post("/logout", async (request, response) => {
    const token = readToken(request);
    if (token) await sessions.deleteOne({ _id: digest(token) });
    response.clearCookie(sessionCookie, cookieFlags).sendStatus(204);
  });

  router.use(async (request, response, next) => {
    const token = readToken(request);
    if (token && await sessions.findOne({ _id: digest(token), expiresAt: { $gt: new Date() } })) {
      next();
      return;
    }
    response.status(401).json({ detail: "Sign in to access the dashboard." });
  });
  router.use(createBlogAdminRouter(db, notify));
  if (notificationAdmin) router.use(notificationAdmin);
  router.get("/email-status", async (_request, response) => {
    response.json(emailStatus ? await emailStatus() : { dailyQuotaRetryAt: null });
  });
  router.post("/email-release", async (_request, response) => {
    if (!releaseEmail) return response.status(503).json({ detail: "Email delivery is not configured." });
    const { status, detail } = await releaseEmail();
    return response.status(status).json({ detail });
  });

  router.get("/portfolio", async (_request, response) => {
    response.json({ ...await getPortfolioSnapshot(db), cloudinaryConfigured: cloudinaryConfigured() });
  });

  router.put("/portfolio", async (request, response) => {
    const parsed = saveRequest.safeParse(request.body);
    if (!parsed.success) {
      const issues = parsed.error.issues.map(({ path, message }) => `${path.join(".")}: ${message}`);
      response.status(422).json({ detail: issues[0] ?? "Invalid portfolio.", issues });
      return;
    }
    const { data, revision } = parsed.data;
    if (!await savePortfolio(db, data, revision)) {
      response.status(409).json({ detail: "The portfolio was updated elsewhere. Reload before saving." });
      return;
    }
    response.json({ data, revision: revision + 1 });
  });

  router.post("/upload", express.raw({ limit: maximumImageSize, type: "image/*" }), async (request, response) => {
    const folder = z.enum(portfolioFolders).safeParse(request.query.folder);
    if (!folder.success) {
      response.status(422).json({ detail: "Choose a portfolio image folder." });
      return;
    }
    if (!cloudinaryConfigured()) {
      response.status(503).json({ detail: "Cloudinary is not configured." });
      return;
    }
    if (!Buffer.isBuffer(request.body) || !isSupportedImage(request.body)) {
      response.status(415).json({ detail: "Choose a JPEG, PNG, WebP, or GIF image up to 8 MB." });
      return;
    }
    try {
      response.json({ url: await uploadPortfolioImage(request.body, folder.data) });
    } catch {
      response.status(502).json({ detail: "Cloudinary could not upload the image. Check the credentials and try again." });
    }
  });

  router.get("/analytics", async (_request: Request, response: Response) => {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - 29);
    const [visits, chats, recentChats, totalVisits, totalChats] = await Promise.all([
      dailyCounts(db, "viewers", "visited_at", since),
      dailyCounts(db, "chat_logs", "created_at", since),
      db.collection("chat_logs").find({}, { projection: { messages: 1, ai_response: 1, created_at: 1 } })
        .sort({ created_at: -1 }).limit(20).toArray(),
      db.collection("viewers").countDocuments(),
      db.collection("chat_logs").countDocuments(),
    ]);
    response.json({ visits, chats, recentChats, totalVisits, totalChats });
  });

  return router;
}
