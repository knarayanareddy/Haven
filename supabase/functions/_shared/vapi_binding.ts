const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function bindingSecret(): string {
  const secret = Deno.env.get("VAPI_CALL_BINDING_SECRET") ?? "";
  if (secret.length < 32) {
    throw new Error("VAPI_CALL_BINDING_SECRET is not configured");
  }
  return secret;
}

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlFromString(text: string): string {
  return b64url(new TextEncoder().encode(text));
}

async function hmacSha256(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return b64url(new Uint8Array(mac));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    let dummy = 0;
    const max = Math.max(a.length, b.length, 1);
    for (let i = 0; i < max; i++) dummy |= a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length);
    void dummy;
    return false;
  }
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

export async function mintVapiBinding(elderId: string, locale: "nl-NL" | "en-GB"): Promise<{ binding_token: string; expires_at: string }> {
  if (!UUID_RE.test(elderId)) throw new Error("elder_id must be a uuid");
  const expMs = Date.now() + 5 * 60_000;
  const payload = JSON.stringify({
    elder_id: elderId,
    locale,
    exp: expMs,
    nonce: crypto.randomUUID(),
  });
  const payloadPart = b64urlFromString(payload);
  const sig = await hmacSha256(bindingSecret(), payloadPart);
  return {
    binding_token: `${payloadPart}.${sig}`,
    expires_at: new Date(expMs).toISOString(),
  };
}

export async function verifyVapiBinding(token: string | undefined | null): Promise<{ elderId: string; locale: "nl-NL" | "en-GB" }> {
  if (!token || !token.includes(".")) throw new Error("403: VAPI call binding is required");
  const [payloadPart, sig] = token.split(".");
  if (!payloadPart || !sig) throw new Error("403: VAPI call binding is required");
  const expected = await hmacSha256(bindingSecret(), payloadPart);
  if (!timingSafeEqual(sig, expected)) throw new Error("403: VAPI call binding is invalid");

  let json: { elder_id?: string; locale?: string; exp?: number };
  try {
    const padded = payloadPart.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((payloadPart.length + 3) % 4);
    json = JSON.parse(atob(padded)) as { elder_id?: string; locale?: string; exp?: number };
  } catch {
    throw new Error("403: VAPI call binding is invalid");
  }
  if (!json.elder_id || !UUID_RE.test(json.elder_id)) throw new Error("403: VAPI call binding is invalid");
  if (typeof json.exp !== "number" || json.exp < Date.now()) throw new Error("403: VAPI call binding has expired");
  const locale = json.locale === "en-GB" ? "en-GB" : "nl-NL";
  return { elderId: json.elder_id, locale };
}

export function extractVapiBindingToken(body: Record<string, unknown>): string | null {
  const candidates: unknown[] = [
    body,
    (body as { message?: Record<string, unknown> }).message,
    (body as { call?: Record<string, unknown> }).call,
    ((body as { message?: { call?: Record<string, unknown> } }).message)?.call,
    ((body as { message?: { call?: { metadata?: Record<string, unknown> } } }).message)?.call?.metadata,
    ((body as { call?: { metadata?: Record<string, unknown> } }).call)?.metadata,
    (body as { metadata?: Record<string, unknown> }).metadata,
  ];
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") continue;
    const rec = candidate as Record<string, unknown>;
    const token = rec.binding_token ?? rec.haven_binding_token;
    if (typeof token === "string" && token.length > 8) return token;
    if (rec.metadata && typeof rec.metadata === "object") {
      const nested = (rec.metadata as Record<string, unknown>).binding_token;
      if (typeof nested === "string" && nested.length > 8) return nested;
    }
  }
  return null;
}
