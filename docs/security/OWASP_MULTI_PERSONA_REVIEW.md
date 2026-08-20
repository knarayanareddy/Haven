# OWASP Multi-Persona Security Review

Date: 2026-08-20  
Scope: HAVEN monorepo after production-wiring pass (no mock fallbacks in live apps, JWT-bound Edge Functions, consent-scoped family/carer access).  
Method: OWASP ASVS 4.0 + OWASP Top 10:2021, reviewed as four personas with conflicting incentives.

Personas:

1. **Malicious family member** — authenticated, partial consent, wants more data than granted.
2. **Compromised carer device** — professional account on a shared tablet, offline queue, MAR writes.
3. **External attacker / scam operator** — no session, wants account takeover, webhook injection, BSN, location.
4. **Honest older adult + DPO** — wants the product to fail closed, be understandable, and honour AVG.

This is a code review, not a hosted pentest. Residual hosted/device gates remain in `docs/implementation/PRIORITIZED_REMAINING_ISSUES.md`.

---

## A01 Broken Access Control

| Finding | Persona | Severity | Status |
|---|---|---|---|
| Family REST access is RLS + `family_can(permission)`. Edge Functions re-check JWT + relationship. Body `elder_id` is not trusted without `assertSelf` / `assertElderOrFamilyCan`. | Family | — | Mitigated |
| Carer MAR/handover/incident now require an assigned `carer_relationships` elder; demo UUID fallback removed. | Carer | — | Mitigated this pass |
| `fn-data-export` previously exported `userId` even after POA check of `body.elder_id`. Now exports `body.elder_id`. | Family/DPO | P0 | **Fixed this pass** |
| Family Next middleware only *annotates* required permission; it does not enforce it. Enforcement is RLS on the data plane. A family JWT that reaches `/dashboard/medicijnen` still cannot read meds without `can_view_medications`. | Family | P2 | Acceptable if RLS stays forced |
| In-memory 10s relationship cache in `authz.ts` can delay revocation. Documented compensating control. | Family | P2 | Residual |
| VAPI webhook is `verify_jwt = false`. Tool calls are bound to an HMAC `binding_token` minted by JWT-gated `fn-vapi-session`. LLM-supplied `elder_id` is ignored. Stolen `VAPI_WEBHOOK_SECRET` alone cannot mint bindings (`VAPI_CALL_BINDING_SECRET`, min 32 chars, independent). Empty `HAVEN_ENV` fail-closes the webhook secret. | External | P1 | **Mitigated in code** |

**Verdict:** Access control is the strongest part of the stack (forced RLS + deny-on-uncertainty). Do not weaken the VAPI secret path.

## A02 Cryptographic Failures

| Finding | Persona | Severity | Status |
|---|---|---|---|
| Sessions in Expo SecureStore with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. | Elder/Carer | — | Mitigated |
| Tink refresh tokens encrypted with required `TINK_TOKEN_ENCRYPTION_KEY`. | External | — | Mitigated |
| HMAC for PSD2 fail-closed; constant-time compare. | External | — | Mitigated |
| Family session cookie is httpOnly + SameSite=lax. `secure` only in production, correct for local HTTP. | External | — | Mitigated this pass |
| TTS cache signed URLs 300s. | External | P2 | Acceptable |

## A03 Injection

| Finding | Persona | Severity | Status |
|---|---|---|---|
| PostgREST parameterized filters; no string-built SQL in app clients. | External | — | Mitigated |
| BSN 11-proef sliding window on Edge payloads. | DPO | — | Mitigated |
| Voice STT is normalised (NFKC, bidi/zero-width stripped), denylisted, jailbreak-scanned, and wrapped in `<untrusted_user_speech>` before the companion LLM. Not a semantic firewall — paraphrase remains a residual product risk. | Scam operator | P2 | **Mitigated in code** (R4); paraphrase still possible |
| Notification templates strip `{{ }}` / HTML. | External | — | Mitigated |
| `fn-buurt-match` duplicate `const uuidRegex` was a SyntaxError (function would not boot). **Fixed this pass.** | All | P0 | Fixed |

## A04 Insecure Design

| Finding | Persona | Severity | Status |
|---|---|---|---|
| Medication cannot be marked taken from a single voice utterance (repeat-back). | DPO | — | Mitigated |
| Empty voice transcript no longer defaults to “I took my pills”. **Fixed this pass.** | Elder | P0 | Fixed |
| Crisis regex is broad (`help`, `pijn`). False positives notify family. Preferable to false negatives, but noisy. | Family | P2 | Product choice |
| Familiar Voice cloning is gated; crisis forces neutral voice. | Elder | — | Mitigated |
| BUURT identity only after double opt-in; UI no longer invents neighbours from mock data. | DPO | — | Mitigated this pass |

## A05 Security Misconfiguration

| Finding | Persona | Severity | Status |
|---|---|---|---|
| CORS no longer reflects unmatched browser origins (native apps without Origin still get first allowlist entry). **Fixed this pass.** | External | P1 | Fixed |
| `havenHandler` now maps 401/403/422/429 instead of flattening everything to 400. **Fixed this pass.** | All | P2 | Fixed |
| Rate limit defaults to atomic `ratelimit_check` over `rate_limit_counters`. Staging/production fail closed (503) if the RPC errors. In-memory Map only when `HAVEN_RATELIMIT_BACKEND=memory` or local/dev fallback. | External | P1 | **Mitigated in code** |
| Carer demo password login only when `EXPO_PUBLIC_ENABLE_DEMO=true` (no longer `__DEV__`). **Fixed this pass.** | External | P1 | Fixed |
| Family CSP: `script-src 'self' 'unsafe-inline'` (Next hydration). No `unsafe-eval`. | External | P2 | Residual |

