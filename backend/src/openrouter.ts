import type { Portfolio } from "./portfolio-data.js";
import { buildResume } from "./resume-content.js";

export interface Message {
  role: string;
  content: string;
}

export async function getAiResponse(messages: Message[], portfolio: Portfolio): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is required for chat");

  const resume = buildResume(portfolio);
  const projects = [...portfolio.projects.MERN, ...portfolio.projects.PHP, ...portfolio.projects.WordPress]
    .map(({ title, short, tech }) => ({ title, description: short, tech }));
  const profile = { ...resume, bio: portfolio.about.description, projects };

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model: "openai/gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You answer questions in the first person on behalf of the portfolio owner.

Rules:
- Answer ONLY the latest user question.
- Keep responses short (2-4 sentences).
- Do NOT repeat greetings.
- Do NOT summarize entire resume unless asked.
- Be professional and concise.
- If greeted, respond briefly.

Use the following JSON as factual portfolio data.
${JSON.stringify(profile)}`,
        },
        ...messages,
      ],
      max_tokens: 300,
    }),
  });

  if (!response.ok) throw new Error(`OpenRouter returned HTTP ${response.status}`);

  const data = await response.json() as { choices?: { message?: { content?: unknown } }[] };
  const reply = data.choices?.[0]?.message?.content;
  if (typeof reply !== "string") throw new Error("Unexpected OpenRouter response");
  return reply;
}
