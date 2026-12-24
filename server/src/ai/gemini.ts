import { z } from 'zod';
import { env } from '../config/env';
import { logger } from '../utils/logger';

/**
 * Minimal Gemini client. The key stays on the server. Every caller must have a fallback:
 * this returns null when no key is set, the service is down, or the answer is not valid.
 */
interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
}
type JsonSchema = Record<string, unknown>;

// Google renamed these fields during 2026. The current form is tried first.
const formats = (schema: JsonSchema) => [
  { responseFormat: { text: { mimeType: 'application/json', schema } } },
  { responseMimeType: 'application/json', responseJsonSchema: schema },
];
let preferredFormat = 0;

async function call(body: unknown): Promise<Response> {
  return fetch(`${env.GEMINI_BASE_URL}/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY! },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
}

export async function askGemini<T extends z.ZodType>(options: { system: string; prompt: string; schema: JsonSchema; validate: T }): Promise<z.output<T> | null> {
  if (!env.aiEnabled) return null;
  const variants = formats(options.schema);
  try {
    for (let attempt = 0; attempt < variants.length; attempt++) {
      const index = (preferredFormat + attempt) % variants.length;
      const response = await call({
        systemInstruction: { parts: [{ text: options.system }] },
        contents: [{ role: 'user', parts: [{ text: options.prompt }] }],
        generationConfig: variants[index],
      });
      if (response.status === 400 && attempt === 0) {
        await response.body?.cancel();
        continue;
      }
      if (!response.ok) {
        logger.warn({ status: response.status, model: env.GEMINI_MODEL }, 'Gemini refused the request, using the built-in fallback');
        return null;
      }
      preferredFormat = index;
      const data = (await response.json()) as GeminiResponse;
      const text = (data.candidates?.[0]?.content?.parts ?? [])
        .filter((p) => !p.thought)
        .map((p) => p.text ?? '')
        .join('');
      const parsed = options.validate.safeParse(JSON.parse(text));
      if (parsed.success) return parsed.data;
      logger.warn({ issues: parsed.error.issues.slice(0, 3) }, 'Gemini answered in an unexpected shape, using the built-in fallback');
      return null;
    }
  } catch (error) {
    logger.warn({ error: String(error) }, 'Gemini is unavailable, using the built-in fallback');
  }
  return null;
}
