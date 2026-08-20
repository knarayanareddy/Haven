import type { BuurtDiscoverOutput, ScamPipelineInput, ScamPipelineOutput, VoicePipelineInput, VoicePipelineOutput } from '@haven/contracts/src/haven';

import { translateElderError } from './errorMapper';

export interface HavenClientConfig {
  supabaseUrl: string;
  accessToken: string;
  supabaseAnonKey?: string;
}

export class HavenClient {
  constructor(private readonly config: HavenClientConfig) {}

  private headers(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${this.config.accessToken}`,
      'content-type': 'application/json',
      accept: 'application/json',
      ...extra,
    };
    const anonKey = this.config.supabaseAnonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    if (anonKey) headers.apikey = anonKey;
    return headers;
  }

  async invoke<T>(fn: string, body: unknown, opts?: { idempotencyKey?: string }): Promise<T> {
    const extra: Record<string, string> = {};
    const idem = opts?.idempotencyKey ?? (body as { idempotency_key?: string } | null)?.idempotency_key;
    if (idem) extra['idempotency-key'] = String(idem);
    const response = await fetch(`${this.config.supabaseUrl}/functions/v1/${fn}`, {
      method: 'POST',
      headers: this.headers(extra),
      body: JSON.stringify(body ?? {}),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(translateElderError((json as { error?: string; message?: string }).error ?? (json as { message?: string }).message ?? `HAVEN function failed: ${fn}`));
    }
    return json as T;
  }

  async rest<T>(path: string): Promise<T> {
    const response = await fetch(`${this.config.supabaseUrl}/rest/v1/${path}`, { headers: this.headers() });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(translateElderError((json as { error?: string; message?: string }).error ?? (json as { message?: string }).message ?? 'HAVEN data request failed'));
    }
    return json as T;
  }

  async restWrite<T>(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
    const response = await fetch(`${this.config.supabaseUrl}/rest/v1/${path}`, {
      method,
      headers: {
        ...this.headers(),
        prefer: 'return=representation',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(translateElderError((json as { error?: string; message?: string }).error ?? (json as { message?: string }).message ?? 'HAVEN write failed'));
    }
    return json as T;
  }

  voice(input: VoicePipelineInput & { idempotency_key?: string }) { return this.invoke<VoicePipelineOutput>('fn-voice-pipeline', input, { idempotencyKey: input.idempotency_key }); }
  scam(input: ScamPipelineInput) { return this.invoke<ScamPipelineOutput>('fn-scam-pipeline', input); }
  scamCoaching(input: Record<string, unknown>) { return this.invoke('fn-scam-coaching', input); }
  medicationOcr(input: Record<string, unknown>) { return this.invoke('fn-medication-ocr', input); }
  documentAnalyse(input: Record<string, unknown>) { return this.invoke('fn-document-analyse', input); }
  sendFamilyMessage(input: Record<string, unknown>) { return this.invoke('fn-family-message-send', input); }
  updateConsent(input: Record<string, unknown>) { return this.invoke('fn-consent-update', input); }
  locationIngest(input: Record<string, unknown>) { return this.invoke('fn-location-ingest', input); }
  healthLog(input: Record<string, unknown>) { return this.invoke('fn-health-log', input); }
  wellnessCheckin(input: Record<string, unknown>) { return this.invoke('fn-wellness-checkin', input); }
  telehealthTransport(input: Record<string, unknown>) { return this.invoke('fn-telehealth-transport', input); }
  buurtDiscover(elder_id: string) { return this.invoke<BuurtDiscoverOutput>('fn-buurt-discover', { elder_id }); }
  buurtMatch(input: Record<string, unknown>) { return this.invoke('fn-buurt-match', input); }
  buurtOptout(input: Record<string, unknown>) { return this.invoke('fn-buurt-optout', input); }
  featureFlags(elder_id: string) { return this.invoke('fn-feature-flags', { elder_id }); }
  screenData(input: Record<string, unknown>) { return this.invoke('fn-screen-data', input); }
  registerPushToken(input: Record<string, unknown>) { return this.invoke('fn-push-token-register', input); }
  videoCallCreate(input: Record<string, unknown>) { return this.invoke('fn-video-call-create', input); }
  videoCallJoinToken(input: Record<string, unknown>) { return this.invoke('fn-video-call-join-token', input); }
  videoCallEnd(input: Record<string, unknown>) { return this.invoke('fn-video-call-end', input); }
  pendingConfirmationRespond(input: Record<string, unknown>) { return this.invoke('fn-pending-confirmation-respond', input); }
  dataExport(input: Record<string, unknown>) { return this.invoke('fn-data-export', input); }
  lifeStoryProcess(input: Record<string, unknown>) { return this.invoke('fn-life-story-process', input); }
  consentPackDecide(input: Record<string, unknown>) { return this.invoke('fn-consent-pack-decide', input); }
  emergencyProfile(input: Record<string, unknown>) { return this.invoke('fn-emergency-profile', input); }
  vapiSession(input: Record<string, unknown>) { return this.invoke<{ success: boolean; binding_token: string; expires_at: string }>('fn-vapi-session', input); }
}
