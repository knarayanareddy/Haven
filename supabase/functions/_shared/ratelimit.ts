// Production rate limiter: atomic Supabase counters across isolates.
// In-memory Map is only allowed when HAVEN_RATELIMIT_BACKEND=memory or HAVEN_ENV is local/dev
// AND the database RPC is unavailable.

export class RateLimitBreachError extends Error {
  constructor(message: string, public readonly retryAfterSeconds: number) {
    super(message);
    this.name = "RateLimitBreachError";
    (this as unknown as { status: number }).status = 429;
  }
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets) {
    if (now > entry.resetAt) buckets.delete(key);
  }
}, 60_000);

function havenEnv(): string {
  return Deno.env.get("HAVEN_ENV") ?? "";
}

function memoryBackendForced(): boolean {
  return Deno.env.get("HAVEN_RATELIMIT_BACKEND") === "memory";
}

function allowMemoryFallback(): boolean {
  if (memoryBackendForced()) return true;
  const env = havenEnv();
  return env === "local" || env === "dev";
}

async function resolveCallerId(req: Request): Promise<string> {
  let jwtSub = "";
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Bearer ")) {
    try {
      const { getJwtUserId } = await import("./authz.ts");
      jwtSub = await getJwtUserId(req);
    } catch {
      // invalid or expired JWT
    }
  }

  const deviceHint = req.headers.get("x-haven-device-session-id") ?? req.headers.get("x-haven-device-id") ?? "";
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for") ?? "unknown";

  let callerId;
  if (jwtSub) {
    callerId = (deviceHint === jwtSub) ? deviceHint : jwtSub;
  } else {
    callerId = ip;
  }

  if (!callerId || callerId === "unknown") {
    const err = new Error("400 Bad Request: Anonymous requests missing valid IP or Auth gateway identifiers sit blocked immediately.");
    (err as unknown as { status: number }).status = 400;
    throw err;
  }

  return callerId;
}

export function getRateLimitBuckets() {
  return buckets;
}

async function supabaseRateLimit(fnName: string, callerId: string, maxRequests: number, windowMs: number): Promise<"allowed" | "limited" | "error"> {
  const key = `${fnName}:${callerId}`;
  const windowStart = new Date().toISOString();

  try {
    const { admin, sha256 } = await import("./core.ts");
    const db = admin();
    const keyHash = await sha256(key);

    const { data, error } = await db.rpc("ratelimit_check", {
      p_key_hash: keyHash,
      p_window_start: windowStart,
      p_max_requests: maxRequests,
    });

    if (error) {
      return "error";
    }
    return data === true ? "allowed" : "limited";
  } catch {
    return "error";
  }
}

function memoryRateLimit(fnName: string, callerId: string, maxRequests: number, windowMs: number): void {
  const key = `${fnName}:${callerId}`;
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now > entry.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  entry.count++;
  if (entry.count > maxRequests) {
    const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
    throw new RateLimitBreachError(`429 Too Many Requests: Rate limit exceeded for ${fnName}.`, Math.max(1, retryAfterSec));
  }
}

export async function rateLimit(
  req: Request,
  fnName: string,
  maxRequests = 30,
  windowSeconds = 60
): Promise<void> {
  const windowMs = windowSeconds * 1000;
  const callerId = await resolveCallerId(req);

  if (!memoryBackendForced()) {
    const status = await supabaseRateLimit(fnName, callerId, maxRequests, windowMs);
    if (status === "limited") {
      throw new RateLimitBreachError(`429 Too Many Requests: Rate limit exceeded for ${fnName}.`, windowSeconds);
    }
    if (status === "allowed") {
      return;
    }
    if (!allowMemoryFallback()) {
      const err = new Error("503 Service temporarily unavailable: rate limiter backend failed");
      (err as unknown as { status: number }).status = 503;
      throw err;
    }
  }

  memoryRateLimit(fnName, callerId, maxRequests, windowMs);
}
