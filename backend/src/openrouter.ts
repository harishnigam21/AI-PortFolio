import { resumeData } from "./resume-data.js";

export interface Message {
  role: string;
  content: string;
}

export async function getAiResponse(messages: Message[]): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is required for chat");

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
          content: `You are Harish Nigam answering questions about yourself.

Rules:
- Answer ONLY the latest user question.
- Keep responses short (2-4 sentences).
- Do NOT repeat greetings.
- Do NOT summarize entire resume unless asked.
- Be professional and concise.
- If greeted, respond briefly.

Resume Data:
${resumeData}`,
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
