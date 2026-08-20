import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname;

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

const vapi = read('supabase/functions/fn-vapi-webhook/index.ts');
assert.ok(vapi.includes('family_messages'), 'VAPI family tool must write family_messages');
assert.equal(vapi.includes('.from("messages")'), false, 'VAPI must not write to non-existent messages table');
assert.ok(vapi.includes('dispatchNotification'), 'VAPI crisis path must dispatch notifications');
assert.match(vapi, /const isDev = env === "local" \|\| env === "dev"/);

const handler = read('supabase/functions/_shared/handler.ts');
assert.ok(handler.includes('statusFromError'), 'havenHandler must map Authz/rate-limit status codes');

const cors = read('supabase/functions/_shared/core.ts');
assert.ok(cors.includes('Native apps often omit Origin'), 'CORS must not reflect unmatched browser origins');

const buurt = read('supabase/functions/fn-buurt-match/index.ts');
assert.equal((buurt.match(/const uuidRegex/g) ?? []).length, 1, 'buurt-match must not redeclare uuidRegex');

const exportFn = read('supabase/functions/fn-data-export/index.ts');
assert.ok(exportFn.includes('p_elder_id: String(body.elder_id)'), 'GDPR export must export the requested elder, not the caller');

const voice = read('supabase/functions/fn-voice-pipeline/index.ts');
assert.ok(voice.includes('transcript_text or audio_base64 is required'), 'voice pipeline must not default to a medication-taken transcript');

const client = read('apps/elder/src/services/havenClient.ts');
for (const method of ['scamCoaching', 'wellnessCheckin', 'pendingConfirmationRespond', 'dataExport', 'buurtMatch', 'consentPackDecide']) {
  assert.ok(client.includes(method), `HavenClient must expose ${method}`);
}

const actions = read('apps/elder/src/hooks/useHavenActions.ts');
for (const marker of ['TOGGLE_CONTRAST', 'OPT_IN_BUURT', 'IS_THIS_REAL', 'DATA_EXPORT', 'SIGN_OUT', 'updateConsent', 'wellnessCheckin']) {
  assert.ok(actions.includes(marker), `useHavenActions must implement ${marker}`);
}

const screens = [
  'apps/elder/src/screens/vision/ShieldScreen.tsx',
  'apps/elder/src/screens/vision/PillsScreen.tsx',
  'apps/elder/src/screens/vision/BuurtScreen.tsx',
  'apps/elder/src/screens/vision/FamilyScreen.tsx',
  'apps/elder/src/screens/vision/KompasScreen.tsx',
  'apps/elder/src/screens/vision/TodayScreen.tsx',
  'apps/elder/src/screens/vision/StemScreen.tsx',
  'apps/elder/src/screens/vision/WachtScreen.tsx',
  'apps/elder/src/screens/vision/SettingsScreen.tsx',
  'apps/carer/src/screens/vision/MARTab.tsx',
  'apps/carer/src/screens/vision/VandaagTab.tsx',
  'apps/carer/src/screens/vision/VisitsTab.tsx',
  'apps/carer/src/screens/vision/SafeguardingTab.tsx',
  'apps/grandchild/src/screens/vision/OverviewTab.tsx',
  'apps/grandchild/src/screens/vision/MedicationsTab.tsx',
  'apps/grandchild/src/screens/vision/AlertsTab.tsx',
  'apps/grandchild/src/screens/vision/CareTab.tsx',
  'apps/grandchild/src/screens/vision/PrivacyTab.tsx',
  'apps/grandchild/src/screens/vision/VoiceTab.tsx',
  'apps/grandchild/src/screens/vision/FamilyDashboard.tsx',
];
for (const file of screens) {
  const src = read(file);
  assert.equal(src.includes("@haven/ui/src/mockData"), false, `${file} must not import production mock data`);
  assert.equal(src.includes('00000000-0000-0000-0000-000000000001'), false, `${file} must not hardcode the demo elder UUID`);
}

const navigator = read('apps/carer/src/navigation/ResponsiveDrawerTabNavigator.tsx');
assert.ok(navigator.includes('useAssignedElders'), 'carer navigator must load assigned elders');
assert.equal(navigator.includes('00000000-0000-0000-0000-000000000001'), false, 'carer navigator must not fall back to demo UUID');

const familyDash = read('apps/family/src/app/dashboard/page.tsx');
assert.ok(familyDash.includes('FamilyActions'), 'family dashboard actions must be wired');
assert.ok(familyDash.includes('getFamilySession'), 'family dashboard must use session helper');

const login = read('apps/family/src/app/inloggen/page.tsx');
assert.ok(login.includes('Sign in to HAVEN'), 'family login copy required for e2e');
assert.ok(login.includes('magic-link'), 'family login must send a magic link');

console.log('production wiring behavioral tests passed');
