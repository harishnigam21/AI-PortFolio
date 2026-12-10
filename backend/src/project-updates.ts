import { createHmac, timingSafeEqual } from "node:crypto";
import express, { type Response } from "express";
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

interface ProjectUpdate {
  _id: string;
  repository: string;
  branch: string;
  message: string;
  url: string;
  committedAt: Date;
  receivedAt: Date;
}

function validSignature(body: Buffer, signature: string | undefined, secret: string) {
  if (!signature || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const digest = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(digest, Buffer.from(signature.slice(7), "hex"));
}

export function createProjectUpdatesRouter(db: Db, secret?: string) {
  const router = express.Router();
  const updates = db.collection<ProjectUpdate>("project_updates");
  const streams = new Set<Response>();
  const newestFirst = { receivedAt: -1, committedAt: -1, _id: -1 } as const;
  let feedIndex: Promise<string> | undefined;

  function notify(update?: BlogNotification) {
    const event = `event: update\ndata: ${JSON.stringify(update ?? {})}\n\n`;
    for (const stream of streams) {
      if (stream.writableNeedDrain) stream.end();
      else stream.write(event);
    }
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
    const write = await updates.bulkWrite(commits.map((commit) => {
      const record: ProjectUpdate = {
        _id: `${repository.id}:${commit.id.toLowerCase()}`,
        repository: repository.full_name,
        branch: ref.slice("refs/heads/".length),
        message: commit.message.split(/\r?\n/, 1)[0].trim().slice(0, 300) || "Commit pushed",
        url: `https://github.com/${repository.full_name}/commit/${commit.id}`,
        committedAt: new Date(commit.timestamp),
        receivedAt,
      };
      return { updateOne: { filter: { _id: record._id }, update: { $setOnInsert: record }, upsert: true } };
    }), { ordered: false });

    if (write.upsertedCount > 0) notify();
    return response.sendStatus(204);
  });

  router.get("/updates", async (_request, response) => {
    feedIndex ??= updates.createIndex(newestFirst).catch((error: unknown) => {
      feedIndex = undefined;
      throw error;
    });
    await feedIndex;
    const [commits, blogs] = await Promise.all([
      updates.find().sort(newestFirst).limit(20).toArray(),
      blogPosts(db).find({}, { projection: { notification: 1, publishedAt: 1 } }).sort(blogSort).limit(20).toArray(),
    ]);
    const feed = [
      ...commits.map(({ _id, receivedAt, ...record }) => ({
        at: receivedAt,
        update: { id: _id, kind: "commit" as const, ...record },
      })),
      ...blogs.map((post) => ({ at: post.publishedAt, update: post.notification })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime()
      || b.update.committedAt.getTime() - a.update.committedAt.getTime()
      || b.update.id.localeCompare(a.update.id));
    response.set("Cache-Control", "no-store").json(feed.slice(0, 20).map(({ update }) => update));
  });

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

  return { router, notify, closeStreams() {
    clearInterval(heartbeat);
    for (const stream of streams) stream.end();
  } };
}
