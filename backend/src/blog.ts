import { createHash } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Db } from "mongodb";
import { z } from "zod";
import { generateBlogDraft } from "./openrouter.js";

const postSchema = z.object({
  title: z.string().trim().min(1).max(140),
  summary: z.string().trim().min(1).max(350),
  content: z.string().trim().min(1).max(30_000),
});
const idSchema = z.uuid({ version: "v4" });
const reactionSchema = z.enum(["like", "dislike"]).nullable();
const pageSize = 20;

export type BlogNotification = {
  id: string;
  kind: "blog";
  message: string;
  url: string;
  committedAt: Date;
};

interface BlogPost extends z.infer<typeof postSchema> {
  _id: string;
  publishedAt: Date;
  notification: BlogNotification;
}

interface Engagement {
  _id: string;
  postId: string;
  viewed?: boolean;
  reaction?: "like" | "dislike" | null;
}

interface Comment {
  _id: string;
  postId: string;
  author: string;
  message: string;
  createdAt: Date;
}

export const blogPosts = (db: Db) => db.collection<BlogPost>("blog_posts");
export const blogSort = { publishedAt: -1, _id: -1 } as const;

function publicPost({ _id, title, summary, content, publishedAt }: BlogPost) {
  return { id: _id, title, summary, content, publishedAt };
}

export function createBlogAdminRouter(db: Db, notify: (update: BlogNotification) => void) {
  const router = Router();

  router.post("/blog-draft", async (request, response) => {
    const notes = z.string().trim().min(1).max(6_000).safeParse(request.body?.notes);
    if (!notes.success) return response.status(422).json({ detail: "Enter up to 6,000 characters of rough notes." });
    try {
      const result = postSchema.parse(await generateBlogDraft(notes.data));
      return response.json(result);
    } catch {
      return response.status(502).json({ detail: "Could not generate a draft. Try again or write the post manually." });
    }
  });

  router.post("/blog", async (request, response) => {
    const result = postSchema.extend({ id: idSchema }).safeParse(request.body);
    if (!result.success) return response.status(422).json({ detail: "Enter a title, summary, and article within the field limits." });

    const { id, ...fields } = result.data;
    const posts = blogPosts(db);
    const publishedAt = new Date();
    const notification: BlogNotification = {
      id: `blog:${id}`,
      kind: "blog",
      message: fields.title,
      url: `/blog/${id}`,
      committedAt: publishedAt,
    };
    const post: BlogPost = { _id: id, ...fields, publishedAt, notification };
    const write = await posts.updateOne({ _id: id }, { $setOnInsert: post }, { upsert: true });
    if (write.upsertedCount) {
      notify(notification);
      return response.status(201).json(publicPost(post));
    }
    const existing = await posts.findOne({ _id: id });
    if (!existing || existing.title !== fields.title || existing.summary !== fields.summary || existing.content !== fields.content) {
      return response.status(409).json({ detail: "This publish request already created a post with different content." });
    }
    return response.json(publicPost(existing));
  });

  return router;
}

