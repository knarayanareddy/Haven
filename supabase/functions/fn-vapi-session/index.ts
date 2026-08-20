import { corsHeaders, json, readJsonBody, recordMetric, safeErrorMessage } from "../_shared/core.ts";
import { assertSelf, getJwtUserId } from "../_shared/authz.ts";
import { validateBody } from "../_shared/validation.ts";
import { rateLimit } from "../_shared/ratelimit.ts";
import { mintVapiBinding } from "../_shared/vapi_binding.ts";

function statusFromError(e: unknown): number {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("Missing bearer") || msg.includes("Invalid bearer") || msg.includes("Authentication failed")) return 401;
  if (e && typeof e === "object" && "status" in e && typeof (e as { status: unknown }).status === "number") {
    return (e as { status: number }).status;
  }
  if (msg.includes("429") || msg.startsWith("Rate limit")) return 429;
  if (msg.includes("403") || msg.includes("not allowed") || msg.includes("Forbidden")) return 403;
  return 400;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  const started = Date.now();
  try {
    await rateLimit(req, "fn-vapi-session");
    const body = await readJsonBody(req) as Record<string, unknown>;
    validateBody(body, { elder_id: "uuid" }, { allowUnknown: true });
    const userId = await getJwtUserId(req);
    assertSelf(userId, String(body.elder_id), "VAPI session");
    const locale = body.locale === "en-GB" ? "en-GB" : "nl-NL";
    const minted = await mintVapiBinding(String(body.elder_id), locale);
    await recordMetric("fn-vapi-session", started, "success");
    return json({ success: true, ...minted }, 200, req);
  } catch (e) {
    await recordMetric("fn-vapi-session", started, "error");
    return json({ error: safeErrorMessage(e) }, statusFromError(e), req);
  }
});