## A06 Vulnerable Components

Pinned lockfile, `pnpm audit --audit-level=high` in CI, TruffleHog, Deno import pinning. Expo/RN/Next are current major lines. Residual: keep running `pnpm audit` on every release; GHSA ignore list must not grow silently.

## A07 Identification & Authentication Failures

| Finding | Persona | Severity | Status |
|---|---|---|---|
| Elder/carer/family use Supabase OTP/magic link. No DigiD (explicitly deferred). | DPO | P2 | Documented |
| Carer PIN compare is local-only and does not mint a JWT. Biometric only unlocks if a stored session exists. Email OTP remains the authn path. | Carer | P2 | Acceptable |
| Family magic-link uses PKCE S256: server mints `code_challenge`, stores `code_verifier` in httpOnly `haven-pkce-verifier`, GET `/auth/callback` exchanges `?code=` server-side. Browser-supplied `access_token` is rejected. | External | P2 | **Mitigated in code** |
| Rate limit 30/min per JWT/IP. | External | — | Mitigated |

## A08 Software & Data Integrity

| Finding | Persona | Severity | Status |
|---|---|---|---|
| Idempotency keys on mutation functions. Offline queue claims rows atomically. | Carer | — | Mitigated |
| VAPI tool `send_family_message` wrote `messages` (table does not exist). Now `family_messages` with `sender_role`. **Fixed this pass.** | Elder | P0 | Fixed |
| Feature matrix still claims every feature “Implemented”; do not treat that JSON as a security control. | DPO | P2 | Process |

## A09 Security Logging & Monitoring Failures

Authz denials write `audit_log`. Push failures write `device_health_events`. `safeErrorMessage` strips internals. Sentry DSN allowlisted. Residual: hosted log drain + alerting still a human gate.

## A10 Server-Side Request Forgery

Edge Functions call OpenAI, ElevenLabs, Expo Push, WhatsApp, Tink. URLs are constants or env, not caller-controlled (except signed storage paths which are folder-bounded). Browser Shield still sends up to 4k of page text — treat as untrusted input (already hashed/scored, not stored raw in scam pipeline). Residual P2: do not persist raw page text.

---

## Persona walkthroughs

### 1. Malicious family member
Tries to read medications without `can_view_medications`. RLS denies. Tries to call `fn-voice-pipeline` for the elder: allowed only with `messages` permission or carer relation. Tries GDPR export of the elder: now correctly scoped to `body.elder_id` after POA check — without POA, `assertSelfOrVerifiedGuardian` denies. Tries family dashboard route without cookie: redirected to `/inloggen`.

### 2. Compromised carer tablet
Offline queue is partitioned by carerId+elderId. MAR write requires assigned elder; no nil UUID. Stolen session in SecureStore is device-unlock gated. Shared-tablet risk remains: one unlocked carer session can write MAR for assigned elders. Operational control: short session TTL + biometric re-auth on resume (not fully enforced today — P2).

### 3. External attacker
No JWT: user functions 401. Internal functions need `HAVEN_INTERNAL_KEY` (no service-role fallback). PSD2 webhook without secret fail-closed. VAPI without secret fail-closed unless `HAVEN_ENV=local|dev`. Tool calls additionally need a binding minted with `VAPI_CALL_BINDING_SECRET`. CORS will not echo a random website origin. Remaining high-value target: steal both VAPI secrets, or a family JWT.

### 4. Honest elder + DPO
No BSN by design. Precise location TTL 24h. Companion memory elder-private. Buurt mock neighbours removed. Erasure path exists (`gdpr_complete_erasure` + `fn-right-to-erasure`). Export is now the elder’s data when a guardian requests it. Copy is NL B1 via `translateElderError`. Residual: DPO signature, DPIA, vendor DPAs, external pentest, older-adult usability — still human gates.

---

## Residual risk register (after this pass)

| ID | Risk | Severity | Owner |
|---|---|---|---|
| R1 | VAPI webhook secret = full tool-call power | P1 | **Mitigated in code** (`fn-vapi-session` HMAC binding; tools ignore `elder_id`) |
| R2 | In-memory rate limit across isolates | P1 | **Mitigated in code** (atomic `rate_limit_counters`; 503 fail-closed). Authz 10s cache remains P2. |
| R3 | Family magic-link implicit flow (hash tokens) | P2 | **Mitigated in code** (PKCE S256 + server callback; browser tokens rejected) |
| R4 | STT/LLM prompt injection beyond denylist | P2 | **Mitigated in code** (`speech_guard` + untrusted wrap). Paraphrase still possible without a semantic firewall. |
| R5 | Hosted staging negative authz tests | P0 (process) | **Runnable** `tests/integration/negative-authz.test.mjs` (source always; live HTTP when `HAVEN_LIVE_RLS=1`). Wired into `smoke:hosted`. Hosted run still needs real credentials. |
| R6 | Physical device permission/Doze/offline validation | P1 | Mobile |
| R7 | DPIA / DPA / pentest / older-adult usability | P0 (legal) | DPO |

Honest label remains: **`rc-preproduction-local-green`**. Software trust boundaries are production-shaped; launch still needs hosted evidence and legal sign-off.
