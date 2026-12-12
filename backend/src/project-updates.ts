import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import express, { type Request, type Response } from "express";
import type { Db } from "mongodb";
import { z } from "zod";
import { blogPosts, blogSort, type BlogNotification } from "./blog.js";

const pushSchema = z.object({
  ref: z.string(),
  deleted: z.boolean(),
  repository: z.object({
    id: z.number().int().positive(),
    full_name: z.string().regex(/^[\w-]+\/[\w.-]+$/),
    private: z.boolean(),
    visibility: z.string().optional(),
  }),
  commits: z.array(z.object({
    id: z.string().regex(/^[a-f0-9]{40}$/i),
    message: z.string(),
    timestamp: z.iso.datetime({ offset: true }),
  })).max(2048),
});
const pageSize = 10;
const cursorSchema = z.object({
  snapshot: z.iso.datetime(),
  commits: z.number().int().nonnegative(),
  blogs: z.number().int().nonnegative(),
});

function readCursor(value: unknown) {
  if (typeof value !== "string" || !/^[\w-]{1,256}$/.test(value)) return;
  try {
    return cursorSchema.safeParse(JSON.parse(Buffer.from(value, "base64url").toString("utf8"))).data;
  } catch {
    return;
  }
}

interface ProjectUpdate {
  _id: string;
  repository: string;
  branch: string;
  message: string;
  url: string;
  committedAt: Date;
  receivedAt: Date;
  deliveryId?: string;
  notificationHidden?: boolean;
  notificationMessage?: string;
}

