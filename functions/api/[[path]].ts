import { handleApi, type ApiEnv } from "../../server/api";
import { getDatabase, type CloudflareEnv } from "../_shared/env";

interface Env extends ApiEnv, CloudflareEnv {}
interface PagesContext {
  request: Request;
  env: Env;
}

export const onRequest = async (context: PagesContext): Promise<Response> => {
  const url = new URL(context.request.url);
  if (context.request.method === "GET" && url.pathname.replace(/\\/+$/, "") === "/api/v1/db/status") {
    try {
      const db = getDatabase(context.env);
      await db.prepare("SELECT 1 AS ok").first();
      return Response.json({ ok: true, database: "connected" }, {
        headers: { "Cache-Control": "no-store" }
      });
    } catch {
      return Response.json({ ok: false, database: "unavailable" }, {
        status: 503,
        headers: { "Cache-Control": "no-store" }
      });
    }
  }
  return handleApi(context.request, context.env);
};
