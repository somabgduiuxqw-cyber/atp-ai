export type ApiEnv = {
  BOT_API_KEY?: string;
  AI_API_BASE_URL?: string;
  AI_API_KEY?: string;
  AI_DEFAULT_MODEL?: string;
  AI_MODELS?: string;
};

const json = (data: unknown, status = 200, extra: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });

function equalSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function getModels(env: ApiEnv): string[] {
  const configured = (env.AI_MODELS || "").split(",").map(v => v.trim()).filter(Boolean);
  return [...new Set(configured)].slice(0, 40);
}

function error(message: string, type: string, status: number) {
  return json({ error: { message, type } }, status);
}

export async function handleApi(req: Request, env: ApiEnv): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Authorization,Content-Type" } });
  }

  if (req.method === "GET" && (path === "/api/health" || path === "/api/v1/health")) {
    return json({ ok: true, service: "ATP AI API", version: "v1" });
  }

  if (req.method === "GET" && path === "/api/v1/models") {
    const models = getModels(env);
    return json({ object: "list", data: models.map(id => ({ id, object: "model", owned_by: "configured-provider" })) }, 200, { "Cache-Control": "public, max-age=300, s-maxage=300" });
  }

  if (req.method !== "POST" || !["/api/v1/chat", "/api/v1/chat/completions"].includes(path)) {
    return error("Route not found", "not_found", 404);
  }

  const expected = env.BOT_API_KEY || "";
  const auth = req.headers.get("authorization") || "";
  const supplied = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!expected || !supplied || !equalSecret(expected, supplied)) {
    return error("Invalid or missing API key", "authentication_error", 401);
  }

  const base = (env.AI_API_BASE_URL || "").replace(/\/+$/, "");
  const providerKey = env.AI_API_KEY || "";
  if (!base || !providerKey) return error("AI provider is not configured", "configuration_error", 503);

  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > 48_000) return error("Request is too large (48 KB maximum)", "request_too_large", 413);

  let body: any;
  try { body = await req.json(); } catch { return error("Body must be valid JSON", "invalid_request_error", 400); }

  const models = getModels(env);
  const model = typeof body?.model === "string" ? body.model : (env.AI_DEFAULT_MODEL || models[0] || "");
  if (!model || !models.includes(model)) return error("Model is not enabled on this server", "invalid_request_error", 400);

  let messages: Array<{ role: string; content: string }>;
  if (path === "/api/v1/chat") {
    if (typeof body?.message !== "string" || !body.message.trim()) return error("A non-empty message is required", "invalid_request_error", 400);
    messages = [{ role: "user", content: body.message.trim() }];
  } else {
    if (!Array.isArray(body?.messages) || body.messages.length < 1 || body.messages.length > 24) return error("messages must contain 1–24 entries", "invalid_request_error", 400);
    messages = [];
    for (const item of body.messages) {
      if (!item || !["system", "user", "assistant"].includes(item.role) || typeof item.content !== "string" || item.content.length > 8000) {
        return error("Each message needs a valid role and text content (8,000 characters maximum)", "invalid_request_error", 400);
      }
      messages.push({ role: item.role, content: item.content });
    }
  }
  if (messages.reduce((n, m) => n + m.content.length, 0) > 16_000) return error("Combined message text exceeds 16,000 characters", "request_too_large", 413);

  try {
    const upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${providerKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, stream: false }),
    });
    const result: any = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const detail = result?.error?.message || `Provider returned HTTP ${upstream.status}`;
      return error(String(detail).slice(0, 300), "provider_error", 502);
    }
    const answer = result?.choices?.[0]?.message?.content;
    if (typeof answer !== "string") return error("Provider returned an unsupported response", "provider_error", 502);

    if (path === "/api/v1/chat") return json({ ok: true, model, reply: answer });
    return json({
      id: result.id || `chatcmpl-atp-${Date.now()}`,
      object: "chat.completion",
      created: result.created || Math.floor(Date.now() / 1000),
      model,
      choices: [{ index: 0, message: { role: "assistant", content: answer }, finish_reason: result.choices?.[0]?.finish_reason || "stop" }],
    });
  } catch {
    return error("Could not reach the AI provider", "provider_connection_error", 502);
  }
}
