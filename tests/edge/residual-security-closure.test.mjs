import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const webhook = read('supabase/functions/fn-vapi-webhook/index.ts');
const session = read('supabase/functions/fn-vapi-session/index.ts');
const binding = read('supabase/functions/_shared/vapi_binding.ts');
const ratelimit = read('supabase/functions/_shared/ratelimit.ts');
const counters = read('supabase/migrations/20260820000001_atomic_rate_limit_counters.sql');
const magicLink = read('apps/family/src/app/api/auth/magic-link/route.ts');
const callback = read('apps/family/src/app/auth/callback/route.ts');
const familySession = read('apps/family/src/app/api/auth/session/route.ts');
const speechGuard = read('supabase/functions/_shared/speech_guard.ts');
const ai = read('supabase/functions/_shared/ai.ts');
const voice = read('supabase/functions/fn-voice-pipeline/index.ts');
const vapiClient = read('packages/vapi/src/vapiClient.ts');
const vapiHook = read('packages/vapi/src/useVapiCall.ts');
const config = read('supabase/config.toml');

assert.ok(binding.includes('VAPI_CALL_BINDING_SECRET'), 'call binding secret must be independent of the webhook secret');
assert.ok(binding.includes('mintVapiBinding') && binding.includes('verifyVapiBinding'), 'HMAC binding mint/verify required');
assert.ok(session.includes('getJwtUserId') && session.includes('assertSelf'), 'fn-vapi-session must be JWT-gated to self');
assert.ok(session.includes('rateLimit'), 'fn-vapi-session must rate-limit');
assert.ok(config.includes('[functions.fn-vapi-session]\nverify_jwt = true'), 'fn-vapi-session must verify JWT at the gateway');
assert.equal(config.includes('[functions.fn-vapi-session]\nverify_jwt = false'), false, 'fn-vapi-session must not be on the public JWT-false allowlist');

assert.ok(webhook.includes('verifyVapiBinding'), 'tool calls must verify the HMAC call binding');
assert.ok(webhook.includes('VAPI_TOOL_ELDER_ID_IGNORED'), 'claimed tool elder_id must be audited and ignored');
assert.ok(webhook.includes('bound.elderId'), 'tools must use the bound elder id');
assert.equal(/required:\s*\[\s*"elder_id"\s*\]/.test(webhook), false, 'VAPI tools must not require LLM-supplied elder_id');
assert.ok(webhook.includes('return json({ error: safeErrorMessage(e) }, 403, req)'), 'missing binding must 403');

assert.equal(vapiClient.includes('elder_id: this.config.elderId'), false, 'VAPI metadata must not send raw elder_id');
assert.ok(vapiClient.includes('binding_token: this.config.bindingToken'), 'VAPI metadata must send only the binding token');
assert.equal(vapiClient.includes('access_token'), false, 'VAPI client must not put a raw JWT in metadata');
assert.ok(vapiHook.includes('fn-vapi-session'), 'hook must mint a binding before start()');

assert.ok(counters.includes('rate_limit_counters'), 'atomic rate_limit_counters table required');
assert.ok(counters.includes('on conflict (key_hash, window_start)'), 'ratelimit_check must increment atomically');
assert.ok(ratelimit.includes('HAVEN_RATELIMIT_BACKEND'), 'memory backend must be explicit');
assert.ok(ratelimit.includes('503 Service temporarily unavailable: rate limiter backend failed'), 'prod-like RPC failure must fail closed');
assert.ok(ratelimit.includes('allowMemoryFallback'), 'in-memory fallback only for local/dev or forced memory backend');

assert.ok(magicLink.includes('code_challenge'), 'magic link must mint a PKCE challenge');
assert.ok(magicLink.includes('code_challenge_method') && magicLink.includes('s256'), 'PKCE method must be S256');
assert.ok(magicLink.includes('haven-pkce-verifier') || magicLink.includes('PKCE_COOKIE'), 'PKCE verifier must be stored in an httpOnly cookie');
assert.ok(callback.includes('grant_type=pkce'), 'callback must exchange the auth code server-side');
assert.ok(callback.includes('code_verifier'), 'callback must send the PKCE verifier');
assert.equal(existsSync(join(root, 'apps/family/src/app/auth/callback/page.tsx')), false, 'client hash-token callback page must be removed');
assert.ok(familySession.includes('Browser-supplied access tokens are not accepted'), 'session POST must reject browser-supplied tokens');

assert.ok(speechGuard.includes('BANNED_STT_PHRASES'), 'denylist lives in speech_guard');
assert.ok(speechGuard.includes('untrusted_user_speech'), 'speech must be wrapped as untrusted data');
assert.ok(speechGuard.includes('jailbreak') || speechGuard.includes('role_hijack'), 'jailbreak patterns required');
assert.ok(ai.includes('wrapUntrustedSpeech') && ai.includes('companionSystemPrompt'), 'companion LLM path must wrap speech');
assert.ok(voice.includes('guardUntrustedSpeech'), 'voice pipeline must use the shared speech guard');
assert.ok(webhook.includes('guardUntrustedSpeech'), 'VAPI companion path must use the shared speech guard');

console.log('residual security closure tests passed');