export function createBlogRouter(db: Db) {
  const router = Router();
  const posts = blogPosts(db);
  const engagement = db.collection<Engagement>("blog_engagement");
  const comments = db.collection<Comment>("blog_comments");
  let indexPromise: Promise<unknown> | undefined;
  const ensureIndexes = () => indexPromise ??= Promise.all([
    posts.createIndex(blogSort),
    engagement.createIndex({ postId: 1 }),
    comments.createIndex({ postId: 1, createdAt: -1, _id: -1 }),
  ]).catch((error: unknown) => {
    indexPromise = undefined;
    throw error;
  });

  const postId = (value: unknown) => idSchema.safeParse(value).data;
  const visitorId = (value: unknown) => idSchema.safeParse(value).data;
  const activityId = (id: string, visitor: string) =>
    createHash("sha256").update(`${id}:${visitor}`).digest("hex");

  async function totals(id: string, visitor?: string) {
    const key = visitor && activityId(id, visitor);
    const [counts, member, commentCount] = await Promise.all([
      engagement.aggregate<{ views: number; likes: number; dislikes: number }>([
        { $match: { postId: id } },
        { $group: {
          _id: null,
          views: { $sum: { $cond: [{ $eq: ["$viewed", true] }, 1, 0] } },
          likes: { $sum: { $cond: [{ $eq: ["$reaction", "like"] }, 1, 0] } },
          dislikes: { $sum: { $cond: [{ $eq: ["$reaction", "dislike"] }, 1, 0] } },
        } },
      ]).next(),
      key ? engagement.findOne({ _id: key }) : null,
      comments.countDocuments({ postId: id }),
    ]);
    return {
      views: counts?.views ?? 0,
      likes: counts?.likes ?? 0,
      dislikes: counts?.dislikes ?? 0,
      reaction: member?.reaction ?? null,
      commentCount,
    };
  }

  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.get("/", async (request, response) => {
    const page = Number(request.query.page ?? 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10_000) return response.sendStatus(400);
    await ensureIndexes();
    const records = await posts.find({}, { projection: { content: 0 } }).sort(blogSort)
      .skip((page - 1) * pageSize).limit(pageSize + 1).toArray();
    return response.json({ posts: records.slice(0, pageSize).map(publicPost), hasNext: records.length > pageSize });
  });

  router.get("/:id", async (request, response) => {
    const id = postId(request.params.id);
    const post = id && await posts.findOne({ _id: id });
    if (!post) return response.sendStatus(404);
    return response.json(publicPost(post));
  });

  router.get("/:id/activity", async (request, response) => {
    const id = postId(request.params.id);
    if (!id || !await posts.findOne({ _id: id }, { projection: { _id: 1 } })) return response.sendStatus(404);
    await ensureIndexes();
    const [stats, latest] = await Promise.all([
      totals(id, visitorId(request.get("x-blog-visitor"))),
      comments.find({ postId: id }, { projection: { postId: 0 } }).sort({ createdAt: -1, _id: -1 }).limit(50).toArray(),
    ]);
    return response.json({ ...stats, comments: latest.map(({ _id, author, message, createdAt }) =>
      ({ id: _id, author, message, createdAt })) });
  });

  const commentLimit = rateLimit({
    windowMs: 10 * 60_000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { detail: "Too many comments. Try again later." },
  });

  router.post("/:id/activity", async (request, response) => {
    const id = postId(request.params.id);
    const visitor = visitorId(request.get("x-blog-visitor"));
    const input = z.discriminatedUnion("type", [
      z.object({ type: z.literal("view") }),
      z.object({ type: z.literal("reaction"), reaction: reactionSchema }),
    ]).safeParse(request.body);
    if (!visitor || !input.success) return response.status(422).json({ detail: "Invalid blog activity." });
    if (!id || !await posts.findOne({ _id: id }, { projection: { _id: 1 } })) return response.sendStatus(404);

    const key = activityId(id, visitor);
    const changed = input.data.type === "view" ? { viewed: true } : { reaction: input.data.reaction };
    await engagement.updateOne({ _id: key }, { $setOnInsert: { postId: id }, $set: changed }, { upsert: true });
    return response.sendStatus(204);
  });

  router.post("/:id/comments", commentLimit, async (request, response) => {
    const id = postId(request.params.id);
    const visitor = visitorId(request.get("x-blog-visitor"));
    const input = z.object({
      id: idSchema,
      author: z.string().trim().max(50),
      message: z.string().trim().min(1).max(1_000),
    }).safeParse(request.body);
    if (!visitor || !input.success) return response.status(422).json({ detail: "Enter a comment of up to 1,000 characters." });
    if (!id || !await posts.findOne({ _id: id }, { projection: { _id: 1 } })) return response.sendStatus(404);
    const key = activityId(id, `${visitor}:${input.data.id}`);
    const author = input.data.author || "Anonymous";
    const { message } = input.data;
    const write = await comments.updateOne({ _id: key }, { $setOnInsert: {
      _id: key, postId: id, author, message, createdAt: new Date(),
    } }, { upsert: true });
    if (write.upsertedCount) return response.sendStatus(201);
    const previous = await comments.findOne({ _id: key });
    if (previous?.author !== author || previous.message !== message) {
      return response.status(409).json({ detail: "This comment was already submitted. Reload to see it." });
    }
    return response.sendStatus(204);
  });

  return router;
}
