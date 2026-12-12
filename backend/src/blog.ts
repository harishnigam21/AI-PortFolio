import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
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
const coverSchema = z.object({
  url: z.url().max(2_000).refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "res.cloudinary.com" || url.hostname.endsWith(".res.cloudinary.com"))
      && url.pathname.includes("/image/upload/") && url.pathname.includes("/portfolio/blog/");
  }),
  alt: z.string().trim().max(160),
  x: z.number().int().min(0).max(100),
  y: z.number().int().min(0).max(100),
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
  notification?: BlogNotification;
  notificationHidden?: boolean;
  notificationMessage?: string;
  cover?: z.infer<typeof coverSchema>;
}

interface Engagement {
  _id: string;
  postId: string;
  viewed?: boolean;
  shared?: boolean;
  reaction?: "like" | "dislike" | null;
}

interface Comment {
  _id: string;
  postId: string;
  author: string;
  message: string;
  createdAt: Date;
  parentId?: string;
  parentAuthor?: string;
}

export const blogPosts = (db: Db) => db.collection<BlogPost>("blog_posts");
export const blogSort = { publishedAt: -1, _id: -1 } as const;

function publicPost({ _id, title, summary, content, publishedAt, cover }: BlogPost) {
  return { id: _id, title, summary, content, publishedAt, cover };
}

function engagementCounts(db: Db, ids?: string[]) {
  return db.collection<Engagement>("blog_engagement").aggregate<{
    _id: string | null; views: number; likes: number; dislikes: number; shares: number;
  }>([
    ...(ids ? [{ $match: { postId: { $in: ids } } }] : []),
    { $group: {
      _id: ids ? "$postId" : null,
      views: { $sum: { $cond: [{ $eq: ["$viewed", true] }, 1, 0] } },
      likes: { $sum: { $cond: [{ $eq: ["$reaction", "like"] }, 1, 0] } },
      dislikes: { $sum: { $cond: [{ $eq: ["$reaction", "dislike"] }, 1, 0] } },
      shares: { $sum: { $cond: [{ $eq: ["$shared", true] }, 1, 0] } },
    } },
  ]).toArray();
}

const emptyCounts = { views: 0, likes: 0, dislikes: 0, shares: 0 };
const activityId = (id: string, visitor: string) =>
  createHash("sha256").update(`${id}:${visitor}`).digest("hex");

function parsePage(query: unknown) {
  const numeric = Number(query ?? 1);
  return Number.isSafeInteger(numeric) && numeric >= 1 && numeric <= 10_000 ? numeric : undefined;
}