function validSignature(body: Buffer, signature: string | undefined, secret: string) {
  if (!signature || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const digest = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(digest, Buffer.from(signature.slice(7), "hex"));
}

export function createProjectUpdatesRouter(db: Db, secret?: string, sendPushEmail?: (
  id: string, subject: string, updates: { message: string; url: string }[], date: Date,
) => Promise<void>) {
  const router = express.Router();
  const adminRouter = express.Router();
  const updates = db.collection<ProjectUpdate>("project_updates");
  const deletedCommits = db.collection<{ _id: string }>("deleted_commit_notifications");
  const posts = blogPosts(db);
  const streams = new Set<Response>();
  const newestFirst = { receivedAt: -1, committedAt: -1, _id: -1 } as const;
  let feedIndex: Promise<string[]> | undefined;

  function broadcast(event: string) {
    for (const stream of streams) {
      if (stream.writableNeedDrain) stream.end();
      else stream.write(event);
    }
  }

  function notify(update?: BlogNotification) {
    broadcast(`event: update\ndata: ${JSON.stringify(update ?? {})}\n\n`);
  }

  router.post("/webhooks/github", express.raw({ type: "application/json", limit: "25mb", inflate: false }), async (request, response) => {
    if (!secret) return response.sendStatus(503);
    if (!Buffer.isBuffer(request.body)) return response.sendStatus(415);
    if (!validSignature(request.body, request.get("x-hub-signature-256"), secret)) return response.sendStatus(401);
    if (request.get("x-github-event") !== "push") return response.sendStatus(204);

    let payload: unknown;
    try {
      payload = JSON.parse(request.body.toString("utf8"));
    } catch {
      return response.sendStatus(400);
    }
    const result = pushSchema.safeParse(payload);
    if (!result.success) return response.sendStatus(422);
    const { commits, deleted, ref, repository } = result.data;
    if (repository.private || (repository.visibility && repository.visibility !== "public")
      || deleted || !ref.startsWith("refs/heads/") || !commits.length) {
      return response.sendStatus(204);
    }

    const receivedAt = new Date();
    const deliveryId = request.get("x-github-delivery")?.match(/^[a-f0-9-]{36}$/i)?.[0]
      ?? createHash("sha256").update(request.body).digest("hex");
    const keys = commits.map(({ id }) => `${repository.id}:${id.toLowerCase()}`);
    const deletedKeys = new Set(await deletedCommits.distinct("_id", { _id: { $in: keys } }));
    const records = commits.map((commit): ProjectUpdate => ({
        _id: `${repository.id}:${commit.id.toLowerCase()}`,
        repository: repository.full_name,
        branch: ref.slice("refs/heads/".length),
        message: commit.message.split(/\r?\n/, 1)[0].trim().slice(0, 300) || "Commit pushed",
        url: `https://github.com/${repository.full_name}/commit/${commit.id}`,
        committedAt: new Date(commit.timestamp),
        receivedAt,
        deliveryId,
    })).filter(({ _id }) => !deletedKeys.has(_id));
    if (!records.length) return response.sendStatus(204);
    const write = await updates.bulkWrite(records.map((record) => ({
      updateOne: { filter: { _id: record._id }, update: { $setOnInsert: record }, upsert: true },
    })), { ordered: false });

    const removedDuringPush = await deletedCommits.distinct("_id", { _id: { $in: records.map(({ _id }) => _id) } });
    if (removedDuringPush.length) await updates.deleteMany({ _id: { $in: removedDuringPush } });
    if (write.upsertedCount > 0) notify();
    if (sendPushEmail) {
      const saved = await updates.find({ _id: { $in: records.map(({ _id }) => _id) }, deliveryId })
        .sort({ receivedAt: 1, committedAt: -1, _id: -1 }).toArray();
      if (saved.length) {
        await sendPushEmail(`github:${repository.id}:${deliveryId}`, `Today's update: ${repository.full_name}`,
          saved.map(({ message, url }) => ({ message, url })), saved[0].receivedAt);
      }
    }
    return response.sendStatus(204);
  });

  async function list(request: Request, response: Response, admin = false) {
    const paginated = admin || request.query.paginated === "1";
    const cursor = request.query.cursor === undefined
      ? { snapshot: new Date().toISOString(), commits: 0, blogs: 0 }
      : readCursor(request.query.cursor);
    if (!cursor) return response.status(400).json({ detail: "Invalid notification page." });

    feedIndex ??= Promise.all([updates.createIndex(newestFirst), posts.createIndex(blogSort)]).catch((error: unknown) => {
      feedIndex = undefined;
      throw error;
    });
    await feedIndex;
    const snapshot = new Date(cursor.snapshot);
    const limit = paginated ? pageSize + 1 : 20;
    const [commits, blogs] = await Promise.all([
      updates.find({ receivedAt: { $lte: snapshot }, notificationHidden: { $ne: true } })
        .sort(newestFirst).skip(cursor.commits).limit(limit).toArray(),
      posts.find({ publishedAt: { $lte: snapshot }, notificationHidden: { $ne: true }, notification: { $exists: true } },
        { projection: { notification: 1, publishedAt: 1, notificationMessage: 1 } })
        .sort(blogSort).skip(cursor.blogs).limit(limit).toArray(),
    ]);
    const feed = [
      ...commits.map(({ _id, receivedAt, repository, branch, message, url, committedAt, notificationMessage }) => (
        { id: _id, kind: "commit" as const, notifiedAt: receivedAt, repository, branch, message: notificationMessage ?? message, url, committedAt }
      )),
      ...blogs.flatMap(({ notification, notificationMessage, publishedAt }) => notification
        ? [{ ...notification, message: notificationMessage ?? notification.message, notifiedAt: publishedAt }] : []),
    ].sort((a, b) => b.notifiedAt.getTime() - a.notifiedAt.getTime()
      || b.committedAt.getTime() - a.committedAt.getTime()
      || (b.id > a.id ? 1 : -1));
    response.set("Cache-Control", "no-store");
    if (!paginated) return response.json(feed.slice(0, 20));

    const page = feed.slice(0, pageSize);
    const commitCount = page.filter(({ kind }) => kind === "commit").length;
    const nextCursor = feed.length > pageSize ? Buffer.from(JSON.stringify({
      snapshot: cursor.snapshot,
      commits: cursor.commits + commitCount,
      blogs: cursor.blogs + page.length - commitCount,
    })).toString("base64url") : null;
    const counts = admin ? await Promise.all([
      updates.countDocuments({ notificationHidden: { $ne: true } }),
      posts.countDocuments({ notificationHidden: { $ne: true }, notification: { $exists: true } }),
      updates.countDocuments({ notificationHidden: true }),
      posts.countDocuments({ notificationHidden: true }),
      deletedCommits.countDocuments(),
    ]) : undefined;
    return response.json({ updates: page, nextCursor, ...(counts ? {
      counts: { commits: counts[0], blogs: counts[1], removed: counts[2] + counts[3] + counts[4] },
    } : {}) });
  }

  router.get("/updates", (request, response) => list(request, response));
  adminRouter.get("/notifications", (request, response) => list(request, response, true));

  async function moderate(request: Request, response: Response) {
    const source = request.method === "DELETE" ? request.query : request.body;
    const id = z.string().regex(/^(?:blog:[a-f0-9-]{36}|\d+:[a-f0-9]{40})$/i).safeParse(source?.id);
    const message = z.string().trim().min(1).max(300).safeParse(source?.message);
    if (!id.success || (request.method === "PUT" && !message.success)) {
      return response.status(422).json({ detail: "Enter a notification message of up to 300 characters." });
    }
    const filter = { notificationHidden: { $ne: true } };
    const removing = request.method === "DELETE";
    const isBlog = id.data.startsWith("blog:");
    if (removing && !isBlog && await updates.findOne({ _id: id.data, ...filter }, { projection: { _id: 1 } })) {
      await deletedCommits.updateOne({ _id: id.data }, { $setOnInsert: { _id: id.data } }, { upsert: true });
    }
    const result = isBlog
      ? await posts.findOneAndUpdate({ _id: id.data.slice(5), ...filter }, removing
        ? { $set: { notificationHidden: true }, $unset: { notification: "", notificationMessage: "" } }
        : { $set: { notificationMessage: message.data } })
      : removing ? await updates.findOneAndDelete({ _id: id.data, ...filter })
        : await updates.findOneAndUpdate({ _id: id.data, ...filter }, { $set: { notificationMessage: message.data } });
    if (!result) return response.status(404).json({ detail: "This notification is no longer visible." });
    broadcast(`event: feed-change\ndata: ${JSON.stringify(removing ? { removedId: id.data } : {})}\n\n`);
    if (removing) {
      const url = "url" in result ? result.url : result.notification?.url;
      if (url) {
        const queued = db.collection<{ done: boolean; updates: { url: string }[] }>("email_update_deliveries");
        await queued.updateMany({ done: false, "updates.url": url }, { $pull: { updates: { url } } });
      }
    }
    return response.sendStatus(204);
  }

  adminRouter.put("/notifications", moderate);
  adminRouter.delete("/notifications", moderate);

  router.get("/updates/events", (_request, response) => {
    response.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    response.flushHeaders();
    streams.add(response);
    response.on("close", () => streams.delete(response));
    response.write(": connected\n\n");
  });

  const heartbeat = setInterval(() => {
    for (const stream of streams) {
      if (stream.writableNeedDrain) stream.end();
      else stream.write(": heartbeat\n\n");
    }
  }, 20_000);
  heartbeat.unref();

  return { router, adminRouter, notify, closeStreams() {
    clearInterval(heartbeat);
    for (const stream of streams) stream.end();
  } };
}
