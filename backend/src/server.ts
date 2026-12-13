import "dotenv/config";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { MongoClient } from "mongodb";
import { getAiResponse, selectResumeProjects, type Message } from "./openrouter.js";
import { getPortfolio } from "./portfolio-store.js";
import { withGitHubProjectDetails } from "./project-github.js";
import { buildResume } from "./resume-content.js";
import { generateResumePdf } from "./resume-pdf.js";
import { createAdminRouter } from "./admin.js";
import { createProjectUpdatesRouter } from "./project-updates.js";
import { createBlogRouter } from "./blog.js";
import { createSubscriptions } from "./subscriptions.js";

const { MONGO_URL, DB_NAME, FRONTEND_HOST, PORT } = process.env;
if (!MONGO_URL || !DB_NAME) throw new Error("MONGO_URL and DB_NAME are required");

const client = new MongoClient(MONGO_URL);
const db = client.db(DB_NAME);
const app = express();
if (process.env.TRUST_LOOPBACK_PROXY === "true") app.set("trust proxy", "loopback");
const frontendOrigin = new URL(FRONTEND_HOST?.trim() || "http://localhost:3000").origin;
app.use(cors({ origin: frontendOrigin, credentials: true }));
const subscriptions = createSubscriptions(db, frontendOrigin);
const projectUpdates = createProjectUpdatesRouter(db, process.env.GITHUB_WEBHOOK_SECRET, subscriptions.enabled ? subscriptions.enqueue : undefined);
app.use("/api", projectUpdates.router);
app.use(express.json({ limit: "1mb" }));
app.use("/api/admin", createAdminRouter(db, frontendOrigin, async (update, isNew) => {
  if (isNew) projectUpdates.notify(update);
  await subscriptions.enqueue(update.id, `New blog post: ${update.message}`, [update], update.committedAt);
}, subscriptions.emailStatus, projectUpdates.adminRouter, subscriptions.releaseQueued));
app.use("/api/blog", createBlogRouter(db));
app.use("/api/subscriptions", subscriptions.router);

app.get("/", (_request, response) => {
  response.json({ message: "PortFolio Backend is running" });
});

app.get("/api/portfolio", async (request, response) => {
  const portfolio = await getPortfolio(db);
  if (request.query.projectDetails === "readme") {
    const projects = await withGitHubProjectDetails(portfolio.projects);
    response.json({ ...portfolio, projects });
    return;
  }
  response.json(portfolio);
});

async function getSelectedResume() {
  const portfolio = await getPortfolio(db);
  return buildResume(portfolio, await selectResumeProjects(portfolio));
}

app.get("/api/resume", async (_request, response) => {
  response.set("Cache-Control", "no-store").json(await getSelectedResume());
});

app.get("/api/resume/download", async (_request, response) => {
  const pdf = await generateResumePdf(await getSelectedResume());
  response.attachment("Harish-Nigam-Resume.pdf").set("Cache-Control", "no-store").send(pdf);
});

function isMessage(value: unknown): value is Message {
  if (typeof value !== "object" || value === null) return false;
  return "role" in value && typeof value.role === "string"
    && "content" in value && typeof value.content === "string";
}

app.post("/api/chat", async (request, response) => {
  const input: unknown = request.body?.messages;
  if (!Array.isArray(input) || !input.every(isMessage)) {
    response.status(422).json({ detail: "messages must be an array of objects with string role and content" });
    return;
  }

  const messages = input.map(({ role, content }) => ({ role, content }));
  const portfolio = await getPortfolio(db);
  let reply: string;
  try {
    reply = await getAiResponse(messages, portfolio);
  } catch (error) {
    console.error("Chat provider request failed", error);
    response.status(502).json({ detail: "Unable to generate a chat reply" });
    return;
  }

  const result = await db.collection("chat_logs").insertOne({
    messages,
    ai_response: reply,
    created_at: new Date(),
  });
  response.json({ reply, chat_id: result.insertedId.toString() });
});

app.post("/new_user", async (request, response) => {
  const ip = request.get("x-forwarded-for")?.split(",")[0].trim() || request.ip;
  const origin = request.get("origin");
  const isLocalOrigin = origin && /^https?:\/\/(?:localhost\.?|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?$/i.test(origin);
  const isLoopback = ip && /^(?:::1|(?:::ffff:)?127(?:\.\d{1,3}){3})$/i.test(ip);
  // A public frontend may reach Express through a loopback reverse proxy.
  if (isLocalOrigin || (isLoopback && origin !== frontendOrigin)) {
    response.sendStatus(204);
    return;
  }
  await db.collection("viewers").insertOne({ ip: isLoopback ? null : ip, visited_at: new Date() });
  response.json({ message: "Viewer captured" });
});

const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  if (error.status === 400 || error.status === 413) {
    response.status(error.status).json({ detail: error.status === 400 ? "Invalid JSON" : "Request body too large" });
    return;
  }
  console.error(error);
  response.status(500).json({ detail: "Internal server error" });
};

app.use(handleError);

const port = Number(PORT || 5000);
const server = app.listen(port, () => console.info(`Portfolio API listening on port ${port}`));

function shutdown() {
  projectUpdates.closeStreams();
  const mail = subscriptions.close();
  server.close(() => {
    void mail.then(() => client.close()).catch((error) => {
      console.error("Failed to close MongoDB connection", error);
      process.exitCode = 1;
    });
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