export function createBlogAdminRouter(db: Db, notify: (update: BlogNotification, isNew: boolean) => void | Promise<void>) {
  const router = Router();

  router.get("/blog", async (request, response) => {
    const posts = blogPosts(db);
    if (request.query.id !== undefined) {
      const id = idSchema.safeParse(request.query.id);
      const post = id.success && await posts.findOne({ _id: id.data });
      return post ? response.json(publicPost(post)) : response.status(404).json({ detail: "Post not found." });
    }
    const page = parsePage(request.query.page);
    if (!page) return response.sendStatus(400);
    const records = await posts.find({}, { projection: { title: 1 } }).sort(blogSort)
      .skip((page - 1) * pageSize).limit(pageSize + 1).toArray();
    return response.json({ posts: records.slice(0, pageSize).map(({ _id, title }) => ({ id: _id, title })), hasNext: records.length > pageSize });
  });

  router.put("/blog", async (request, response) => {
    const result = postSchema.extend({ id: idSchema, cover: coverSchema.optional() }).safeParse(request.body);
    if (!result.success) return response.status(422).json({ detail: "Check the title, summary, article length, and cover image settings." });
    const { id, cover, ...fields } = result.data;
    const posts = blogPosts(db);
    const post = await posts.findOneAndUpdate({ _id: id }, {
      $set: { ...fields, ...(cover ? { cover } : {}) },
      ...(!cover ? { $unset: { cover: "" } } : {}),
    }, { returnDocument: "after" });
    if (!post) return response.status(404).json({ detail: "Post not found." });
    await posts.updateOne({ _id: id, notificationHidden: { $ne: true }, notification: { $exists: true } },
      { $set: { "notification.message": fields.title } });
    return response.json(publicPost(post));
  });

  router.delete("/blog", async (request, response) => {
    const id = idSchema.safeParse(request.query.id);
    if (!id.success) return response.sendStatus(422);
    const postId = id.data;
    await blogPosts(db).deleteOne({ _id: postId });
    await Promise.all([
      db.collection<Engagement>("blog_engagement").deleteMany({ postId }),
      db.collection<Comment>("blog_comments").deleteMany({ postId }),
      db.collection<{ _id: string }>("email_update_deliveries").deleteOne({ _id: `blog:${postId}` }),
    ]);
    return response.sendStatus(204);
  });

  router.post("/blog-draft", async (request, response) => {
    const notes = z.string().trim().min(1).max(6_000).safeParse(request.body?.notes);
    if (!notes.success) return response.status(422).json({ detail: "Enter up to 6,000 characters of rough notes." });
    const target = z.number().int().min(100).max(1_200).default(500).safeParse(request.body?.targetWords);
    if (!target.success) return response.status(422).json({ detail: "Choose a target between 100 and 1,200 words." });
    try {
      const result = postSchema.parse(await generateBlogDraft(notes.data, target.data));
      return response.json(result);
    } catch {
      return response.status(502).json({ detail: "Could not generate a draft. Try again or write the post manually." });
    }
  });

  router.post("/blog", async (request, response) => {
    const result = postSchema.extend({ id: idSchema, cover: coverSchema.optional() }).safeParse(request.body);
    if (!result.success) return response.status(422).json({ detail: "Check the title, summary, article length, and cover image settings." });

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
      await notify(notification, true);
      return response.status(201).json(publicPost(post));
    }
    const existing = await posts.findOne({ _id: id });
    if (!existing || existing.title !== fields.title || existing.summary !== fields.summary || existing.content !== fields.content
      || !isDeepStrictEqual(existing.cover, fields.cover)) {
      return response.status(409).json({ detail: "This publish request already created a post with different content." });
    }
    if (existing.notification && !existing.notificationHidden) await notify(existing.notification, false);
    return response.json(publicPost(existing));
  });

  router.get("/blog-analytics", async (request, response) => {
    const page = parsePage(request.query.page);
    if (!page) return response.sendStatus(400);
    const posts = blogPosts(db);
    const comments = db.collection<Comment>("blog_comments");
    const [postCount, totalEngagement, commentCount, records] = await Promise.all([
      posts.countDocuments(),
      engagementCounts(db),
      comments.countDocuments(),
      posts.find({}, { projection: { title: 1, publishedAt: 1 } }).sort(blogSort)
        .skip((page - 1) * pageSize).limit(pageSize + 1).toArray(),
    ]);
    const visible = records.slice(0, pageSize);
    const ids = visible.map(({ _id }) => _id);
    const [perPost, perPostComments] = await Promise.all([
      engagementCounts(db, ids),
      comments.aggregate<{ _id: string; count: number }>([
        { $match: { postId: { $in: ids } } },
        { $group: { _id: "$postId", count: { $sum: 1 } } },
      ]).toArray(),
    ]);
    const counts = new Map(perPost.map(({ _id, ...stats }) => [_id, stats]));
    const commentCounts = new Map(perPostComments.map(({ _id, count }) => [_id, count]));
    const { views = 0, likes = 0, dislikes = 0, shares = 0 } = totalEngagement[0] ?? {};
    return response.json({
      totals: { posts: postCount, views, likes, dislikes, shares, comments: commentCount },
      posts: visible.map(({ _id, title, publishedAt }) => ({
        id: _id, title, publishedAt, ...(counts.get(_id) ?? emptyCounts), comments: commentCounts.get(_id) ?? 0,
      })),
      hasNext: records.length > pageSize,
    });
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
  async function totals(id: string, visitor?: string) {
    const key = visitor && activityId(id, visitor);
    const [counts, member, commentCount] = await Promise.all([
      engagementCounts(db, [id]),
      key ? engagement.findOne({ _id: key }) : null,
      comments.countDocuments({ postId: id }),
    ]);
    return {
      views: counts[0]?.views ?? 0,
      likes: counts[0]?.likes ?? 0,
      dislikes: counts[0]?.dislikes ?? 0,
      shares: counts[0]?.shares ?? 0,
      reaction: member?.reaction ?? null,
      commentCount,
    };
  }

  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });

  router.get("/", async (request, response) => {
    const page = parsePage(request.query.page);
    if (!page) return response.sendStatus(400);
    await ensureIndexes();
    const records = await posts.find({}, { projection: { content: 0, notification: 0 } }).sort(blogSort)
      .skip((page - 1) * pageSize).limit(pageSize + 1).toArray();
    const visible = records.slice(0, pageSize);
    const ids = visible.map(({ _id }) => _id);
    const visitor = visitorId(request.get("x-blog-visitor"));
    const [counts, reactions] = await Promise.all([
      engagementCounts(db, ids),
      visitor ? engagement.find({ _id: { $in: ids.map(id => activityId(id, visitor)) } }).toArray() : [],
    ]);
    const stats = new Map(counts.map(({ _id, ...record }) => [_id, record]));
    const byVisitor = new Map(reactions.map(({ postId, reaction }) => [postId, reaction]));
    return response.json({
      posts: visible.map((post) => ({
        ...publicPost(post), ...(stats.get(post._id) ?? emptyCounts), reaction: byVisitor.get(post._id) ?? null,
      })),
      hasNext: records.length > pageSize,
    });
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
    return response.json({ ...stats, comments: latest.map(({ _id, author, message, createdAt, parentId, parentAuthor }) =>
      ({ id: _id, author, message, createdAt, parentId, parentAuthor })) });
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
      z.object({ type: z.literal("share") }),
      z.object({ type: z.literal("reaction"), reaction: reactionSchema }),
    ]).safeParse(request.body);
    if (!visitor || !input.success) return response.status(422).json({ detail: "Invalid blog activity." });
    if (!id || !await posts.findOne({ _id: id }, { projection: { _id: 1 } })) return response.sendStatus(404);

    const key = activityId(id, visitor);
    const changed = input.data.type === "reaction"
      ? { reaction: input.data.reaction }
      : input.data.type === "share" ? { shared: true } : { viewed: true };
    await engagement.updateOne({ _id: key }, { $setOnInsert: { postId: id }, $set: changed }, { upsert: true });
    if (request.query.stats === "1") return response.json(await totals(id, visitor));
    return response.sendStatus(204);
  });

  router.post("/:id/comments", commentLimit, async (request, response) => {
    const id = postId(request.params.id);
    const visitor = visitorId(request.get("x-blog-visitor"));
    const input = z.object({
      id: idSchema,
      author: z.string().trim().max(50),
      message: z.string().trim().min(1).max(1_000),
      parentId: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    }).safeParse(request.body);
    if (!visitor || !input.success) return response.status(422).json({ detail: "Enter a comment of up to 1,000 characters." });
    if (!id || !await posts.findOne({ _id: id }, { projection: { _id: 1 } })) return response.sendStatus(404);
    const key = activityId(id, `${visitor}:${input.data.id}`);
    const author = input.data.author || "Anonymous";
    const { message, parentId } = input.data;
    const parent = parentId ? await comments.findOne({ _id: parentId, postId: id }) : null;
    if (parentId && !parent) return response.status(404).json({ detail: "The comment you’re replying to was not found." });
    const write = await comments.updateOne({ _id: key }, { $setOnInsert: {
      _id: key, postId: id, author, message, createdAt: new Date(),
      ...(parent ? { parentId: parent._id, parentAuthor: parent.author } : {}),
    } }, { upsert: true });
    if (write.upsertedCount) return response.sendStatus(201);
    const previous = await comments.findOne({ _id: key });
    if (previous?.author !== author || previous.message !== message || previous.parentId !== parentId) {
      return response.status(409).json({ detail: "This comment was already submitted. Reload to see it." });
    }
    return response.sendStatus(204);
  });

  return router;
}
