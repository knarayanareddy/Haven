import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const webhook = read('supabase/functions/fn-vapi-webhook/index.ts');
const session = read('supabase/functions/fn-vapi-session/index.ts');
const exportFn = read('supabase/functions/fn-data-export/index.ts');
const voice = read('supabase/functions/fn-voice-pipeline/index.ts');
const familySession = read('apps/family/src/app/api/auth/session/route.ts');

assert.ok(webhook.includes('verifyVapiBinding'), 'webhook tools require a call binding');
assert.ok(webhook.includes('403'), 'missing binding returns 403');
assert.ok(webhook.includes('VAPI_TOOL_ELDER_ID_IGNORED'), 'LLM-supplied elder_id is ignored');
assert.ok(session.includes('getJwtUserId') && session.includes('assertSelf'), 'vapi session is self-only');
assert.ok(exportFn.includes('p_elder_id: String(body.elder_id)'), 'export is scoped to the requested elder');
assert.ok(voice.includes('getJwtUserId'), 'voice pipeline requires a JWT');
assert.ok(familySession.includes('Browser-supplied access tokens are not accepted'), 'family session POST does not accept hash tokens');

console.log('negative authz source contracts passed');

const live = process.env.HAVEN_LIVE_RLS === '1';
if (!live) {
  console.log('live negative authz skipped; set HAVEN_LIVE_RLS=1 with hosted JWTs to run HTTP checks');
  process.exit(0);
}

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
const elderId = process.env.HAVEN_TEST_ELDER_ID;
const elderJwt = process.env.HAVEN_TEST_ELDER_JWT;
const familyJwt = process.env.HAVEN_TEST_FAMILY_JWT;
const unrelatedJwt = process.env.HAVEN_TEST_UNRELATED_JWT;
assert.ok(url && anon && elderId && elderJwt, 'live negative authz requires SUPABASE_URL, SUPABASE_ANON_KEY, HAVEN_TEST_ELDER_ID, HAVEN_TEST_ELDER_JWT');

async function fn(name, { jwt, secret, body, extraHeaders } = {}) {
  const headers = { 'content-type': 'application/json', apikey: anon };
  if (jwt) headers.authorization = `Bearer ${jwt}`;
  if (secret) headers['x-vapi-secret'] = secret;
  if (extraHeaders) Object.assign(headers, extraHeaders);
  const response = await fetch(`${url}/functions/v1/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body ?? {}),
  });
  const text = await response.text();
  let parsed;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: response.status, body: parsed };
}

async function rest(jwt, path) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: anon, authorization: `Bearer ${jwt}` },
  });
  const text = await response.text();
  let parsed;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: response.status, body: parsed };
}

async function rpc(jwt, name, args) {
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: anon, authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await response.text();
  let parsed;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: response.status, body: parsed };
}

const noJwt = await fn('fn-vapi-session', { body: { elder_id: elderId } });
assert.ok(noJwt.status === 401 || noJwt.status === 403, `user function without JWT must be denied, got ${noJwt.status}`);

if (unrelatedJwt) {
  const unrelatedMeds = await rest(unrelatedJwt, `medications?elder_id=eq.${elderId}&select=id,elder_id`);
  assert.ok([200, 206].includes(unrelatedMeds.status), 'unrelated query should not error');
  assert.equal(Array.isArray(unrelatedMeds.body) ? unrelatedMeds.body.length : 0, 0, 'unrelated user must not see elder medications');
}

if (familyJwt) {
  const familyExport = await rpc(familyJwt, 'export_elder_data', { p_elder_id: elderId });
  assert.ok(familyExport.status >= 400, 'family cannot export elder-private data');
}

const webhookNoSecret = await fn('fn-vapi-webhook', {
  body: { type: 'tool-calls', toolCallList: [{ id: 't1', function: { name: 'confirm_medication', arguments: { transcript: 'taken', elder_id: elderId } } }] },
});
assert.equal(webhookNoSecret.status, 401, 'VAPI webhook without secret must 401');

const webhookSecret = process.env.VAPI_WEBHOOK_SECRET;
if (webhookSecret) {
  const webhookNoBinding = await fn('fn-vapi-webhook', {
    secret: webhookSecret,
    body: {
      type: 'tool-calls',
      toolCallList: [{ id: 't1', function: { name: 'confirm_medication', arguments: { transcript: 'taken', elder_id: elderId } } }],
    },
  });
  assert.equal(webhookNoBinding.status, 403, 'VAPI webhook with secret but no call binding must 403');
}

console.log('live negative authz tests passed');
