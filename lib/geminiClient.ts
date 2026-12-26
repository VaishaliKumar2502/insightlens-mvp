import { asArray, asObject, asString } from "./evidenceModel";

export const GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const BLOCKED_FINISH_REASONS = new Set([
  "SAFETY",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
  "IMAGE_SAFETY",
  "OTHER",
]);

export type GeminiClientErrorKind =
  | "quota"
  | "rate"
  | "auth"
  | "model-access"
  | "network"
  | "blocked"
  | "invalid-response";

export type GeminiClientErrorCode =
  | "api-error"
  | "network"
  | "non-json"
  | "blocked"
  | "empty-candidates"
  | "truncated"
  | "empty-text";

interface GeminiClientErrorOptions {
  status?: number;
  suffix?: string;
  rawMessage?: string;
  reason?: string;
  finishReason?: string;
}

export class GeminiClientError extends Error {
  readonly kind: GeminiClientErrorKind;
  readonly code: GeminiClientErrorCode;
  readonly status?: number;
  readonly suffix: string;
  readonly rawMessage: string;
  readonly reason: string;
  readonly finishReason: string;

  constructor(
    kind: GeminiClientErrorKind,
    code: GeminiClientErrorCode,
    options: GeminiClientErrorOptions = {}
  ) {
    super(options.reason || options.suffix || options.rawMessage || "Gemini request failed");
    this.name = "GeminiClientError";
    this.kind = kind;
    this.code = code;
    this.status = options.status;
    this.suffix = options.suffix ?? "";
    this.rawMessage = options.rawMessage ?? "";
    this.reason = options.reason ?? "";
    this.finishReason = options.finishReason ?? "";
  }
}

function redactSecrets(message: string, apiKey: string): string {
  let safe = message;
  if (apiKey) safe = safe.split(apiKey).join("[redacted]");
  return safe
    .replace(/key=[^&\s"']+/gi, "key=[redacted]")
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[redacted]")
    .slice(0, 600);
}

function classifyApiError(
  status: number,
  errorPayload: unknown,
  statusText: string,
  apiKey: string
): GeminiClientError {
  const errorObject = asObject(asObject(errorPayload).error);
  const details = asArray(errorObject.details)
    .map((entry) => asString(asObject(entry).reason) || asString(entry))
    .filter(Boolean)
    .join(", ");
  const rawMessage = redactSecrets(
    asString(errorObject.message) || asString(asObject(errorPayload).message) || statusText,
    apiKey
  );
  const combined = `${rawMessage} ${redactSecrets(details, apiKey)}`.toLowerCase();
  const suffix = rawMessage || `HTTP ${status}`;
  const options = { status, suffix, rawMessage };

  if (combined.includes("quota") || combined.includes("resource_exhausted")) {
    return new GeminiClientError("quota", "api-error", options);
  }

  if (status === 429 || combined.includes("rate limit") || combined.includes("too many requests")) {
    return new GeminiClientError("rate", "api-error", options);
  }

  if (
    status === 401 ||
    combined.includes("api key not valid") ||
    combined.includes("api_key_invalid") ||
    combined.includes("invalid api key") ||
    combined.includes("revoked") ||
    combined.includes("expired")
  ) {
    return new GeminiClientError("auth", "api-error", options);
  }

  if (
    status === 403 ||
    status === 404 ||
    combined.includes("permission denied") ||
    combined.includes("not enabled") ||
    combined.includes("not found") ||
    combined.includes("access not configured")
  ) {
    return new GeminiClientError("model-access", "api-error", options);
  }

  return new GeminiClientError("network", "api-error", options);
}

function extractGeneratedText(data: unknown, apiKey: string): string {
  const root = asObject(data);
  const blockReason = asString(asObject(root.promptFeedback).blockReason).trim();
  if (blockReason) {
    throw new GeminiClientError("blocked", "blocked", {
      reason: redactSecrets(blockReason, apiKey),
    });
  }

  const candidates = asArray(root.candidates);
  if (candidates.length === 0) {
    throw new GeminiClientError("invalid-response", "empty-candidates", {
      reason: "Gemini returned no model candidates.",
    });
  }

  const candidate = asObject(candidates[0]);
  const finishReason = asString(candidate.finishReason).trim().toUpperCase();
  if (BLOCKED_FINISH_REASONS.has(finishReason)) {
    throw new GeminiClientError("blocked", "blocked", {
      reason: finishReason,
      finishReason,
    });
  }

  if (finishReason === "MAX_TOKENS" || finishReason === "RECITATION") {
    throw new GeminiClientError("invalid-response", "truncated", {
      finishReason,
    });
  }

  const parts = asArray(asObject(candidate.content).parts);
  const resultText = parts
    .map((part) => asString(asObject(part).text))
    .join("")
    .trim();

  if (!resultText) {
    throw new GeminiClientError("invalid-response", "empty-text");
  }

  return resultText;
}

async function fetchGeminiResponse(
  apiKey: string,
  prompt: string,
  includeUserRole: boolean,
  maxOutputTokens: number | undefined
): Promise<unknown> {
  const content: { role?: string; parts: { text: string }[] } = {
    parts: [{ text: prompt }],
  };
  if (includeUserRole) content.role = "user";

  const generationConfig: { responseMimeType: string; maxOutputTokens?: number } = {
    responseMimeType: "application/json",
  };
  if (maxOutputTokens !== undefined) generationConfig.maxOutputTokens = maxOutputTokens;

  let response: Response;
  try {
    response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [content],
        generationConfig,
      }),
    });
  } catch (error) {
    const message = redactSecrets(
      error instanceof Error ? error.message : "Network error",
      apiKey
    );
    throw new GeminiClientError("network", "network", { reason: message });
  }

  let data: unknown = {};
  try {
    data = await response.json();
  } catch {
    if (!response.ok) {
      throw classifyApiError(response.status, {}, response.statusText, apiKey);
    }
    throw new GeminiClientError("invalid-response", "non-json", {
      reason: "Gemini returned a non-JSON HTTP response.",
    });
  }

  if (!response.ok) {
    throw classifyApiError(response.status, data, response.statusText, apiKey);
  }

  return data;
}

export async function requestGeminiText(options: {
  apiKey: string;
  prompt: string;
  includeUserRole?: boolean;
  maxOutputTokens?: number;
}): Promise<string> {
  const data = await fetchGeminiResponse(
    options.apiKey,
    options.prompt,
    options.includeUserRole ?? false,
    options.maxOutputTokens
  );
  return extractGeneratedText(data, options.apiKey);
}
