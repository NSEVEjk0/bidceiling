import { systemPrompt, userMessage, type ProgramValues } from "./openui-prompt";

export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1214";

export function modelId(): string {
  return process.env.OPENUI_MODEL || DEFAULT_MODEL;
}

export function llmApiKey(): string | null {
  return process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY || process.env.LLM_API_KEY || null;
}

function baseUrl(): string {
  return (process.env.OPENROUTER_BASE_URL || process.env.OPENAI_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/$/, "");
}

interface ChatChunk {
  choices?: { delta?: { content?: string | null }; message?: { content?: string | null } }[];
  error?: { message?: string };
}

export interface GenerationRequest {
  values: ProgramValues;
  repairErrors?: string[];
  temperature?: number;
}

export function buildMessages(req: GenerationRequest) {
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: systemPrompt() },
    { role: "user", content: userMessage(req.values) },
  ];
  if (req.repairErrors && req.repairErrors.length) {
    messages.push({
      role: "user",
      content: [
        "Your previous program failed validation. Fix these issues and output the corrected complete program only:",
        ...req.repairErrors.map((e) => `- ${e}`),
        "Return only OpenUI Lang, following the example structure exactly.",
      ].join("\n"),
    });
  }
  return messages;
}

async function upstreamFetch(req: GenerationRequest, stream: boolean): Promise<Response> {
  const key = llmApiKey();
  if (!key) throw new Error("OPENROUTER_API_KEY is not configured");
  const res = await fetch(`${baseUrl()}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "https://bidceiling.vercel.app",
      "X-Title": process.env.OPENROUTER_APP_NAME || "BidCeiling",
    },
    body: JSON.stringify({
      model: modelId(),
      messages: buildMessages(req),
      temperature: req.temperature ?? 0.1,
      max_tokens: 2600,
      stream,
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let detail = text.slice(0, 300);
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string } };
      detail = parsed.error?.message ?? detail;
    } catch {
      // keep raw detail
    }
    throw new Error(`Model request failed (${res.status}): ${detail}`);
  }
  return res;
}

/** Stream raw OpenUI Lang text deltas as plain UTF-8 text. */
export async function streamProgram(req: GenerationRequest): Promise<ReadableStream<Uint8Array>> {
  const res = await upstreamFetch(req, true);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = res.body?.getReader();
  if (!reader) throw new Error("Model returned an empty stream");

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let idx: number;
          while ((idx = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (!line || line.startsWith(":")) continue;
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (payload === "[DONE]") continue;
            try {
              const chunk = JSON.parse(payload) as ChatChunk;
              if (chunk.error?.message) throw new Error(chunk.error.message);
              const delta = chunk.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta.length) controller.enqueue(encoder.encode(delta));
            } catch (err) {
              if (err instanceof SyntaxError) continue;
              throw err;
            }
          }
        }
        buffer += decoder.decode();
        const tail = buffer.trim();
        if (tail.startsWith("data:")) {
          const payload = tail.slice(5).trim();
          if (payload && payload !== "[DONE]") {
            try {
              const chunk = JSON.parse(payload) as ChatChunk;
              const delta = chunk.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta.length) controller.enqueue(encoder.encode(delta));
            } catch {
              // ignore tail noise
            }
          }
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        reader.releaseLock();
      }
    },
  });
}

/** Non-streaming generation for probes and tests. */
export async function generateProgramOnce(req: GenerationRequest): Promise<{ program: string; model: string; ms: number }> {
  const started = Date.now();
  const res = await upstreamFetch(req, false);
  const data = (await res.json()) as ChatChunk & { choices?: { message?: { content?: string | null } }[] };
  const content = data.choices?.[0]?.message?.content ?? "";
  return { program: String(content).trim(), model: modelId(), ms: Date.now() - started };
}
